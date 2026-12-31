package com.transitpulse.controller;

import com.transitpulse.dto.TripDtos.TripPlanResponse;
import com.transitpulse.model.TransportMode;
import com.transitpulse.service.TripPlannerService;
import org.springframework.web.bind.annotation.*;

import java.util.EnumSet;
import java.util.Set;

@RestController
@RequestMapping("/api/trips")
public class TripController {

    private final TripPlannerService tripPlannerService;

    public TripController(TripPlannerService tripPlannerService) {
        this.tripPlannerService = tripPlannerService;
    }

    /**
     * Plans A->B or nearest vehicles.
     * Supports preset=ONLY_TAXI | LEAST_AMOUNT | NEAREST_VEHICLE
     * or sort=best | nearest | price | distance.
     */
    @GetMapping("/plan")
    public TripPlanResponse plan(
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(defaultValue = "best") String sort,
            @RequestParam(required = false) String preset,
            @RequestParam(required = false) String modes,
            @RequestParam(defaultValue = "false") boolean onlySeats,
            @RequestParam(defaultValue = "false") boolean onlyReady
    ) {
        Set<TransportMode> modeSet = EnumSet.noneOf(TransportMode.class);
        if (modes != null && !modes.isBlank()) {
            for (String m : modes.split(",")) {
                try {
                    modeSet.add(TransportMode.valueOf(m.trim().toUpperCase()));
                } catch (IllegalArgumentException ignored) {
                }
            }
        }
        return tripPlannerService.planTrips(from, to, lat, lng, sort, preset, modeSet, onlySeats, onlyReady);
    }
}
