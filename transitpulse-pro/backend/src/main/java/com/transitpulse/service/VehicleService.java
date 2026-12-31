package com.transitpulse.service;

import com.transitpulse.dto.VehicleDtos.*;
import com.transitpulse.model.*;
import com.transitpulse.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class VehicleService {

    private final VehicleRepository vehicleRepository;
    private final StopRepository stopRepository;
    private final RouteRepository routeRepository;
    private final SeatReservationRepository reservationRepository;
    private final LiveUpdatePublisher livePublisher;

    public VehicleService(
            VehicleRepository vehicleRepository,
            StopRepository stopRepository,
            RouteRepository routeRepository,
            SeatReservationRepository reservationRepository,
            LiveUpdatePublisher livePublisher
    ) {
        this.vehicleRepository = vehicleRepository;
        this.stopRepository = stopRepository;
        this.routeRepository = routeRepository;
        this.reservationRepository = reservationRepository;
        this.livePublisher = livePublisher;
    }

    public List<VehicleResponse> listAll() {
        Map<String, Stop> stopsById = loadStopsMap();
        return vehicleRepository.findAll().stream()
                .map(v -> toResponse(v, stopsById))
                .toList();
    }

    public VehicleResponse getById(String id) {
        Vehicle v = findVehicleOrThrow(id);
        return toResponse(v, loadStopsMap());
    }

    @Transactional
    public VehicleResponse createVehicle(CreateVehicleRequest req, String ownerEmail) {
        Stop startStop = stopRepository.findById(req.currentStopId())
                .orElseThrow(() -> new IllegalArgumentException("Invalid starting stop: " + req.currentStopId()));

        TransitRoute route = null;
        if (req.routeId() != null && !req.routeId().isBlank()) {
            route = routeRepository.findById(req.routeId()).orElse(null);
        }

        Vehicle v = new Vehicle();
        v.setCode(req.code().trim());
        v.setName(req.name().trim());
        v.setMode(req.mode());
        v.setPlateNumber(req.plateNumber().trim());
        v.setDriverName(req.driverName().trim());
        v.setDriverEmail(req.driverEmail());
        v.setOwnerEmail(ownerEmail);
        v.setTotalSeats(req.totalSeats());

        int avail = req.availableSeats() != null
                ? Math.max(0, Math.min(req.totalSeats(), req.availableSeats()))
                : req.totalSeats();
        v.setAvailableSeats(avail);
        v.setStatus(avail == 0 ? VehicleStatus.FULL : VehicleStatus.READY);

        v.setBaseFare(req.baseFare());
        v.setPerKmFare(req.perKmFare());
        v.setSpeedKmh(defaultSpeedForMode(req.mode()));
        v.setNote(req.note() != null && !req.note().isBlank() ? req.note().trim() : "Ready to transfer");

        if (route != null) {
            v.setRouteId(route.getId());
            v.setRouteName(route.getName());
            v.setStopIds(route.getStopIds());
            int idx = route.getStopIds().indexOf(startStop.getId());
            if (idx >= 0) {
                v.setCurrentStopIndex(idx);
                v.setCurrentStopId(startStop.getId());
                v.setLat(startStop.getLat());
                v.setLng(startStop.getLng());
            } else {
                Stop first = stopRepository.findById(route.getStopIds().getFirst()).orElse(startStop);
                v.setCurrentStopIndex(0);
                v.setCurrentStopId(first.getId());
                v.setLat(first.getLat());
                v.setLng(first.getLng());
            }
        } else {
            v.setRouteName(req.mode() == TransportMode.AUTO ? "On-Demand Auto" : "On-Demand Taxi");
            v.setCurrentStopId(startStop.getId());
            v.setLat(startStop.getLat());
            v.setLng(startStop.getLng());
        }
        v.setLastUpdated(Instant.now());

        v = vehicleRepository.save(v);
        livePublisher.publishVehicleEvent("VEHICLE_ADDED", v.getId());
        return toResponse(v, loadStopsMap());
    }

    @Transactional
    public VehicleResponse updateVehicle(String id, UpdateVehicleRequest req) {
        Vehicle v = findVehicleOrThrow(id);

        if (req.totalSeats() != null) {
            v.setTotalSeats(req.totalSeats());
        }

        if (req.status() != null) {
            v.setStatus(req.status());
            if (req.status() == VehicleStatus.FULL) {
                v.setAvailableSeats(0);
            } else if ((req.status() == VehicleStatus.READY || req.status() == VehicleStatus.EN_ROUTE)
                    && v.getAvailableSeats() == 0 && req.availableSeats() == null) {
                v.setAvailableSeats(Math.min(v.getTotalSeats(), Math.max(1, (int) Math.ceil(v.getTotalSeats() * 0.25))));
            }
        }

        if (req.availableSeats() != null) {
            int clamped = Math.max(0, Math.min(v.getTotalSeats(), req.availableSeats()));
            v.setAvailableSeats(clamped);
            if (clamped == 0 && v.getStatus() != VehicleStatus.OFFLINE) {
                v.setStatus(VehicleStatus.FULL);
            } else if (clamped > 0 && v.getStatus() == VehicleStatus.FULL) {
                v.setStatus(VehicleStatus.READY);
            }
        }

        if (req.currentStopId() != null && !req.currentStopId().isBlank()) {
            Stop stop = stopRepository.findById(req.currentStopId())
                    .orElseThrow(() -> new IllegalArgumentException("Stop not found: " + req.currentStopId()));
            v.setCurrentStopId(stop.getId());
            v.setLat(stop.getLat());
            v.setLng(stop.getLng());
            int idx = v.getStopIds().indexOf(stop.getId());
            if (idx >= 0) {
                v.setCurrentStopIndex(idx);
            }
        }

        if (req.lat() != null && req.lng() != null) {
            v.setLat(req.lat());
            v.setLng(req.lng());
        }
        if (req.note() != null) {
            v.setNote(req.note().trim());
        }
        if (req.driverName() != null && !req.driverName().isBlank()) {
            v.setDriverName(req.driverName().trim());
        }
        if (req.baseFare() != null) {
            v.setBaseFare(req.baseFare());
        }
        if (req.perKmFare() != null) {
            v.setPerKmFare(req.perKmFare());
        }

        v.setLastUpdated(Instant.now());
        v = vehicleRepository.save(v);
        livePublisher.publishVehicleEvent("VEHICLE_UPDATED", v.getId());
        return toResponse(v, loadStopsMap());
    }

    @Transactional
    public VehicleResponse advanceStop(String id) {
        Vehicle v = findVehicleOrThrow(id);
        List<String> routeStops = v.getStopIds();
        if (routeStops != null && routeStops.size() > 1) {
            int nextIdx = v.getCurrentStopIndex() + (v.getDirection() == 0 ? 1 : v.getDirection());
            if (nextIdx >= routeStops.size()) {
                v.setDirection(-1);
                nextIdx = routeStops.size() - 2;
            } else if (nextIdx < 0) {
                v.setDirection(1);
                nextIdx = 1;
            }
            Stop next = stopRepository.findById(routeStops.get(nextIdx)).orElse(null);
            if (next != null) {
                v.setCurrentStopIndex(nextIdx);
                v.setCurrentStopId(next.getId());
                v.setLat(next.getLat());
                v.setLng(next.getLng());
            }
        } else {
            List<Stop> all = stopRepository.findAll();
            if (!all.isEmpty()) {
                int cur = 0;
                for (int i = 0; i < all.size(); i++) {
                    if (all.get(i).getId().equals(v.getCurrentStopId())) {
                        cur = i;
                        break;
                    }
                }
                Stop next = all.get((cur + 1) % all.size());
                v.setCurrentStopId(next.getId());
                v.setLat(next.getLat());
                v.setLng(next.getLng());
            }
        }
        v.setLastUpdated(Instant.now());
        v = vehicleRepository.save(v);
        livePublisher.publishVehicleEvent("VEHICLE_MOVED", v.getId());
        return toResponse(v, loadStopsMap());
    }

    @Transactional
    public VehicleResponse handleSeatAction(String vehicleId, SeatActionRequest req, String passengerEmail) {
        Vehicle v = findVehicleOrThrow(vehicleId);
        String action = req.action() == null ? "hold" : req.action().toLowerCase();

        if ("release".equals(action)) {
            Optional<SeatReservation> existing = reservationRepository
                    .findFirstByVehicleIdAndPassengerEmailIgnoreCaseAndActiveTrue(vehicleId, passengerEmail);
            if (existing.isPresent()) {
                SeatReservation res = existing.get();
                res.setActive(false);
                reservationRepository.save(res);
            }
            if (v.getHeldSeats() > 0) {
                v.setHeldSeats(v.getHeldSeats() - 1);
            }
            v.setAvailableSeats(Math.min(v.getTotalSeats(), v.getAvailableSeats() + 1));
            if (v.getStatus() == VehicleStatus.FULL && v.getAvailableSeats() > 0) {
                v.setStatus(VehicleStatus.READY);
            }
        } else {
            if (v.getStatus() == VehicleStatus.OFFLINE) {
                throw new IllegalStateException("Vehicle is currently offline.");
            }
            if (v.getAvailableSeats() <= 0) {
                throw new IllegalStateException("No seats left on this vehicle.");
            }
            v.setAvailableSeats(v.getAvailableSeats() - 1);
            v.setHeldSeats(v.getHeldSeats() + 1);
            if (v.getAvailableSeats() == 0) {
                v.setStatus(VehicleStatus.FULL);
            }
            reservationRepository.save(new SeatReservation(vehicleId, passengerEmail, req.fromStopId(), req.toStopId()));
        }

        v.setLastUpdated(Instant.now());
        v = vehicleRepository.save(v);
        livePublisher.publishVehicleEvent("SEAT_UPDATED", v.getId());
        return toResponse(v, loadStopsMap());
    }

    @Transactional
    public void deleteVehicle(String id) {
        if (!vehicleRepository.existsById(id)) {
            throw new NoSuchElementException("Vehicle not found: " + id);
        }
        vehicleRepository.deleteById(id);
        livePublisher.publishVehicleEvent("VEHICLE_REMOVED", id);
    }

    private Vehicle findVehicleOrThrow(String id) {
        return vehicleRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Vehicle not found: " + id));
    }

    private Map<String, Stop> loadStopsMap() {
        Map<String, Stop> map = new HashMap<>();
        for (Stop s : stopRepository.findAll()) {
            map.put(s.getId(), s);
        }
        return map;
    }

    private double defaultSpeedForMode(TransportMode mode) {
        return switch (mode) {
            case METRO -> 46.0;
            case TAXI -> 34.0;
            case AUTO -> 26.0;
            case BUS -> 22.0;
        };
    }

    private VehicleResponse toResponse(Vehicle v, Map<String, Stop> stopsById) {
        Stop cur = stopsById.get(v.getCurrentStopId());
        return new VehicleResponse(
                v.getId(),
                v.getCode(),
                v.getName(),
                v.getMode(),
                v.getStatus(),
                v.getPlateNumber(),
                v.getDriverName(),
                v.getDriverEmail(),
                v.getOwnerEmail(),
                v.getRouteId(),
                v.getRouteName(),
                v.getStopIds(),
                v.getCurrentStopId(),
                cur != null ? cur.getName() : "Moving",
                v.getCurrentStopIndex(),
                v.getLat(),
                v.getLng(),
                v.getTotalSeats(),
                v.getAvailableSeats(),
                v.getHeldSeats(),
                v.getBaseFare(),
                v.getPerKmFare(),
                v.getSpeedKmh(),
                v.getNote(),
                v.getLastUpdated()
        );
    }
}
