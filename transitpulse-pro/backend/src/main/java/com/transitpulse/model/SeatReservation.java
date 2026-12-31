package com.transitpulse.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "seat_reservations")
public class SeatReservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 64)
    private String vehicleId;

    @Column(nullable = false, length = 120)
    private String passengerEmail;

    @Column(length = 40)
    private String fromStopId;

    @Column(length = 40)
    private String toStopId;

    @Column(nullable = false)
    private boolean active = true;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    public SeatReservation() {}

    public SeatReservation(String vehicleId, String passengerEmail, String fromStopId, String toStopId) {
        this.vehicleId = vehicleId;
        this.passengerEmail = passengerEmail;
        this.fromStopId = fromStopId;
        this.toStopId = toStopId;
    }

    public Long getId() { return id; }
    public String getVehicleId() { return vehicleId; }
    public String getPassengerEmail() { return passengerEmail; }
    public String getFromStopId() { return fromStopId; }
    public String getToStopId() { return toStopId; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
}
