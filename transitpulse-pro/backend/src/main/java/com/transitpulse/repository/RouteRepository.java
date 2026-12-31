package com.transitpulse.repository;

import com.transitpulse.model.TransitRoute;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RouteRepository extends JpaRepository<TransitRoute, String> {
}
