package com.transitpulse.dto;

import com.transitpulse.model.TransportMode;
import com.transitpulse.model.VehicleStatus;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public class VehicleDtos {

    public record CreateVehicleRequest(
            @NotBlank @Size(max = 20) String code,
            @NotBlank @Size(max = 80) String name,
            @NotNull TransportMode mode,
            @NotBlank @Size(max = 30) String plateNumber,
            @NotBlank @Size(max = 80) String driverName,
            String driverEmail,
            String routeId,
            @NotBlank String currentStopId,
            @Min(1) @Max(400) int totalSeats,
            @Min(0) @Max(400) Integer availableSeats,
            @Min(0) @Max(1000) int baseFare,
            @DecimalMin("0.0") @DecimalMax("200.0") double perKmFare,
            @Size(max = 160) String note
    ) {}

    public record UpdateVehicleRequest(
            VehicleStatus status,
            @Min(0) @Max(400) Integer availableSeats,
            @Min(1) @Max(400) Integer totalSeats,
            String currentStopId,
            Double lat,
            Double lng,
            @Size(max = 160) String note,
            @Size(max = 80) String driverName,
            @Min(0) @Max(1000) Integer baseFare,
            @DecimalMin("0.0") @DecimalMax("200.0") Double perKmFare
    ) {}

    public record SeatActionRequest(
            String action, // "hold" or "release"
            String fromStopId,
            String toStopId
    ) {}

    public record VehicleResponse(
            String id,
            String code,
            String name,
            TransportMode mode,
            VehicleStatus status,
            String plateNumber,
            String driverName,
            String driverEmail,
            String ownerEmail,
            String routeId,
            String routeName,
            List<String> stopIds,
            String currentStopId,
            String currentStopName,
            int currentStopIndex,
            double lat,
            double lng,
            int totalSeats,
            int availableSeats,
            int heldSeats,
            int baseFare,
            double perKmFare,
            double speedKmh,
            String note,
            Instant lastUpdated
    ) {}

    public record LiveEvent(
            String reason,
            String vehicleId,
            Instant timestamp
    ) {}
}
