/** Subset of the readsb / adsb.lol v2 aircraft object we care about. */
export interface AdsbAircraft {
  hex: string;
  r?: string;
  t?: string;
  flight?: string;
  alt_baro?: number | "ground";
  alt_geom?: number;
  gs?: number;
  baro_rate?: number;
  geom_rate?: number;
  track?: number;
  lat?: number;
  lon?: number;
  squawk?: string;
  emergency?: string;
  seen?: number;
  seen_pos?: number;
}

interface AdsbResponse {
  ac?: AdsbAircraft[];
  now?: number;
}

const API_BASE = "https://api.adsb.lol/v2";
const MAX_RADIUS_NM = 250;

export class AdsbApiError extends Error {
  constructor(message: string, readonly status?: number, readonly retryAfterSec?: number) {
    super(message);
  }
}

export async function fetchAircraftAround(lat: number, lon: number, radiusNm: number): Promise<AdsbAircraft[]> {
  const radius = Math.min(Math.max(1, Math.round(radiusNm)), MAX_RADIUS_NM);
  const url = `${API_BASE}/point/${lat}/${lon}/${radius}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "club-fleet-exporter (personal Grafana project)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const retryAfter = Number(res.headers.get("retry-after"));
    throw new AdsbApiError(
      `adsb.lol responded ${res.status} ${res.statusText}`,
      res.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  const body = (await res.json()) as AdsbResponse;
  return body.ac ?? [];
}
