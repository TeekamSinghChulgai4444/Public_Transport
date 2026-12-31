package com.transitpulse.service;

import com.transitpulse.model.Stop;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class GeoService {

    private static final double EARTH_RADIUS_KM = 6371.0;

    public double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.pow(Math.sin(dLng / 2), 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return EARTH_RADIUS_KM * c;
    }

    public double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    public Stop findNearestStop(List<Stop> stops, double lat, double lng) {
        Stop nearest = null;
        double minDist = Double.MAX_VALUE;
        for (Stop stop : stops) {
            double dist = haversineKm(lat, lng, stop.getLat(), stop.getLng());
            if (dist < minDist) {
                minDist = dist;
                nearest = stop;
            }
        }
        return nearest;
    }

    public double routePathDistanceKm(Map<String, Stop> stopsById, List<String> stopIds, int fromIdx, int toIdx) {
        if (stopIds == null || stopIds.isEmpty() || fromIdx == toIdx) {
            return 0.0;
        }
        double total = 0.0;
        int step = toIdx > fromIdx ? 1 : -1;
        for (int i = fromIdx; i != toIdx; i += step) {
            Stop a = stopsById.get(stopIds.get(i));
            Stop b = stopsById.get(stopIds.get(i + step));
            if (a != null && b != null) {
                total += haversineKm(a.getLat(), a.getLng(), b.getLat(), b.getLng()) * 1.18;
            }
        }
        return total;
    }
}
