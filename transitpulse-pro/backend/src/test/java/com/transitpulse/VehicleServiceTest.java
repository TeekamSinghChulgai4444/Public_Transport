package com.transitpulse;

import com.transitpulse.dto.VehicleDtos.UpdateVehicleRequest;
import com.transitpulse.dto.VehicleDtos.VehicleResponse;
import com.transitpulse.model.VehicleStatus;
import com.transitpulse.service.VehicleService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class VehicleServiceTest {

    @Autowired
    private VehicleService vehicleService;

    @Test
    void updatingSeatsToZeroSetsStatusFullAndRestoringSetsReady() {
        VehicleResponse first = vehicleService.listAll().getFirst();

        VehicleResponse full = vehicleService.updateVehicle(
                first.id(),
                new UpdateVehicleRequest(null, 0, null, null, null, null, null, null, null, null)
        );
        assertEquals(0, full.availableSeats());
        assertEquals(VehicleStatus.FULL, full.status());

        VehicleResponse reopened = vehicleService.updateVehicle(
                first.id(),
                new UpdateVehicleRequest(null, 8, null, null, null, null, null, null, null, null)
        );
        assertEquals(8, reopened.availableSeats());
        assertEquals(VehicleStatus.READY, reopened.status());
    }
}
