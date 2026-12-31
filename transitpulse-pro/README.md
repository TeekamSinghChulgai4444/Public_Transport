# TransitPulse Pro — Real-Time Public Transport Web Platform

A production-structured, two-sided public transport web application built with:

- **Backend:** Java 21 + Spring Boot 3 (REST API, Spring WebSocket STOMP, Spring Security + JWT, Spring Data JPA, Swagger/OpenAPI, JUnit 5)
- **Database:** H2 (zero-setup default dev profile) **+** PostgreSQL 16 + PostGIS (`postgres` profile via Docker Compose)
- **Frontend:** Next.js 15 (React 19 + TypeScript + Tailwind CSS + **Leaflet / OpenStreetMap** live map)

## Features

- **Passenger Mode**
  - Place A → Place B routing (or browse all nearby vehicles) + **Use GPS** nearest stop lookup
  - **3 Quick Filter Modes:**
    1. **Only Taxi** (`preset=ONLY_TAXI`) — taxis & cabs only, sorted nearest first
    2. **Least Amount (Any Vehicle)** (`preset=LEAST_AMOUNT`) — cheapest across Bus, Metro, Auto & Taxi
    3. **Nearest Vehicle** (`preset=NEAREST_VEHICLE`) — closest vehicle to you right now
  - Sort by **Best** (balanced score), **Nearest**, **Lowest ₹**, or **Lowest km**
  - Real interactive **OpenStreetMap** live map with colored mode markers, pulsing green rings for `READY` vehicles, seat-count badges, and route highlighting
  - Hold / release seats live (protected by JWT authentication)
- **Driver Mode** *(requires `DRIVER` or `OWNER` login)*
  - One-tap status broadcast: **Ready to Transfer**, **En Route**, **Full**, **Offline**
  - Instant seat-count controls (`Full (0)`, `-5`, `-1`, `+1`, `+5`, `All Free`)
  - Move to any stop or advance **Next Stop →** live on the map
  - Broadcast live notes to passengers
- **Fleet Owner Mode** *(requires `OWNER` login)*
  - Live KPI dashboard (fleet count, ready count, available seats, occupancy %)
  - Add new vehicles, update status inline, and delete vehicles
- **Live Real-Time Sync**
  - Every driver update, seat hold, or new vehicle broadcasts instantly over **Spring WebSocket (STOMP `/topic/vehicles`)**

---

## Demo Accounts (Password: `demo123`)

| Role | Email |
|---|---|
| Passenger | `passenger@transitpulse.dev` |
| Driver | `driver@transitpulse.dev` |
| Fleet Owner | `owner@transitpulse.dev` |

---

## How to Run Locally

### 1. Run Backend (Java 21 + Spring Boot 3)

**Easiest way (IntelliJ IDEA Community):**
1. Open the `backend/` folder as a Maven project in IntelliJ IDEA (it includes Maven automatically).
2. Run `TransitPulseApplication.java`.
3. Backend starts at **`http://localhost:8080`**
   - Swagger API Docs: `http://localhost:8080/swagger-ui.html`
   - H2 Database Console: `http://localhost:8080/h2-console` (`jdbc:h2:mem:transitpulse`, user `sa`, empty password)

**With PostgreSQL + PostGIS (Docker):**
```bash
docker compose up -d
cd backend
mvn spring-boot:run -Dspring-boot.run.profiles=postgres
```

**Run Backend Tests:**
```bash
cd backend
mvn test
```

### 2. Run Frontend (Next.js + TypeScript + Tailwind + OpenStreetMap)

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:3000`** in Chrome.

---

## Key API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register as Passenger / Driver / Owner |
| `POST` | `/api/auth/login` | Public | Login and get JWT token |
| `GET` | `/api/stops` | Public | List all city stops |
| `GET` | `/api/stops/nearest?lat=&lng=` | Public | Find nearest stop to GPS coordinates |
| `GET` | `/api/routes` | Public | List bus & metro routes |
| `GET` | `/api/trips/plan` | Public | Smart planner (`preset=ONLY_TAXI`, `LEAST_AMOUNT`, `NEAREST_VEHICLE`, or `sort=best\|nearest\|price\|distance`) |
| `GET` | `/api/vehicles` | Public | List all live vehicles |
| `POST` | `/api/vehicles` | `OWNER` | Add a new vehicle |
| `PATCH` | `/api/vehicles/{id}` | `DRIVER`, `OWNER` | Update status, seats, stop, or note |
| `POST` | `/api/vehicles/{id}/advance` | `DRIVER`, `OWNER` | Advance vehicle to next stop |
| `POST` | `/api/vehicles/{id}/seat` | Authenticated | Hold or release 1 seat |
| `DELETE` | `/api/vehicles/{id}` | `OWNER` | Remove a vehicle |
| `WS` | `/ws` → `/topic/vehicles` | Public | Live WebSocket updates |

---

## Study Order (Learn While Reading This Code)

1. `backend/src/main/java/com/transitpulse/model/` — Entities & enums (`Vehicle`, `Stop`, `TransitRoute`, `AppUser`, `Role`)
2. `repository/` — Spring Data JPA queries
3. `service/TripPlannerService.java` & `service/GeoService.java` — Haversine math + scoring + 3 filter presets
4. `service/VehicleService.java` & `service/LiveUpdatePublisher.java` — Business rules + WebSocket broadcast
5. `controller/` — Clean REST endpoints & validation (`GlobalExceptionHandler`)
6. `security/` & `config/SecurityConfig.java` — Stateless JWT auth & role-based protection
7. `frontend/src/lib/api.ts` & `frontend/src/lib/ws.ts` — Calling REST & WebSocket from TypeScript
8. `frontend/src/components/` — Modular React components + **Leaflet/OpenStreetMap** live map
