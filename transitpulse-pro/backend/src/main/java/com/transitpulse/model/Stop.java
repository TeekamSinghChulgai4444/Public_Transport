package com.transitpulse.model;

import jakarta.persistence.*;

@Entity
@Table(name = "stops")
public class Stop {

    @Id
    @Column(length = 40)
    private String id;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(nullable = false, length = 40)
    private String shortName;

    @Column(nullable = false, length = 40)
    private String zone;

    @Column(nullable = false)
    private double lat;

    @Column(nullable = false)
    private double lng;

    public Stop() {}

    public Stop(String id, String name, String shortName, String zone, double lat, double lng) {
        this.id = id;
        this.name = name;
        this.shortName = shortName;
        this.zone = zone;
        this.lat = lat;
        this.lng = lng;
    }

    public String getId() { return id; }
    public String getName() { return name; }
    public String getShortName() { return shortName; }
    public String getZone() { return zone; }
    public double getLat() { return lat; }
    public double getLng() { return lng; }
}
