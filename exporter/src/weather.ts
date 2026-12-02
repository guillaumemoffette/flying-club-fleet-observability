import type { Base } from "./fleet.js";

const API_URL = "https://aviationweather.gov/api/data/metar";
const HPA_TO_INHG = 0.02953;

/** Subset of the aviationweather.gov METAR JSON (with `taf=true`). */
interface AwcMetar {
  icaoId: string;
  name?: string;
  obsTime?: number;
  temp?: number;
  dewp?: number;
  wdir?: number | string;
  wspd?: number;
  wgst?: number;
  visib?: number | string;
  altim?: number;
  clouds?: { cover: string; base?: number | null }[];
  fltCat?: string;
  rawOb?: string;
  rawTaf?: string;
}

export interface StationWeather {
  station: string;
  name: string;
  bases: string;
  category: string;
  observedAt: string | null;
  wind: string;
  visibility: string;
  ceilingFeet: number | null;
  temperature: string;
  altimeterInHg: number | null;
  metar: string;
  taf: string;
}

/** Groups club bases by the station that reports their weather. */
export function stationsFor(bases: Base[]): Map<string, string[]> {
  const byStation = new Map<string, string[]>();
  for (const base of bases) {
    byStation.set(base.metarStation, [...(byStation.get(base.metarStation) ?? []), base.icao]);
  }
  return byStation;
}

function formatWind(m: AwcMetar): string {
  if (m.wspd === undefined) return "";
  if (m.wspd === 0) return "Calm";
  const dir = typeof m.wdir === "number" ? `${String(m.wdir).padStart(3, "0")}°` : (m.wdir ?? "");
  const gust = m.wgst ? ` G${m.wgst}` : "";
  return `${dir} ${m.wspd}${gust} kt`.trim();
}

function ceiling(m: AwcMetar): number | null {
  const layers = (m.clouds ?? []).filter((c) => ["BKN", "OVC", "OVX"].includes(c.cover) && typeof c.base === "number");
  return layers.length ? Math.min(...layers.map((c) => c.base as number)) : null;
}

const formatTemp = (t: number) => (t < 0 ? `−${-t}` : `${t}`);

export async function fetchWeather(byStation: Map<string, string[]>): Promise<StationWeather[]> {
  const url = new URL(API_URL);
  url.searchParams.set("ids", [...byStation.keys()].join(","));
  url.searchParams.set("format", "json");
  url.searchParams.set("taf", "true");

  const res = await fetch(url, {
    headers: { "User-Agent": "club-fleet-exporter (personal Grafana project)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`aviationweather.gov responded ${res.status} ${res.statusText}`);
  const metars = (await res.json()) as AwcMetar[];
  const byId = new Map(metars.map((m) => [m.icaoId, m]));

  return [...byStation].map(([station, bases]) => {
    const m = byId.get(station);
    return {
      station,
      name: m?.name?.split(",")[0] ?? station,
      bases: bases.join(", "),
      category: m?.fltCat ?? "N/A",
      observedAt: m?.obsTime ? new Date(m.obsTime * 1000).toISOString() : null,
      wind: m ? formatWind(m) : "",
      visibility: m?.visib !== undefined ? `${m.visib} SM` : "",
      ceilingFeet: m ? ceiling(m) : null,
      temperature: m?.temp !== undefined && m.dewp !== undefined ? `${formatTemp(m.temp)} / ${formatTemp(m.dewp)} °C` : "",
      altimeterInHg: m?.altim ? Number((m.altim * HPA_TO_INHG).toFixed(2)) : null,
      metar: m?.rawOb ?? "No METAR",
      taf: m?.rawTaf ?? "No TAF",
    };
  });
}
