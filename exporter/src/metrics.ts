import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "@prometheus-io/client";

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

const aircraftLabels = ["registration", "model", "base"] as const;

export const metrics = {
  info: new Gauge({
    name: "fleet_aircraft_info",
    help: "Static information about each club aircraft (always 1).",
    labelNames: [...aircraftLabels, "base_name", "operation", "engines"],
    registers: [registry],
  }),
  visible: new Gauge({
    name: "fleet_aircraft_visible",
    help: "1 if the aircraft is currently received on ADS-B/MLAT, 0 otherwise.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  airborne: new Gauge({
    name: "fleet_aircraft_airborne",
    help: "1 if the aircraft is currently airborne, 0 otherwise.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  altitude: new Gauge({
    name: "fleet_aircraft_altitude_feet",
    help: "Barometric altitude in feet (0 on the ground).",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  groundSpeed: new Gauge({
    name: "fleet_aircraft_ground_speed_knots",
    help: "Ground speed in knots.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  verticalRate: new Gauge({
    name: "fleet_aircraft_vertical_rate_fpm",
    help: "Vertical rate in feet per minute.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  track: new Gauge({
    name: "fleet_aircraft_track_degrees",
    help: "Track over ground in degrees.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  latitude: new Gauge({
    name: "fleet_aircraft_latitude_degrees",
    help: "Last known latitude.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  longitude: new Gauge({
    name: "fleet_aircraft_longitude_degrees",
    help: "Last known longitude.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  emergency: new Gauge({
    name: "fleet_aircraft_emergency",
    help: "1 if the aircraft squawks 7500, 7600 or 7700.",
    labelNames: [...aircraftLabels, "squawk"],
    registers: [registry],
  }),
  lastSeen: new Gauge({
    name: "fleet_aircraft_last_seen_timestamp_seconds",
    help: "Unix timestamp of the last ADS-B message received for the aircraft.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  airborneSeconds: new Counter({
    name: "fleet_aircraft_airborne_seconds_total",
    help: "Accumulated airborne time observed by the exporter.",
    labelNames: aircraftLabels,
    registers: [registry],
  }),
  trafficInArea: new Gauge({
    name: "adsb_traffic_in_area",
    help: "Number of aircraft (any operator) received in the polled area.",
    registers: [registry],
  }),
  requests: new Counter({
    name: "adsb_api_requests_total",
    help: "Requests made to the ADS-B API.",
    labelNames: ["endpoint", "status"],
    registers: [registry],
  }),
  requestDuration: new Histogram({
    name: "adsb_api_request_duration_seconds",
    help: "Latency of requests to the ADS-B API.",
    labelNames: ["endpoint"],
    buckets: [0.1, 0.25, 0.5, 1, 2, 5, 10],
    registers: [registry],
  }),
  lastPoll: new Gauge({
    name: "adsb_last_successful_poll_timestamp_seconds",
    help: "Unix timestamp of the last successful poll.",
    registers: [registry],
  }),
};
