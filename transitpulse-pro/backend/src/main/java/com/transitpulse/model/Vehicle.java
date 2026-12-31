package com.transitpulse.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "vehicles")
public class Vehicle {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TransportMode mode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private VehicleStatus status = VehicleStatus.READY;

    @Column(nullable = false, length = 30)
    private String plateNumber;

    @Column(nullable = false, length = 80)
    private String driverName;

    @Column(length = 120)
    private String driverEmail;

    @Column(length = 120)
    private String ownerEmail;

    @Column(length = 40)
    private String routeId;

    @Column(length = 80)
    private String routeName;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "vehicle_stops", joinColumns = @JoinColumn(name = "vehicle_id"))
    @OrderColumn(name = "stop_order")
    @Column(name = "stop_id", length = 40)
    private List<String> stopIds = new ArrayList<>();

    @Column(length = 40)
    private String currentStopId;

    private int currentStopIndex = 0;

    private int direction = 1;

    private double lat;
    private double lng;

    private int totalSeats;
    private int availableSeats;
    private int heldSeats = 0;

    private int baseFare;
    private double perKmFare;
    private double speedKmh;

    @Column(length = 160)
    private String note;

    @Column(nullable = false)
    private Instant lastUpdated = Instant.now();

    public Vehicle() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public TransportMode getMode() { return mode; }
    public void setMode(TransportMode mode) { this.mode = mode; }
    public VehicleStatus getStatus() { return status; }
    public void setStatus(VehicleStatus status) { this.status = status; }
    public String getPlateNumber() { return plateNumber; }
    public void setPlateNumber(String plateNumber) { this.plateNumber = plateNumber; }
    public String getDriverName() { return driverName; }
    public void setDriverName(String driverName) { this.driverName = driverName; }
    public String getDriverEmail() { return driverEmail; }
    public void setDriverEmail(String driverEmail) { this.driverEmail = driverEmail; }
    public String getOwnerEmail() { return ownerEmail; }
    public void setOwnerEmail(String ownerEmail) { this.ownerEmail = ownerEmail; }
    public String getRouteId() { return routeId; }
    public void setRouteId(String routeId) { this.routeId = routeId; }
    public String getRouteName() { return routeName; }
    public void setRouteName(String routeName) { this.routeName = routeName; }
    public List<String> getStopIds() { return stopIds; }
    public void setStopIds(List<String> stopIds) { this.stopIds = stopIds == null ? new ArrayList<>() : new ArrayList<>(stopIds); }
    public String getCurrentStopId() { return currentStopId; }
    public void setCurrentStopId(String currentStopId) { this.currentStopId = currentStopId; }
    public int getCurrentStopIndex() { return currentStopIndex; }
    public void setCurrentStopIndex(int currentStopIndex) { this.currentStopIndex = currentStopIndex; }
    public int getDirection() { return direction; }
    public void setDirection(int direction) { this.direction = direction; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public int getTotalSeats() { return totalSeats; }
    public void setTotalSeats(int totalSeats) { this.totalSeats = totalSeats; }
    public int getAvailableSeats() { return availableSeats; }
    public void setAvailableSeats(int availableSeats) { this.availableSeats = availableSeats; }
    public int getHeldSeats() { return heldSeats; }
    public void setHeldSeats(int heldSeats) { this.heldSeats = heldSeats; }
    public int getBaseFare() { return baseFare; }
    public void setBaseFare(int baseFare) { this.baseFare = baseFare; }
    public double getPerKmFare() { return perKmFare; }
    public void setPerKmFare(double perKmFare) { this.perKmFare = perKmFare; }
    public double getSpeedKmh() { return speedKmh; }
    public void setSpeedKmh(double speedKmh) { this.speedKmh = speedKmh; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Instant getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(Instant lastUpdated) { this.lastUpdated = lastUpdated; }
}
