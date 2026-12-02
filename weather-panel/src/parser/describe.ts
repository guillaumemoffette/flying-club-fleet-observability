import { type Cloud, type Conditions, type Visibility, type Wind, WEATHER } from './groups';
import { ceilingFt } from './analysis';
import type { TafPeriod } from './taf';

// Plain-language decoding of METAR/TAF groups.

const INTENSITY: Record<string, string> = { '-': 'light', '+': 'heavy' };
const DESCRIPTOR: Record<string, string> = {
  MI: 'shallow',
  PR: 'partial',
  BC: 'patches of',
  DR: 'low drifting',
  BL: 'blowing',
  SH: 'showers',
  TS: 'thunderstorm',
  FZ: 'freezing',
};
const PHENOMENON: Record<string, string> = {
  DZ: 'drizzle',
  RA: 'rain',
  SN: 'snow',
  SG: 'snow grains',
  IC: 'ice crystals',
  PL: 'ice pellets',
  GR: 'hail',
  GS: 'small hail',
  UP: 'unknown precipitation',
  BR: 'mist',
  FG: 'fog',
  FU: 'smoke',
  VA: 'volcanic ash',
  DU: 'dust',
  SA: 'sand',
  HZ: 'haze',
  PY: 'spray',
  PO: 'dust whirls',
  SQ: 'squalls',
  FC: 'funnel cloud',
  SS: 'sandstorm',
  DS: 'duststorm',
};
const COVER: Record<Cloud['cover'], string> = {
  FEW: 'few clouds',
  SCT: 'scattered clouds',
  BKN: 'broken clouds',
  OVC: 'overcast',
  VV: 'sky obscured, vertical visibility',
};

const feet = (ft: number) => `${ft.toLocaleString('en-US')} ft`;

export function describeWind(w: Wind): string {
  if (w.speedKt === 0) {
    return 'calm wind';
  }
  const dir = w.direction === 'VRB' ? 'variable' : `${String(w.direction).padStart(3, '0')}°`;
  let text = `wind ${dir} at ${w.speedKt} kt`;
  if (w.gustKt) {
    text += ` gusting ${w.gustKt} kt`;
  }
  if (w.variableFrom !== undefined && w.variableTo !== undefined) {
    text += ` (varying ${w.variableFrom}°–${w.variableTo}°)`;
  }
  return text;
}

const FRACTIONS: Array<[number, string]> = [
  [1 / 8, '1/8'],
  [1 / 4, '1/4'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [3 / 4, '3/4'],
];

export function formatSm(sm: number): string {
  const whole = Math.floor(sm);
  const rest = sm - whole;
  const fraction = FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.01)?.[1];
  if (fraction) {
    return whole ? `${whole} ${fraction}` : fraction;
  }
  return sm >= 10 ? String(Math.round(sm)) : String(Math.round(sm * 10) / 10);
}

export function describeVisibility(v: Visibility): string {
  const qualifier = v.greaterThan ? 'more than ' : v.lessThan ? 'less than ' : '';
  return `visibility ${qualifier}${formatSm(v.sm)} SM`;
}

export function describeWeather(code: string): string {
  const m = WEATHER.exec(code);
  if (!m) {
    return code;
  }
  const [, intensity, descriptor, phenomena] = m;
  const things = (phenomena.match(/../g) ?? []).map((p) => PHENOMENON[p] ?? p);
  const parts: string[] = [];
  if (intensity && INTENSITY[intensity]) {
    parts.push(INTENSITY[intensity]);
  }
  if (descriptor === 'SH') {
    parts.push(things.length ? `${things.join(' and ')} showers` : 'showers');
  } else if (descriptor === 'TS') {
    parts.push(things.length ? `thunderstorm with ${things.join(' and ')}` : 'thunderstorm');
  } else {
    if (descriptor) {
      parts.push(DESCRIPTOR[descriptor]);
    }
    if (things.length) {
      parts.push(things.join(' and '));
    }
  }
  if (intensity === 'VC') {
    parts.push('in the vicinity');
  }
  return parts.join(' ');
}

export function describeClouds(clouds: Cloud[]): string {
  if (!clouds.length) {
    return 'sky clear';
  }
  const ceiling = ceilingFt({ clouds });
  return clouds
    .map((c) => {
      const base = c.baseFt === null ? 'unknown base' : feet(c.baseFt);
      const type = c.type === 'CB' ? ' (cumulonimbus)' : c.type === 'TCU' ? ' (towering cumulus)' : '';
      const isCeiling = c.baseFt !== null && c.baseFt === ceiling && c.cover !== 'FEW' && c.cover !== 'SCT';
      return `${COVER[c.cover]}${c.cover === 'VV' ? ' ' : ' at '}${base}${type}${isCeiling ? ' (ceiling)' : ''}`;
    })
    .join(', ');
}

/** "Wind 290° at 6 kt, visibility more than 6 SM, light snow, broken clouds at 1,200 ft (ceiling)". */
export function describeConditions(c: Conditions): string {
  const parts: string[] = [];
  if (c.wind) {
    parts.push(describeWind(c.wind));
  }
  if (c.visibility) {
    parts.push(describeVisibility(c.visibility));
  }
  if (c.weather) {
    parts.push(c.weather.length ? c.weather.map(describeWeather).join(', ') : 'no significant weather');
  }
  if (c.clouds) {
    parts.push(describeClouds(c.clouds));
  }
  if (c.windShear) {
    parts.push('low-level wind shear');
  }
  const text = parts.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : 'No change stated';
}

export type TimeFormatter = (t: Date) => string;

/** Heading of a TAF group, e.g. "From Tue 14:00Z", "Temporarily 10:00Z–14:00Z", "30% chance 18:00Z–22:00Z". */
export function describePeriodTiming(p: TafPeriod, fmt: TimeFormatter): string {
  const range = `${fmt(p.from)} – ${fmt(p.to)}`;
  switch (p.kind) {
    case 'BASE':
      return range;
    case 'FM':
      return `From ${fmt(p.from)}`;
    case 'BECMG':
      return `Becoming ${range}`;
    case 'TEMPO':
      return `Temporarily ${range}`;
    case 'PROB':
      return `${p.probability}% chance${p.temporary ? ' (temporarily)' : ''} ${range}`;
  }
}
