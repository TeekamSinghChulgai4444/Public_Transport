package com.transitpulse.dto;

import com.transitpulse.model.Stop;
import com.transitpulse.model.TransportMode;
import com.transitpulse.model.VehicleStatus;
import java.time.Instant;
import java.util.List;

public class TripDtos {

    public record NearestStopResponse(
            Stop stop,
            double distanceKm
    ) {}

    public record TripOptionResponse(
            String vehicleId,
            String code,
            String name,
            TransportMode mode,
            VehicleStatus status,
            String driverName,
            String plateNumber,
            String routeId,
            String routeName,
            int totalSeats,
            int availableSeats,
            int heldSeats,
            String seatLevel,
            String note,
            double lat,
            double lng,
            String currentStopId,
            String currentStopName,
            List<String> routeStopsSegment,
            double pickupDistanceKm,
            double tripDistanceKm,
            double totalDistanceKm,
            int pickupEtaMin,
            int rideEtaMin,
            int etaMinutes,
            int estimatedFare,
            int bestScore,
            List<String> badges,
            Instant lastUpdated
    ) {}

    public record TripHighlights(
            TripOptionResponse best,
            TripOptionResponse nearest,
            TripOptionResponse cheapest,
            TripOptionResponse shortest
    ) {}

    public record TripPlanResponse(
            Stop fromStop,
            Stop toStop,
            String sortBy,
            String filterPreset,
            int totalCount,
            TripHighlights highlights,
            List<TripOptionResponse> options
    ) {}
}
