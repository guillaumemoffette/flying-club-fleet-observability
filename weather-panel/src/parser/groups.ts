// Shared METAR/TAF groups: wind, visibility, weather, clouds.

export type Cover = 'FEW' | 'SCT' | 'BKN' | 'OVC' | 'VV';

export interface Cloud {
  cover: Cover;
  /** Base in feet AGL, null when reported as "///". */
  baseFt: number | null;
  type?: 'CB' | 'TCU';
}

export interface Wind {
  /** Degrees true, or VRB. */
  direction: number | 'VRB';
  speedKt: number;
  gustKt?: number;
  variableFrom?: number;
  variableTo?: number;
}

export interface Visibility {
  sm: number;
  /** "P6SM", "9999": more than the given value. */
  greaterThan: boolean;
  /** "M1/4SM": less than the given value. */
  lessThan: boolean;
}

/**
 * Conditions stated in a report or forecast group.
 * `undefined` means "not stated" (important for BECMG/TEMPO, which only list what changes);
 * an empty array means explicitly none (SKC/CLR/NSC, NSW).
 */
export interface Conditions {
  wind?: Wind;
  visibility?: Visibility;
  weather?: string[];
  clouds?: Cloud[];
  windShear?: string;
}

const M_PER_SM = 1609.344;
const WIND = /^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/;
const WIND_VARIATION = /^(\d{3})V(\d{3})$/;
const VIS_SM = /^([PM])?(\d{1,2})SM$/;
const VIS_FRACTION = /^([PM])?(\d)\/(\d{1,2})SM$/;
const VIS_METRIC = /^(\d{4})$/;
const WHOLE = /^\d$/;
const CLOUD = /^(FEW|SCT|BKN|OVC|VV)(\d{3}|\/{3})(CB|TCU|\/{3})?$/;
const CLEAR = new Set(['SKC', 'CLR', 'NSC', 'NCD']);
const WIND_SHEAR = /^WS\d{3}\/\d{5}KT$/;
export const WEATHER =
  /^(-|\+|VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)*)$/;

function toKt(value: number, unit: string): number {
  if (unit === 'MPS') {
    return Math.round(value * 1.943844);
  }
  if (unit === 'KMH') {
    return Math.round(value / 1.852);
  }
  return value;
}

/**
 * Tries to read one condition group at `tokens[i]` into `c`.
 * Returns the number of tokens consumed (0 when the token is not a condition group).
 */
export function readConditionGroup(tokens: string[], i: number, c: Conditions): number {
  const token = tokens[i];
  let m: RegExpExecArray | null;

  if ((m = WIND.exec(token))) {
    c.wind = {
      direction: m[1] === 'VRB' ? 'VRB' : Number(m[1]),
      speedKt: toKt(Number(m[2]), m[4]),
      gustKt: m[3] ? toKt(Number(m[3]), m[4]) : undefined,
    };
    return 1;
  }
  if ((m = WIND_VARIATION.exec(token)) && c.wind) {
    c.wind.variableFrom = Number(m[1]);
    c.wind.variableTo = Number(m[2]);
    return 1;
  }
  if (token === 'CAVOK') {
    c.visibility = { sm: 10_000 / M_PER_SM, greaterThan: true, lessThan: false };
    c.clouds = [];
    c.weather = [];
    return 1;
  }
  // "1 1/2SM" spans two tokens.
  if (WHOLE.test(token) && i + 1 < tokens.length && (m = VIS_FRACTION.exec(tokens[i + 1])) && !m[1]) {
    c.visibility = { sm: Number(token) + Number(m[2]) / Number(m[3]), greaterThan: false, lessThan: false };
    return 2;
  }
  if ((m = VIS_FRACTION.exec(token))) {
    c.visibility = { sm: Number(m[2]) / Number(m[3]), greaterThan: m[1] === 'P', lessThan: m[1] === 'M' };
    return 1;
  }
  if ((m = VIS_SM.exec(token))) {
    c.visibility = { sm: Number(m[2]), greaterThan: m[1] === 'P', lessThan: m[1] === 'M' };
    return 1;
  }
  if ((m = VIS_METRIC.exec(token))) {
    const metres = Number(m[1]);
    c.visibility = { sm: metres / M_PER_SM, greaterThan: metres === 9999, lessThan: false };
    return 1;
  }
  if (CLEAR.has(token)) {
    c.clouds = [];
    return 1;
  }
  if ((m = CLOUD.exec(token))) {
    c.clouds = [
      ...(c.clouds ?? []),
      {
        cover: m[1] as Cover,
        baseFt: m[2] === '///' ? null : Number(m[2]) * 100,
        type: m[3] === 'CB' || m[3] === 'TCU' ? m[3] : undefined,
      },
    ];
    return 1;
  }
  if (token === 'NSW') {
    c.weather = [];
    return 1;
  }
  if (WIND_SHEAR.test(token)) {
    c.windShear = token;
    return 1;
  }
  if ((m = WEATHER.exec(token)) && (m[2] || m[3])) {
    c.weather = [...(c.weather ?? []), token];
    return 1;
  }
  return 0;
}

/**
 * Resolves a "day of month + time" group to a full UTC date: the candidate in the
 * previous, current or next month closest to `ref`. Handles hour 24 (= next day 00Z).
 */
export function resolveTime(day: number, hour: number, minute: number, ref: Date): Date {
  const y = ref.getUTCFullYear();
  const mo = ref.getUTCMonth();
  let best = 0;
  let bestDelta = Infinity;
  for (const offset of [-1, 0, 1]) {
    const t = Date.UTC(y, mo + offset, day, hour, minute);
    const delta = Math.abs(t - ref.getTime());
    if (delta < bestDelta) {
      best = t;
      bestDelta = delta;
    }
  }
  return new Date(best);
}

/** Tokenizes a report, dropping remarks and the end marker. */
export function tokenize(raw: string): string[] {
  const body = raw.split(/\sRMK\s/)[0].replace(/=\s*$/, '');
  return body.trim().split(/\s+/).filter(Boolean);
}
