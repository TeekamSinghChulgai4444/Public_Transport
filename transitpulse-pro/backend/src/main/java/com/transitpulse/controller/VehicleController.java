package com.transitpulse.controller;

import com.transitpulse.dto.VehicleDtos.*;
import com.transitpulse.service.VehicleService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/vehicles")
public class VehicleController {

    private final VehicleService vehicleService;

    public VehicleController(VehicleService vehicleService) {
        this.vehicleService = vehicleService;
    }

    @GetMapping
    public List<VehicleResponse> listAll() {
        return vehicleService.listAll();
    }

    @GetMapping("/{id}")
    public VehicleResponse getById(@PathVariable String id) {
        return vehicleService.getById(id);
    }

    @PostMapping
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<VehicleResponse> create(
            @Valid @RequestBody CreateVehicleRequest request,
            Authentication authentication
    ) {
        VehicleResponse created = vehicleService.createVehicle(request, authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('DRIVER', 'OWNER')")
    public VehicleResponse update(
            @PathVariable String id,
            @Valid @RequestBody UpdateVehicleRequest request
    ) {
        return vehicleService.updateVehicle(id, request);
    }

    @PostMapping("/{id}/advance")
    @PreAuthorize("hasAnyRole('DRIVER', 'OWNER')")
    public VehicleResponse advanceStop(@PathVariable String id) {
        return vehicleService.advanceStop(id);
    }

    @PostMapping("/{id}/seat")
    @PreAuthorize("isAuthenticated()")
    public VehicleResponse seatAction(
            @PathVariable String id,
            @RequestBody SeatActionRequest request,
            Authentication authentication
    ) {
        return vehicleService.handleSeatAction(id, request, authentication.getName());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        vehicleService.deleteVehicle(id);
        return ResponseEntity.noContent().build();
    }
}
