import { type Conditions, readConditionGroup, resolveTime, tokenize } from './groups';

export interface Metar extends Conditions {
  raw: string;
  station?: string;
  time?: Date;
  auto: boolean;
  temperatureC?: number;
  dewpointC?: number;
  altimeterInHg?: number;
}

const STATION = /^[A-Z][A-Z0-9]{3}$/;
const TIME = /^(\d{2})(\d{2})(\d{2})Z$/;
const TEMPERATURE = /^(M?\d{2})\/(M?\d{2})?$/;
const ALTIMETER_INHG = /^A(\d{4})$/;
const ALTIMETER_HPA = /^Q(\d{4})$/;
const HPA_TO_INHG = 0.02953;

const celsius = (s: string) => (s.startsWith('M') ? -Number(s.slice(1)) : Number(s));

/** Parses a METAR/SPECI. Unknown groups are ignored rather than failing the whole report. */
export function parseMetar(raw: string, ref = new Date()): Metar {
  const tokens = tokenize(raw);
  const metar: Metar = { raw, auto: false };
  let i = 0;

  if (tokens[i] === 'METAR' || tokens[i] === 'SPECI') {
    i++;
  }
  if (STATION.test(tokens[i] ?? '')) {
    metar.station = tokens[i++];
  }
  const time = TIME.exec(tokens[i] ?? '');
  if (time) {
    metar.time = resolveTime(Number(time[1]), Number(time[2]), Number(time[3]), ref);
    i++;
  }

  while (i < tokens.length) {
    const token = tokens[i];
    let m: RegExpExecArray | null;
    if (token === 'AUTO') {
      metar.auto = true;
    } else if ((m = TEMPERATURE.exec(token))) {
      metar.temperatureC = celsius(m[1]);
      metar.dewpointC = m[2] ? celsius(m[2]) : undefined;
    } else if ((m = ALTIMETER_INHG.exec(token))) {
      metar.altimeterInHg = Number(m[1]) / 100;
    } else if ((m = ALTIMETER_HPA.exec(token))) {
      metar.altimeterInHg = Math.round(Number(m[1]) * HPA_TO_INHG * 100) / 100;
    } else {
      const used = readConditionGroup(tokens, i, metar);
      if (used > 1) {
        i += used - 1;
      }
    }
    i++;
  }
  return metar;
}
