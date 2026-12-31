package com.transitpulse.model;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "transit_routes")
public class TransitRoute {

    @Id
    @Column(length = 40)
    private String id;

    @Column(nullable = false, length = 16)
    private String code;

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TransportMode mode;

    @Column(nullable = false, length = 16)
    private String color;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "route_stops", joinColumns = @JoinColumn(name = "route_id"))
    @OrderColumn(name = "stop_order")
    @Column(name = "stop_id", length = 40)
    private List<String> stopIds = new ArrayList<>();

    public TransitRoute() {}

    public TransitRoute(String id, String code, String name, TransportMode mode, String color, List<String> stopIds) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.mode = mode;
        this.color = color;
        this.stopIds = new ArrayList<>(stopIds);
    }

    public String getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public TransportMode getMode() { return mode; }
    public String getColor() { return color; }
    public List<String> getStopIds() { return stopIds; }
}
