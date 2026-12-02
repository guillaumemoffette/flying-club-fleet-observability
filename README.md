# Flying Club Fleet Observability

Live observability dashboard for a flying club fleet, built on Grafana + Prometheus with live ADS-B data from [adsb.lol](https://adsb.lol) (open, community-fed ADS-B network) and METAR/TAF from [aviationweather.gov](https://aviationweather.gov). The fleet and bases are plain config, so it works for any club.

![Dashboard](docs/dashboard.png)

```mermaid
flowchart LR
  A[adsb.lol API] -->|poll 15s| B[club-fleet-exporter<br/>TypeScript / Node]
  W[aviationweather.gov] -->|METAR/TAF every 10 min| B
  B -->|/metrics| C[Prometheus]
  C --> D[Grafana dashboard]
  B -->|/weather JSON| E[Infinity datasource]
  E --> D
  E --> P[Weather Briefing<br/>custom panel plugin]
  P --> D
```

## Features

- Live map of club aircraft (rotated by track, coloured by altitude)
- Fleet status table: airborne / on ground / not seen, altitude, ground speed, last contact
- Activity timeline per aircraft, altitude and speed history
- Observed flight hours per aircraft and per base
- Weather at each base: flight category (VFR/MVFR/IFR/LIFR), wind, visibility, ceiling, altimeter (bases without a reporting station use a nearby one, see `metarStation`)
- **Weather Briefing panel** (custom plugin, [weather-panel/](weather-panel/)): decoded METAR, TAF drawn as a flight-category timeline with TEMPO/PROB lanes, and every TAF group in plain English
- Exporter health: API request rate, latency (p50/p95), traffic in the area
- Filters by base and aircraft

## Weather Briefing panel

A Grafana panel plugin written from scratch in TypeScript + React (`@grafana/data`, `@grafana/ui`, Emotion, theme-aware), bundled with Rollup as an AMD module like `@grafana/create-plugin` output.

- `src/parser/`: dependency-free METAR/TAF parser (wind, gusts, fractional and metric visibility, weather codes, cloud layers, FM/BECMG/TEMPO/PROB groups, month rollover) with Vitest unit tests
- Prevailing conditions are rebuilt at each FM/BECMG boundary; TEMPO/PROB groups are overlaid on them to get their own flight category
- Hover a timeline segment for the decoded forecast; options for UTC or dashboard time zone, raw text, card width

It reads any frame with `METAR` / `TAF` string fields, so it works with other datasources too. `docker compose up` builds it into the Grafana image ([grafana/Dockerfile](grafana/Dockerfile)); it is unsigned and allowed through `GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS`. See [weather-panel/README.md](weather-panel/README.md).

## Run

Requires Docker.

```powershell
docker compose up -d --build
```

- Grafana: http://localhost:3000 (anonymous viewer, admin / admin)
- Prometheus: http://localhost:9090
- Exporter metrics: http://localhost:9101/metrics
- Weather JSON: http://localhost:9101/weather

### Your fleet

By default the exporter loads the fictitious fleet in [config/fleet.example.json](config/fleet.example.json). To track your own club, copy it to `config/fleet.json` (git-ignored) and point `.env` to it:

```
FLEET=fleet.json
```

```json
{
  "name": "My Flying Club",
  "bases": [
    { "icao": "CXXX", "name": "Small field", "lat": 45.5, "lon": -73.5, "metarStation": "CYHU" }
  ],
  "aircraft": [
    { "registration": "C-GABC", "model": "Cessna 172", "base": "CXXX", "operation": "VFR", "engines": "single" }
  ]
}
```

`metarStation` is optional and defaults to the base's own ICAO code.

### Demo mode

Club aircraft are only visible when flying with a transponder received by an ADS-B/MLAT feeder.
To develop or demo the dashboard any time, enable the built-in simulator (a few aircraft fly loops around their base) in `.env`:

```
SIMULATE=true
```

## Metrics

| Metric | Description |
| --- | --- |
| `fleet_aircraft_info` | Static info (model, base, operation, engines) |
| `fleet_aircraft_visible` / `fleet_aircraft_airborne` | Current state (0/1) |
| `fleet_aircraft_altitude_feet`, `_ground_speed_knots`, `_vertical_rate_fpm`, `_track_degrees` | Live flight data |
| `fleet_aircraft_latitude_degrees` / `_longitude_degrees` | Position |
| `fleet_aircraft_airborne_seconds_total` | Observed airborne time (counter) |
| `fleet_aircraft_emergency` | Squawk 7500 / 7600 / 7700 |
| `adsb_api_requests_total`, `adsb_api_request_duration_seconds` | Exporter health |

## Configuration (exporter)

| Variable | Default | Description |
| --- | --- | --- |
| `FLEET_FILE` | `../config/fleet.example.json` | Fleet config (in Docker: `/config/${FLEET}`) |
| `POLL_INTERVAL_SECONDS` | `15` | Poll interval (min 5) |
| `AREA_LAT` / `AREA_LON` | `46.0` / `-73.5` | Centre of the polled area |
| `AREA_RADIUS_NM` | `200` | Radius in nautical miles (max 250) |
| `SIMULATE` | `false` | Add simulated traffic |
| `WEATHER_INTERVAL_SECONDS` | `600` | METAR/TAF refresh interval (min 60) |

## Roadmap

- [ ] Alerting: emergency squawk, aircraft not seen for N days
- [ ] Flight detection (take-off / landing events) and logs in Loki
- [x] Custom Grafana panel plugin: weather briefing
- [ ] Custom panel: flight profile / fleet board
