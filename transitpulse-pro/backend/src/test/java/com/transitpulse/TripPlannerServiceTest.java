package com.transitpulse;

import com.transitpulse.dto.TripDtos.TripPlanResponse;
import com.transitpulse.model.TransportMode;
import com.transitpulse.service.TripPlannerService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class TripPlannerServiceTest {

    @Autowired
    private TripPlannerService tripPlannerService;

    @Test
    void onlyTaxiPresetReturnsOnlyTaxisSortedNearestFirst() {
        TripPlanResponse res = tripPlannerService.planTrips(
                "central", "techpark", null, null, "best", "ONLY_TAXI", Set.of(), false, false);
        assertFalse(res.options().isEmpty());
        assertTrue(res.options().stream().allMatch(o -> o.mode() == TransportMode.TAXI));
        for (int i = 1; i < res.options().size(); i++) {
            assertTrue(res.options().get(i - 1).pickupDistanceKm() <= res.options().get(i).pickupDistanceKm());
        }
    }

    @Test
    void leastAmountPresetSortsByCheapestAcrossAllModes() {
        TripPlanResponse res = tripPlannerService.planTrips(
                "central", "techpark", null, null, "best", "LEAST_AMOUNT", Set.of(), false, false);
        assertTrue(res.options().size() >= 3);
        for (int i = 1; i < res.options().size(); i++) {
            assertTrue(res.options().get(i - 1).estimatedFare() <= res.options().get(i).estimatedFare());
        }
    }

    @Test
    void nearestVehiclePresetSortsByPickupDistance() {
        TripPlanResponse res = tripPlannerService.planTrips(
                "central", "techpark", null, null, "best", "NEAREST_VEHICLE", Set.of(), false, false);
        assertTrue(res.options().size() >= 3);
        for (int i = 1; i < res.options().size(); i++) {
            assertTrue(res.options().get(i - 1).pickupDistanceKm() <= res.options().get(i).pickupDistanceKm());
        }
    }
}
