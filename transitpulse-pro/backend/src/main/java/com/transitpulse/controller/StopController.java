package com.transitpulse.controller;

import com.transitpulse.dto.TripDtos.NearestStopResponse;
import com.transitpulse.model.Stop;
import com.transitpulse.model.TransitRoute;
import com.transitpulse.repository.RouteRepository;
import com.transitpulse.repository.StopRepository;
import com.transitpulse.service.TripPlannerService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StopController {

    private final StopRepository stopRepository;
    private final RouteRepository routeRepository;
    private final TripPlannerService tripPlannerService;

    public StopController(
            StopRepository stopRepository,
            RouteRepository routeRepository,
            TripPlannerService tripPlannerService
    ) {
        this.stopRepository = stopRepository;
        this.routeRepository = routeRepository;
        this.tripPlannerService = tripPlannerService;
    }

    @GetMapping("/stops")
    public List<Stop> listStops() {
        return stopRepository.findAll();
    }

    @GetMapping("/stops/nearest")
    public NearestStopResponse nearestStop(@RequestParam double lat, @RequestParam double lng) {
        return tripPlannerService.findNearestStop(lat, lng);
    }

    @GetMapping("/routes")
    public List<TransitRoute> listRoutes() {
        return routeRepository.findAll();
    }
}
