import { readFile } from "node:fs/promises";

export interface Base {
  icao: string;
  name: string;
  /** Approximate aerodrome coordinates (used for the map and the simulator). */
  lat: number;
  lon: number;
  /** Station publishing METAR/TAF; defaults to the base itself (small aerodromes have none). */
  metarStation: string;
}

export interface Aircraft {
  registration: string;
  model: string;
  base: Base;
  operation: "VFR" | "VFR/IFR";
  engines: "single" | "multi";
}

export interface Fleet {
  name: string;
  bases: Base[];
  aircraft: Aircraft[];
}

/** Shape of the fleet config file (see config/fleet.example.json). */
interface FleetFile {
  name?: unknown;
  bases?: unknown;
  aircraft?: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function fail(file: string, detail: string): never {
  throw new Error(`Invalid fleet config ${file}: ${detail}`);
}

/** Parses and validates the fleet config, resolving each aircraft's base. */
export function parseFleet(raw: unknown, file = "fleet config"): Fleet {
  const data = (isObject(raw) ? raw : fail(file, "expected an object")) as FleetFile;
  if (!Array.isArray(data.bases) || !Array.isArray(data.aircraft)) fail(file, "`bases` and `aircraft` must be arrays");

  const bases = new Map<string, Base>();
  for (const b of data.bases) {
    if (!isObject(b) || typeof b.icao !== "string" || typeof b.name !== "string" || typeof b.lat !== "number" || typeof b.lon !== "number") {
      fail(file, `base ${JSON.stringify(b)} needs icao, name, lat, lon`);
    }
    const metarStation = typeof b.metarStation === "string" ? b.metarStation : b.icao;
    bases.set(b.icao, { icao: b.icao, name: b.name, lat: b.lat, lon: b.lon, metarStation });
  }

  const aircraft = data.aircraft.map((a): Aircraft => {
    if (!isObject(a) || typeof a.registration !== "string" || typeof a.model !== "string" || typeof a.base !== "string") {
      fail(file, `aircraft ${JSON.stringify(a)} needs registration, model, base`);
    }
    const base = bases.get(a.base) ?? fail(file, `aircraft ${a.registration} references unknown base ${a.base}`);
    return {
      registration: a.registration,
      model: a.model,
      base,
      operation: a.operation === "VFR/IFR" ? "VFR/IFR" : "VFR",
      engines: a.engines === "multi" ? "multi" : "single",
    };
  });

  return { name: typeof data.name === "string" ? data.name : "Flying club", bases: [...bases.values()], aircraft };
}

export async function loadFleet(file: string): Promise<Fleet> {
  return parseFleet(JSON.parse(await readFile(file, "utf8")), file);
}

export const normalizeRegistration = (reg: string): string => reg.replace(/-/g, "").toUpperCase();
