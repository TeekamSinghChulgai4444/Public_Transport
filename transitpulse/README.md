# TransitPulse

A two-sided, real-time public transport finder & driver seat-availability web app.

## Features

- **Passenger Mode:**
  - Pick **Place A → Place B** (or browse **all nearby vehicles**) and optionally use **GPS** to snap to the nearest stop.
  - Switch rankings live between **Best** (balanced score across proximity, ETA, fare, seats & ready status), **Nearest**, **Lowest Price**, and **Lowest Distance**.
  - Filter by transport mode (**Bus, Metro, Auto, Taxi**), **Seats free**, and **Ready now**.
  - Interactive live SVG transit map with clickable stops, pulsing green `Ready` indicators, seat-count badges, and animated highlighted routes.
  - **Hold Seat / Release** demo action that updates seat counts in real time across all connected tabs.
- **Driver Mode:**
  - Big one-tap status toggles: **Ready to Transfer**, **En Route**, **Full**, **Offline**.
  - Instant seat-count controls (`Full (0)`, `-5`, `-1`, `+1`, `+5`, `All Free`).
  - Update current stop or tap **Next Stop →** to move live on the map.
  - Send quick broadcast notes to passengers (e.g., *"Leaving in 2 minutes"*).
- **Fleet Owner Mode:**
  - Live KPI overview (total fleet, ready vehicles, available seats, average occupancy).
  - Operator filter, inline seat & status controls, and **+ Add Vehicle** modal.
- **Live Split View:**
  - Side-by-side **Driver** panel + **Passenger** results feed so you can test instant real-time updates on a single screen.

## Run Locally

Requires Node.js 18+ (zero external npm packages needed).

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Run Tests

```bash
npm test
```

## Project Structure

- `server.js` — Node HTTP server, REST API, Server-Sent Events (`/api/stream`), static file serving
- `src/seed-data.js` — Sample stops, routes, operators, and live vehicles (Metroville)
- `src/planner.js` — Haversine distance calculations & **Best / Nearest / Lowest Price / Lowest Distance** ranking engine
- `src/store.js` — In-memory state store with atomic JSON persistence (`data/state.json`) and live event broadcasts
- `public/` — Responsive frontend SPA (`index.html`, `styles.css`, `js/app.js`, `js/map.js`, `js/ui.js`)
- `tests/planner.test.js` — Automated unit tests for routing, sorting, seat clamping, and hold/release logic
