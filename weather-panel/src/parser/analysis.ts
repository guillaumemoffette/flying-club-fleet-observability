import type { Conditions } from './groups';
import type { Taf, TafPeriod } from './taf';

export type FlightCategory = 'VFR' | 'MVFR' | 'IFR' | 'LIFR';

/** Lowest broken/overcast layer or vertical visibility, null when there is no ceiling. */
export function ceilingFt(c: Conditions): number | null {
  const layers = (c.clouds ?? []).filter((l) => (l.cover === 'BKN' || l.cover === 'OVC' || l.cover === 'VV') && l.baseFt !== null);
  return layers.length ? Math.min(...layers.map((l) => l.baseFt as number)) : null;
}

/** FAA/NWS flight categories, from ceiling and visibility. Unknown values count as unrestricted. */
export function flightCategory(c: Conditions): FlightCategory | undefined {
  if (!c.visibility && !c.clouds) {
    return undefined;
  }
  const ceiling = ceilingFt(c) ?? Infinity;
  const vis = c.visibility ? c.visibility.sm : Infinity;
  if (ceiling < 500 || vis < 1) {
    return 'LIFR';
  }
  if (ceiling < 1000 || vis < 3) {
    return 'IFR';
  }
  if (ceiling <= 3000 || vis <= 5) {
    return 'MVFR';
  }
  return 'VFR';
}

/** Overlays the groups stated in `change` on `base` (BECMG / TEMPO semantics). */
export function applyChange(base: Conditions, change: Conditions): Conditions {
  return {
    wind: change.wind ?? base.wind,
    visibility: change.visibility ?? base.visibility,
    weather: change.weather ?? base.weather,
    clouds: change.clouds ?? base.clouds,
    windShear: change.windShear ?? base.windShear,
  };
}

/**
 * Prevailing forecast at time `t`: the latest BASE/FM group, then any BECMG started since.
 * BECMG changes are applied from the start of their window (the change may happen any time in it).
 */
export function prevailingAt(taf: Taf, t: number): Conditions {
  let state: Conditions = {};
  for (const p of taf.periods) {
    if (p.from.getTime() > t) {
      continue;
    }
    if (p.kind === 'BASE' || p.kind === 'FM') {
      state = applyChange({}, p);
    } else if (p.kind === 'BECMG') {
      state = applyChange(state, p);
    }
  }
  return state;
}

/** Full conditions once a group applies: FM/BASE as stated, BECMG/TEMPO/PROB overlaid on what prevails. */
export function resultingConditions(taf: Taf, p: TafPeriod): Conditions {
  if (p.kind === 'BASE' || p.kind === 'FM') {
    return applyChange({}, p);
  }
  if (p.kind === 'BECMG') {
    return prevailingAt(taf, p.from.getTime());
  }
  return applyChange(prevailingAt(taf, p.from.getTime()), p);
}

export interface Segment {
  from: number;
  to: number;
  conditions: Conditions;
  category?: FlightCategory;
  period?: TafPeriod;
}

export interface TafTimeline {
  from: number;
  to: number;
  /** Prevailing conditions, split at every FM/BECMG boundary. */
  prevailing: Segment[];
  /** TEMPO and PROB groups, applied on top of the prevailing conditions. */
  temporary: Segment[];
}

export function buildTimeline(taf: Taf): TafTimeline {
  const from = taf.validFrom.getTime();
  const to = taf.validTo.getTime();
  const cuts = new Set<number>([from, to]);
  for (const p of taf.periods) {
    const t = p.from.getTime();
    if ((p.kind === 'FM' || p.kind === 'BECMG') && t > from && t < to) {
      cuts.add(t);
    }
  }
  const times = [...cuts].sort((a, b) => a - b);

  const prevailing: Segment[] = [];
  for (let k = 0; k < times.length - 1; k++) {
    const conditions = prevailingAt(taf, times[k]);
    prevailing.push({ from: times[k], to: times[k + 1], conditions, category: flightCategory(conditions) });
  }

  const temporary = taf.periods
    .filter((p) => p.kind === 'TEMPO' || p.kind === 'PROB')
    .map((p): Segment => {
      const conditions = resultingConditions(taf, p);
      return {
        from: Math.max(from, p.from.getTime()),
        to: Math.min(to, p.to.getTime()),
        conditions,
        category: flightCategory(conditions),
        period: p,
      };
    });

  return { from, to, prevailing, temporary };
}
