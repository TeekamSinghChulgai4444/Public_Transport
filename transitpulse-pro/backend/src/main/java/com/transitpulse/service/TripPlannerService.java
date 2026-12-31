package com.transitpulse.service;

import com.transitpulse.dto.TripDtos.*;
import com.transitpulse.model.*;
import com.transitpulse.repository.StopRepository;
import com.transitpulse.repository.VehicleRepository;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class TripPlannerService {

    private final StopRepository stopRepository;
    private final VehicleRepository vehicleRepository;
    private final GeoService geoService;

    public TripPlannerService(
            StopRepository stopRepository,
            VehicleRepository vehicleRepository,
            GeoService geoService
    ) {
        this.stopRepository = stopRepository;
        this.vehicleRepository = vehicleRepository;
        this.geoService = geoService;
    }

    public NearestStopResponse findNearestStop(double lat, double lng) {
        List<Stop> stops = stopRepository.findAll();
        Stop nearest = geoService.findNearestStop(stops, lat, lng);
        if (nearest == null) {
            throw new NoSuchElementException("No stops available.");
        }
        double dist = geoService.round1(geoService.haversineKm(lat, lng, nearest.getLat(), nearest.getLng()));
        return new NearestStopResponse(nearest, dist);
    }

    /**
     * Plans and ranks options across Bus, Metro, Auto, and Taxi.
     * Supports 3 quick filter presets:
     *   - ONLY_TAXI: only taxis, sorted nearest first
     *   - LEAST_AMOUNT: all vehicles, sorted lowest fare first
     *   - NEAREST_VEHICLE: all vehicles, sorted nearest pickup first
     * Plus manual sortBy: best | nearest | price | distance.
     */
    public TripPlanResponse planTrips(
            String fromStopId,
            String toStopId,
            Double userLat,
            Double userLng,
            String sortBy,
            String filterPreset,
            Set<TransportMode> modes,
            boolean onlySeats,
            boolean onlyReady
    ) {
        List<Stop> allStops = stopRepository.findAll();
        Map<String, Stop> stopsById = new HashMap<>();
        for (Stop s : allStops) {
            stopsById.put(s.getId(), s);
        }

        Stop fromStop = fromStopId != null ? stopsById.get(fromStopId) : null;
        if (fromStop == null && userLat != null && userLng != null) {
            fromStop = geoService.findNearestStop(allStops, userLat, userLng);
        }
        if (fromStop == null && !allStops.isEmpty()) {
            fromStop = allStops.getFirst();
        }
        if (fromStop == null) {
            return new TripPlanResponse(null, null, "best", null, 0,
                    new TripHighlights(null, null, null, null), List.of());
        }

        double originLat = userLat != null ? userLat : fromStop.getLat();
        double originLng = userLng != null ? userLng : fromStop.getLng();
        Stop toStop = (toStopId != null && !toStopId.isBlank() && !toStopId.equals(fromStop.getId()))
                ? stopsById.get(toStopId)
                : null;

        // Apply preset mode/sort overrides
        String resolvedSort = (sortBy == null || sortBy.isBlank()) ? "best" : sortBy.toLowerCase();
        Set<TransportMode> resolvedModes = (modes == null || modes.isEmpty()) ? EnumSet.noneOf(TransportMode.class) : EnumSet.copyOf(modes);
        String preset = filterPreset == null ? "" : filterPreset.trim().toUpperCase();

        switch (preset) {
            case "ONLY_TAXI" -> {
                resolvedModes = EnumSet.of(TransportMode.TAXI);
                resolvedSort = "nearest";
            }
            case "LEAST_AMOUNT" -> {
                resolvedModes = EnumSet.noneOf(TransportMode.class);
                resolvedSort = "price";
            }
            case "NEAREST_VEHICLE" -> {
                resolvedModes = EnumSet.noneOf(TransportMode.class);
                resolvedSort = "nearest";
            }
            default -> preset = null;
        }

        List<Vehicle> active = vehicleRepository.findByStatusNot(VehicleStatus.OFFLINE);
        List<EvaluatedOption> evaluated = new ArrayList<>();

        for (Vehicle v : active) {
            if (!resolvedModes.isEmpty() && !resolvedModes.contains(v.getMode())) {
                continue;
            }
            EvaluatedOption opt = evaluate(v, stopsById, originLat, originLng, fromStop, toStop);
            if (toStop != null && !opt.servesRoute) {
                continue;
            }
            if (onlySeats && opt.availableSeats <= 0) {
                continue;
            }
            if (onlyReady && v.getStatus() != VehicleStatus.READY) {
                continue;
            }
            evaluated.add(opt);
        }

        if (evaluated.isEmpty()) {
            return new TripPlanResponse(fromStop, toStop, resolvedSort, preset, 0,
                    new TripHighlights(null, null, null, null), List.of());
        }

        // Compute normalized balanced "Best Transport" score (0..100)
        double minPickup = evaluated.stream().mapToDouble(o -> o.pickupDistanceKm).min().orElse(0);
        double maxPickup = evaluated.stream().mapToDouble(o -> o.pickupDistanceKm).max().orElse(0);
        double minEta = evaluated.stream().mapToInt(o -> o.etaMinutes).min().orElse(0);
        double maxEta = evaluated.stream().mapToInt(o -> o.etaMinutes).max().orElse(0);
        double minFare = evaluated.stream().mapToInt(o -> o.estimatedFare).min().orElse(0);
        double maxFare = evaluated.stream().mapToInt(o -> o.estimatedFare).max().orElse(0);
        double minDist = evaluated.stream().mapToDouble(o -> o.totalDistanceKm).min().orElse(0);
        double maxDist = evaluated.stream().mapToDouble(o -> o.totalDistanceKm).max().orElse(0);

        for (EvaluatedOption o : evaluated) {
            double sPickup = normalizeInverse(o.pickupDistanceKm, minPickup, maxPickup);
            double sEta = normalizeInverse(o.etaMinutes, minEta, maxEta);
            double sFare = normalizeInverse(o.estimatedFare, minFare, maxFare);
            double sDist = normalizeInverse(o.totalDistanceKm, minDist, maxDist);
            double seatBonus = o.availableSeats == 0 ? 0.0 : ("high".equals(o.seatLevel) ? 1.0 : 0.55);
            double readyBonus = o.vehicle.getStatus() == VehicleStatus.READY ? 1.0
                    : (o.vehicle.getStatus() == VehicleStatus.EN_ROUTE ? 0.5 : 0.0);

            double score = sPickup * 24 + sEta * 24 + sFare * 22 + sDist * 10 + seatBonus * 12 + readyBonus * 8;
            if (o.availableSeats == 0) {
                score -= 38;
            }
            o.bestScore = (int) Math.max(1, Math.min(100, Math.round(score)));
        }

        List<EvaluatedOption> byBest = evaluated.stream()
                .sorted(Comparator.comparingInt((EvaluatedOption o) -> o.bestScore).reversed()
                        .thenComparingInt(o -> o.etaMinutes))
                .toList();
        List<EvaluatedOption> byNearest = evaluated.stream()
                .sorted(Comparator.comparingDouble((EvaluatedOption o) -> o.pickupDistanceKm)
                        .thenComparingInt(o -> o.etaMinutes))
                .toList();
        List<EvaluatedOption> byPrice = evaluated.stream()
                .sorted(Comparator.comparingInt((EvaluatedOption o) -> o.estimatedFare)
                        .thenComparingInt(o -> o.etaMinutes))
                .toList();
        List<EvaluatedOption> byDistance = evaluated.stream()
                .sorted(Comparator.comparingDouble((EvaluatedOption o) -> o.totalDistanceKm)
                        .thenComparingDouble(o -> o.pickupDistanceKm))
                .toList();

        String bestId = byBest.getFirst().vehicle.getId();
        String nearestId = byNearest.getFirst().vehicle.getId();
        String cheapestId = byPrice.getFirst().vehicle.getId();
        String shortestId = byDistance.getFirst().vehicle.getId();

        for (EvaluatedOption o : evaluated) {
            String id = o.vehicle.getId();
            if (id.equals(bestId)) o.badges.add("Best Match");
            if (id.equals(nearestId)) o.badges.add("Nearest");
            if (id.equals(cheapestId)) o.badges.add("Lowest Price");
            if (id.equals(shortestId)) o.badges.add("Lowest Distance");
            if (o.vehicle.getStatus() == VehicleStatus.READY && o.availableSeats > 0) o.badges.add("Ready Now");
        }

        List<EvaluatedOption> chosen = switch (resolvedSort) {
            case "nearest" -> byNearest;
            case "price" -> byPrice;
            case "distance" -> byDistance;
            default -> byBest;
        };

        TripHighlights highlights = new TripHighlights(
                toDto(byBest.getFirst(), stopsById),
                toDto(byNearest.getFirst(), stopsById),
                toDto(byPrice.getFirst(), stopsById),
                toDto(byDistance.getFirst(), stopsById)
        );

        return new TripPlanResponse(
                fromStop,
                toStop,
                resolvedSort,
                preset,
                chosen.size(),
                highlights,
                chosen.stream().map(o -> toDto(o, stopsById)).toList()
        );
    }

    private EvaluatedOption evaluate(
            Vehicle v,
            Map<String, Stop> stopsById,
            double originLat,
            double originLng,
            Stop fromStop,
            Stop toStop
    ) {
        EvaluatedOption o = new EvaluatedOption();
        o.vehicle = v;
        boolean isFlexible = v.getStopIds() == null || v.getStopIds().isEmpty();
        double pickupKm = geoService.haversineKm(originLat, originLng, v.getLat(), v.getLng());
        double tripKm = 0.0;
        int stopsAway = 0;

        if (toStop != null) {
            if (isFlexible) {
                o.servesRoute = true;
                double factor = v.getMode() == TransportMode.AUTO ? 1.24 : 1.20;
                tripKm = geoService.haversineKm(fromStop.getLat(), fromStop.getLng(), toStop.getLat(), toStop.getLng()) * factor;
                o.segment = List.of(fromStop.getId(), toStop.getId());
            } else {
                int fromIdx = v.getStopIds().indexOf(fromStop.getId());
                int toIdx = v.getStopIds().indexOf(toStop.getId());
                if (fromIdx == -1 || toIdx == -1) {
                    o.servesRoute = false;
                } else {
                    o.servesRoute = true;
                    tripKm = geoService.routePathDistanceKm(stopsById, v.getStopIds(), fromIdx, toIdx);
                    o.segment = slice(v.getStopIds(), fromIdx, toIdx);
                    stopsAway = Math.abs(fromIdx - v.getCurrentStopIndex());
                }
            }
        } else {
            o.servesRoute = true;
            o.segment = isFlexible ? List.of() : v.getStopIds();
        }

        double speed = v.getSpeedKmh() > 0 ? v.getSpeedKmh() : 24.0;
        int pickupEta = (isFlexible || stopsAway == 0)
                ? Math.max(1, (int) Math.round((pickupKm / (v.getStatus() == VehicleStatus.READY ? 18.0 : speed)) * 60))
                : Math.max(2, (int) Math.round((pickupKm / speed) * 60 + stopsAway * 1.2));
        int rideEta = tripKm > 0 ? Math.max(2, (int) Math.round((tripKm / speed) * 60)) : 0;

        o.pickupDistanceKm = geoService.round1(pickupKm);
        o.tripDistanceKm = geoService.round1(tripKm);
        o.totalDistanceKm = geoService.round1(pickupKm + tripKm);
        o.pickupEtaMin = pickupEta;
        o.rideEtaMin = rideEta;
        o.etaMinutes = pickupEta + rideEta;
        o.estimatedFare = (int) Math.round(tripKm > 0 ? v.getBaseFare() + tripKm * v.getPerKmFare() : v.getBaseFare());
        o.availableSeats = v.getStatus() == VehicleStatus.FULL ? 0 : Math.max(0, v.getAvailableSeats());

        double ratio = v.getTotalSeats() > 0 ? (double) o.availableSeats / v.getTotalSeats() : 0.0;
        if (o.availableSeats == 0) o.seatLevel = "full";
        else if (o.availableSeats <= 2 || ratio < 0.3) o.seatLevel = "low";
        else o.seatLevel = "high";

        return o;
    }

    private List<String> slice(List<String> list, int fromIdx, int toIdx) {
        List<String> result = new ArrayList<>();
        int step = toIdx >= fromIdx ? 1 : -1;
        for (int i = fromIdx; i != toIdx + step; i += step) {
            result.add(list.get(i));
        }
        return result;
    }

    private double normalizeInverse(double val, double min, double max) {
        if (max <= min) return 1.0;
        return 1.0 - (val - min) / (max - min);
    }

    private TripOptionResponse toDto(EvaluatedOption o, Map<String, Stop> stopsById) {
        Vehicle v = o.vehicle;
        Stop cur = stopsById.get(v.getCurrentStopId());
        return new TripOptionResponse(
                v.getId(), v.getCode(), v.getName(), v.getMode(), v.getStatus(),
                v.getDriverName(), v.getPlateNumber(), v.getRouteId(), v.getRouteName(),
                v.getTotalSeats(), o.availableSeats, v.getHeldSeats(), o.seatLevel, v.getNote(),
                v.getLat(), v.getLng(), v.getCurrentStopId(),
                cur != null ? cur.getName() : "Moving",
                o.segment, o.pickupDistanceKm, o.tripDistanceKm, o.totalDistanceKm,
                o.pickupEtaMin, o.rideEtaMin, o.etaMinutes, o.estimatedFare,
                o.bestScore, o.badges, v.getLastUpdated()
        );
    }

    private static class EvaluatedOption {
        Vehicle vehicle;
        boolean servesRoute = true;
        List<String> segment = List.of();
        double pickupDistanceKm;
        double tripDistanceKm;
        double totalDistanceKm;
        int pickupEtaMin;
        int rideEtaMin;
        int etaMinutes;
        int estimatedFare;
        int availableSeats;
        String seatLevel;
        int bestScore;
        List<String> badges = new ArrayList<>();
    }
}
