package com.transitpulse.repository;

import com.transitpulse.model.SeatReservation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SeatReservationRepository extends JpaRepository<SeatReservation, Long> {
    List<SeatReservation> findByPassengerEmailIgnoreCaseAndActiveTrue(String email);
    Optional<SeatReservation> findFirstByVehicleIdAndPassengerEmailIgnoreCaseAndActiveTrue(String vehicleId, String email);
}
