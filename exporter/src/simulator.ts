import type { AdsbAircraft } from "./adsb.js";
import type { Aircraft } from "./fleet.js";

const NM_IN_DEG_LAT = 1 / 60;

/**
 * Generates fake ADS-B traffic for a handful of club aircraft so the dashboard
 * can be developed and demoed even when no club aircraft is flying.
 * Each simulated aircraft loops: on the ground at its base, then flies a circle around it.
 */
export function simulateTraffic(fleet: Aircraft[], now = Date.now()): AdsbAircraft[] {
  const periodSec = 40 * 60;
  const simulated = fleet.filter((_, i) => i % 4 === 0);

  return simulated.map((ac, i) => {
    const phase = ((now / 1000 / periodSec) + i * 0.37) % 1;
    const hex = `sim${i.toString(16).padStart(3, "0")}`;

    if (phase < 0.2) {
      return { hex, r: ac.registration, alt_baro: "ground", gs: 0, lat: ac.base.lat, lon: ac.base.lon, squawk: "1200", seen: 0.5 };
    }

    const flight = (phase - 0.2) / 0.8;
    const angle = flight * 2 * Math.PI;
    const radiusNm = 6 + (i % 3) * 4;
    const dLat = Math.sin(angle) * radiusNm * NM_IN_DEG_LAT;
    const dLon = (Math.cos(angle) - 1) * radiusNm * NM_IN_DEG_LAT / Math.cos((ac.base.lat * Math.PI) / 180);
    const altitude = Math.round(300 + Math.sin(flight * Math.PI) * (3500 + i * 500));
    const verticalRate = Math.round(Math.cos(flight * Math.PI) * 700);
    const track = ((90 - (angle * 180) / Math.PI) % 360 + 360) % 360;

    return {
      hex,
      r: ac.registration,
      alt_baro: altitude,
      gs: ac.engines === "multi" ? 160 : 100,
      baro_rate: verticalRate,
      track,
      lat: ac.base.lat + dLat,
      lon: ac.base.lon + dLon,
      squawk: "1200",
      seen: 0.5,
    };
  });
}
