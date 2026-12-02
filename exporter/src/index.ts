import { createServer } from "node:http";
import { AdsbApiError, fetchAircraftAround, type AdsbAircraft } from "./adsb.js";
import { loadFleet, normalizeRegistration, type Aircraft } from "./fleet.js";
import { metrics, registry } from "./metrics.js";
import { simulateTraffic } from "./simulator.js";
import { fetchWeather, stationsFor, type StationWeather } from "./weather.js";

const config = {
  port: Number(process.env.PORT ?? 9101),
  fleetFile: process.env.FLEET_FILE ?? "../config/fleet.example.json",
  pollIntervalSec: Math.max(5, Number(process.env.POLL_INTERVAL_SECONDS ?? 15)),
  // Centre of the polled area; the radius should cover all bases.
  centerLat: Number(process.env.AREA_LAT ?? 46.0),
  centerLon: Number(process.env.AREA_LON ?? -73.5),
  radiusNm: Number(process.env.AREA_RADIUS_NM ?? 200),
  simulate: process.env.SIMULATE === "true",
  // METARs are issued hourly; 10 min keeps the dashboard fresh without hammering aviationweather.gov.
  weatherIntervalSec: Math.max(60, Number(process.env.WEATHER_INTERVAL_SECONDS ?? 600)),
};

const EMERGENCY_SQUAWKS = new Set(["7500", "7600", "7700"]);
const fleet = await loadFleet(config.fleetFile);
const FLEET = fleet.aircraft;
const fleetByReg = new Map(FLEET.map((ac) => [normalizeRegistration(ac.registration), ac]));
const labelsOf = (ac: Aircraft) => ({ registration: ac.registration, model: ac.model, base: ac.base.icao });

for (const ac of FLEET) {
  metrics.info.set(
    { ...labelsOf(ac), base_name: ac.base.name, operation: ac.operation, engines: ac.engines },
    1,
  );
}

function updateAircraft(ac: Aircraft, contact: AdsbAircraft | undefined, elapsedSec: number): void {
  const labels = labelsOf(ac);
  metrics.emergency.remove({ ...labels, squawk: "7500" });
  metrics.emergency.remove({ ...labels, squawk: "7600" });
  metrics.emergency.remove({ ...labels, squawk: "7700" });

  if (!contact) {
    metrics.visible.set(labels, 0);
    metrics.airborne.set(labels, 0);
    // Drop live values so a stale position is not displayed as current.
    for (const g of [metrics.altitude, metrics.groundSpeed, metrics.verticalRate, metrics.track, metrics.latitude, metrics.longitude]) {
      g.remove(labels);
    }
    return;
  }

  const onGround = contact.alt_baro === "ground";
  const altitude = typeof contact.alt_baro === "number" ? contact.alt_baro : (contact.alt_geom ?? 0);
  metrics.visible.set(labels, 1);
  metrics.airborne.set(labels, onGround ? 0 : 1);
  metrics.altitude.set(labels, onGround ? 0 : altitude);
  metrics.lastSeen.set(labels, Date.now() / 1000 - (contact.seen ?? 0));

  if (contact.gs !== undefined) metrics.groundSpeed.set(labels, contact.gs);
  const rate = contact.baro_rate ?? contact.geom_rate;
  if (rate !== undefined) metrics.verticalRate.set(labels, rate);
  if (contact.track !== undefined) metrics.track.set(labels, contact.track);
  if (contact.lat !== undefined && contact.lon !== undefined) {
    metrics.latitude.set(labels, contact.lat);
    metrics.longitude.set(labels, contact.lon);
  }
  if (contact.squawk && EMERGENCY_SQUAWKS.has(contact.squawk)) {
    metrics.emergency.set({ ...labels, squawk: contact.squawk }, 1);
  }
  if (!onGround) {
    metrics.airborneSeconds.inc(labels, elapsedSec);
  }
}

async function timedFetch(): Promise<AdsbAircraft[]> {
  const endTimer = metrics.requestDuration.startTimer({ endpoint: "point" });
  try {
    const traffic = await fetchAircraftAround(config.centerLat, config.centerLon, config.radiusNm);
    metrics.requests.inc({ endpoint: "point", status: "success" });
    return traffic;
  } catch (err) {
    metrics.requests.inc({ endpoint: "point", status: "error" });
    throw err;
  } finally {
    endTimer();
  }
}

let lastPollAt = Date.now();
let backoffUntil = 0;
let consecutiveFailures = 0;
const MAX_BACKOFF_SEC = 300;

async function fetchLiveTraffic(now: number): Promise<AdsbAircraft[] | undefined> {
  if (now < backoffUntil) return undefined;
  try {
    const traffic = await timedFetch();
    consecutiveFailures = 0;
    metrics.trafficInArea.set(traffic.length);
    metrics.lastPoll.set(now / 1000);
    return traffic;
  } catch (err) {
    consecutiveFailures++;
    const retryAfter = err instanceof AdsbApiError ? err.retryAfterSec : undefined;
    const delaySec = Math.min(MAX_BACKOFF_SEC, retryAfter ?? config.pollIntervalSec * 2 ** consecutiveFailures);
    backoffUntil = now + delaySec * 1000;
    console.error(`[poll] ${(err as Error).message} — backing off ${Math.round(delaySec)}s`);
    return undefined;
  }
}

async function poll(): Promise<void> {
  const now = Date.now();
  const elapsedSec = (now - lastPollAt) / 1000;

  const live = await fetchLiveTraffic(now);
  // Without live data and without simulation there is nothing new: keep the last known state.
  if (!live && !config.simulate) return;

  lastPollAt = now;
  let traffic = live ?? [];
  if (config.simulate) {
    traffic = traffic.concat(simulateTraffic(FLEET, now));
  }

  const contacts = new Map<string, AdsbAircraft>();
  for (const contact of traffic) {
    if (!contact.r) continue;
    const reg = normalizeRegistration(contact.r);
    if (fleetByReg.has(reg)) contacts.set(reg, contact);
  }

  for (const [reg, ac] of fleetByReg) {
    updateAircraft(ac, contacts.get(reg), elapsedSec);
  }

  const seen = [...contacts.keys()].join(", ") || "none";
  console.log(`[poll] ${live ? `${live.length} aircraft in area` : "live data unavailable"}, club aircraft seen: ${seen}`);
}

const weatherStations = stationsFor(fleet.bases);
let weather: StationWeather[] = [];

async function refreshWeather(): Promise<void> {
  try {
    weather = await fetchWeather(weatherStations);
    console.log(`[weather] updated ${weather.length} stations`);
  } catch (err) {
    // Keep serving the last known reports.
    console.error(`[weather] ${(err as Error).message}`);
  }
}

const server = createServer(async (req, res) => {
  if (req.url === "/metrics") {
    res.writeHead(200, { "Content-Type": registry.contentType });
    res.end(await registry.metrics());
    return;
  }
  if (req.url === "/weather") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(weather));
    return;
  }
  if (req.url === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  res.writeHead(404).end();
});

server.listen(config.port, () => {
  console.log(`club-fleet-exporter listening on :${config.port} (fleet="${fleet.name}", ${FLEET.length} aircraft, simulate=${config.simulate}, poll every ${config.pollIntervalSec}s)`);
});

void poll();
const timer = setInterval(() => void poll(), config.pollIntervalSec * 1000);
void refreshWeather();
const weatherTimer = setInterval(() => void refreshWeather(), config.weatherIntervalSec * 1000);

const shutdown = () => {
  clearInterval(timer);
  clearInterval(weatherTimer);
  server.close(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
