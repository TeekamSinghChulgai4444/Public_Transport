package com.transitpulse.service;

import com.transitpulse.dto.VehicleDtos.LiveEvent;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
public class LiveUpdatePublisher {

    private final SimpMessagingTemplate messagingTemplate;

    public LiveUpdatePublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void publishVehicleEvent(String reason, String vehicleId) {
        LiveEvent event = new LiveEvent(reason, vehicleId, Instant.now());
        messagingTemplate.convertAndSend("/topic/vehicles", event);
    }
}
