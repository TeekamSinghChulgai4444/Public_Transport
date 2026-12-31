package com.transitpulse.repository;

import com.transitpulse.model.TransportMode;
import com.transitpulse.model.Vehicle;
import com.transitpulse.model.VehicleStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VehicleRepository extends JpaRepository<Vehicle, String> {
    List<Vehicle> findByStatusNot(VehicleStatus status);
    List<Vehicle> findByModeAndStatusNot(TransportMode mode, VehicleStatus status);
    List<Vehicle> findByOwnerEmailIgnoreCase(String ownerEmail);
}
