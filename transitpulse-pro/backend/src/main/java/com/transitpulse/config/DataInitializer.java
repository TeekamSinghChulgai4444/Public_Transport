package com.transitpulse.config;

import com.transitpulse.model.*;
import com.transitpulse.repository.RouteRepository;
import com.transitpulse.repository.StopRepository;
import com.transitpulse.repository.UserRepository;
import com.transitpulse.repository.VehicleRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final StopRepository stopRepository;
    private final RouteRepository routeRepository;
    private final VehicleRepository vehicleRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(
            UserRepository userRepository,
            StopRepository stopRepository,
            RouteRepository routeRepository,
            VehicleRepository vehicleRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.stopRepository = stopRepository;
        this.routeRepository = routeRepository;
        this.vehicleRepository = vehicleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedUsers();
        seedStopsAndRoutes();
        seedVehicles();
    }

    private void seedUsers() {
        if (userRepository.count() > 0) return;
        userRepository.saveAll(List.of(
                new AppUser("Demo Passenger", "passenger@transitpulse.dev", passwordEncoder.encode("demo123"), Role.PASSENGER, "+91-9000000001"),
                new AppUser("Ramesh Kumar (Driver)", "driver@transitpulse.dev", passwordEncoder.encode("demo123"), Role.DRIVER, "+91-9000000002"),
                new AppUser("Sharma Fleet Owner", "owner@transitpulse.dev", passwordEncoder.encode("demo123"), Role.OWNER, "+91-9000000003")
        ));
    }

    private void seedStopsAndRoutes() {
        if (stopRepository.count() == 0) {
            stopRepository.saveAll(List.of(
                    new Stop("central", "Central Station", "Central", "Downtown", 12.9722, 77.5946),
                    new Stop("market", "Grand Market", "Market", "Downtown", 12.9668, 77.5798),
                    new Stop("oldtown", "Old Town Square", "Old Town", "West", 12.9795, 77.5682),
                    new Stop("university", "City University", "University", "North", 12.9968, 77.5844),
                    new Stop("hospital", "General Hospital", "Hospital", "North-East", 12.9912, 77.6125),
                    new Stop("riverside", "Riverside Plaza", "Riverside", "South-West", 12.9522, 77.5835),
                    new Stop("stadium", "Sports Stadium", "Stadium", "Central-East", 12.9766, 77.6142),
                    new Stop("mall", "Skyline Mall", "Skyline Mall", "South", 12.9465, 77.6102),
                    new Stop("techpark", "Tech Park Gate", "Tech Park", "East", 12.9685, 77.6412),
                    new Stop("railway", "East Railway Junction", "East Rail", "East", 12.9896, 77.6456),
                    new Stop("harbor", "Harbor Bus Depot", "Harbor Depot", "South-East", 12.9418, 77.6442),
                    new Stop("airport", "Airport Terminal", "Airport", "North-East", 13.0054, 77.6612)
            ));
        }

        if (routeRepository.count() == 0) {
            routeRepository.saveAll(List.of(
                    new TransitRoute("bus-101", "101", "Express 101", TransportMode.BUS, "#0f766e",
                            List.of("oldtown", "market", "central", "stadium", "techpark", "airport")),
                    new TransitRoute("bus-204", "204", "City Loop 204", TransportMode.BUS, "#0284c7",
                            List.of("central", "university", "hospital", "stadium", "mall", "riverside", "market")),
                    new TransitRoute("bus-12", "12", "Campus Shuttle 12", TransportMode.BUS, "#059669",
                            List.of("riverside", "market", "oldtown", "university", "hospital", "railway")),
                    new TransitRoute("bus-45", "45", "Harbor Link 45", TransportMode.BUS, "#0369a1",
                            List.of("central", "market", "riverside", "mall", "harbor", "techpark", "railway")),
                    new TransitRoute("metro-blue", "M1", "Blue Line Metro", TransportMode.METRO, "#4f46e5",
                            List.of("central", "stadium", "techpark", "airport")),
                    new TransitRoute("metro-green", "M2", "Green Line Metro", TransportMode.METRO, "#7c3aed",
                            List.of("university", "hospital", "stadium", "mall"))
            ));
        }
    }

    private void seedVehicles() {
        if (vehicleRepository.count() > 0) return;

        Map<String, Stop> stops = stopRepository.findAll().stream()
                .collect(Collectors.toMap(Stop::getId, s -> s));

        List<Vehicle> list = List.of(
                make("101-A", "Express 101 (AC)", TransportMode.BUS, VehicleStatus.READY, "KA-01-F-1042",
                        "Ramesh Kumar", "driver@transitpulse.dev", "owner@transitpulse.dev", "bus-101", "Express 101",
                        List.of("oldtown", "market", "central", "stadium", "techpark", "airport"), 2, 40, 16, 12, 4.0, 24,
                        "Boarding at Bay 3 — departing in 3 min", stops),
                make("101-B", "Express 101 (Ordinary)", TransportMode.BUS, VehicleStatus.EN_ROUTE, "KA-01-F-1089",
                        "Mahesh Gowda", "driver@transitpulse.dev", "owner@transitpulse.dev", "bus-101", "Express 101",
                        List.of("oldtown", "market", "central", "stadium", "techpark", "airport"), 1, 45, 7, 8, 2.5, 21,
                        "Reaching Central Station shortly", stops),
                make("204-A", "City Loop 204", TransportMode.BUS, VehicleStatus.READY, "KA-05-B-2041",
                        "Suresh Nair", "driver@transitpulse.dev", "owner@transitpulse.dev", "bus-204", "City Loop 204",
                        List.of("central", "university", "hospital", "stadium", "mall", "riverside", "market"), 0, 36, 24, 10, 3.0, 22,
                        "Ready to transfer — plenty of window seats", stops),
                make("12-C", "Campus Shuttle 12", TransportMode.BUS, VehicleStatus.READY, "KA-03-C-1208",
                        "Anita Verma", "driver@transitpulse.dev", "owner@transitpulse.dev", "bus-12", "Campus Shuttle 12",
                        List.of("riverside", "market", "oldtown", "university", "hospital", "railway"), 1, 32, 11, 7, 2.5, 20,
                        "Direct to University & Hospital", stops),
                make("45-H", "Harbor Link 45", TransportMode.BUS, VehicleStatus.FULL, "KA-01-F-4510",
                        "Vikram Singh", "driver@transitpulse.dev", "owner@transitpulse.dev", "bus-45", "Harbor Link 45",
                        List.of("central", "market", "riverside", "mall", "harbor", "techpark", "railway"), 0, 40, 0, 10, 3.0, 22,
                        "Currently full — next bus in 8 min", stops),
                make("M1", "Blue Line Express", TransportMode.METRO, VehicleStatus.READY, "BLR-M1-07",
                        "Metro Operations", null, "owner@transitpulse.dev", "metro-blue", "Blue Line Metro",
                        List.of("central", "stadium", "techpark", "airport"), 0, 180, 68, 15, 4.5, 48,
                        "Doors open on Platform 1 — every 5 min", stops),
                make("M2", "Green Line Local", TransportMode.METRO, VehicleStatus.EN_ROUTE, "BLR-M2-14",
                        "Metro Operations", null, "owner@transitpulse.dev", "metro-green", "Green Line Metro",
                        List.of("university", "hospital", "stadium", "mall"), 1, 160, 42, 15, 4.0, 45,
                        "Arriving Stadium in 3 min", stops),
                makeFlex("A-44", "Shared Auto #44", TransportMode.AUTO, VehicleStatus.READY, "KA-01-A-4421",
                        "Ravi Shankar", "central", 3, 2, 20, 11.0, 26, "Standing outside Gate 1 — ready to go", stops),
                makeFlex("A-78", "City Auto #78", TransportMode.AUTO, VehicleStatus.READY, "KA-04-A-7892",
                        "Imran Khan", "market", 3, 3, 22, 12.0, 27, "Metered or shared ride — UPI accepted", stops),
                makeFlex("T-309", "City Cab T-309", TransportMode.TAXI, VehicleStatus.READY, "KA-01-T-3095",
                        "Arjun Mehta", "central", 4, 4, 45, 16.0, 34, "Clean AC sedan at pickup bay", stops),
                makeFlex("T-512", "Share Taxi T-512", TransportMode.TAXI, VehicleStatus.READY, "KA-03-T-5120",
                        "Priya Reddy", "stadium", 4, 2, 30, 9.0, 32, "Going toward Tech Park & Airport", stops),
                makeFlex("T-884", "Airport Taxi T-884", TransportMode.TAXI, VehicleStatus.READY, "KA-01-T-8840",
                        "Joseph Thomas", "techpark", 4, 4, 50, 18.0, 36, "Ready at Tech Park Gate 2", stops)
        );
        vehicleRepository.saveAll(list);
    }

    private Vehicle make(
            String code, String name, TransportMode mode, VehicleStatus status, String plate,
            String driverName, String driverEmail, String ownerEmail, String routeId, String routeName,
            List<String> stopIds, int curIdx, int totalSeats, int availSeats,
            int baseFare, double perKmFare, double speedKmh, String note, Map<String, Stop> stops
    ) {
        Stop s = stops.get(stopIds.get(curIdx));
        Vehicle v = new Vehicle();
        v.setCode(code);
        v.setName(name);
        v.setMode(mode);
        v.setStatus(status);
        v.setPlateNumber(plate);
        v.setDriverName(driverName);
        v.setDriverEmail(driverEmail);
        v.setOwnerEmail(ownerEmail);
        v.setRouteId(routeId);
        v.setRouteName(routeName);
        v.setStopIds(stopIds);
        v.setCurrentStopIndex(curIdx);
        v.setCurrentStopId(s.getId());
        v.setLat(s.getLat());
        v.setLng(s.getLng());
        v.setTotalSeats(totalSeats);
        v.setAvailableSeats(availSeats);
        v.setBaseFare(baseFare);
        v.setPerKmFare(perKmFare);
        v.setSpeedKmh(speedKmh);
        v.setNote(note);
        v.setLastUpdated(Instant.now());
        return v;
    }

    private Vehicle makeFlex(
            String code, String name, TransportMode mode, VehicleStatus status, String plate,
            String driverName, String stopId, int totalSeats, int availSeats,
            int baseFare, double perKmFare, double speedKmh, String note, Map<String, Stop> stops
    ) {
        Stop s = stops.get(stopId);
        Vehicle v = new Vehicle();
        v.setCode(code);
        v.setName(name);
        v.setMode(mode);
        v.setStatus(status);
        v.setPlateNumber(plate);
        v.setDriverName(driverName);
        v.setDriverEmail("driver@transitpulse.dev");
        v.setOwnerEmail("owner@transitpulse.dev");
        v.setRouteName(mode == TransportMode.AUTO ? "On-Demand Auto" : "On-Demand Taxi");
        v.setCurrentStopId(s.getId());
        v.setLat(s.getLat());
        v.setLng(s.getLng());
        v.setTotalSeats(totalSeats);
        v.setAvailableSeats(availSeats);
        v.setBaseFare(baseFare);
        v.setPerKmFare(perKmFare);
        v.setSpeedKmh(speedKmh);
        v.setNote(note);
        v.setLastUpdated(Instant.now());
        return v;
    }
}
