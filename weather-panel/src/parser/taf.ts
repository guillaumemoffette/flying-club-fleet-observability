import { type Conditions, readConditionGroup, resolveTime, tokenize } from './groups';

export type ChangeKind = 'BASE' | 'FM' | 'BECMG' | 'TEMPO' | 'PROB';

export interface TafPeriod extends Conditions {
  kind: ChangeKind;
  /** PROB30 / PROB40. */
  probability?: number;
  /** PROB30 TEMPO: temporary fluctuations with a probability. */
  temporary?: boolean;
  from: Date;
  to: Date;
  raw: string;
}

export interface Taf {
  raw: string;
  station?: string;
  issued?: Date;
  amended: boolean;
  validFrom: Date;
  validTo: Date;
  periods: TafPeriod[];
}

const STATION = /^[A-Z][A-Z0-9]{3}$/;
const ISSUED = /^(\d{2})(\d{2})(\d{2})Z$/;
const VALIDITY = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/;
const FROM = /^FM(\d{2})(\d{2})(\d{2})$/;
const PROB = /^PROB(\d{2})$/;

/** Parses a TAF into its base forecast and change groups. Throws when the validity period is missing. */
export function parseTaf(raw: string, ref = new Date()): Taf {
  const tokens = tokenize(raw);
  let i = 0;
  let amended = false;
  let station: string | undefined;
  let issued: Date | undefined;

  if (tokens[i] === 'TAF') {
    i++;
  }
  while (tokens[i] === 'AMD' || tokens[i] === 'COR') {
    amended = true;
    i++;
  }
  if (STATION.test(tokens[i] ?? '')) {
    station = tokens[i++];
  }
  const issuedMatch = ISSUED.exec(tokens[i] ?? '');
  if (issuedMatch) {
    issued = resolveTime(Number(issuedMatch[1]), Number(issuedMatch[2]), Number(issuedMatch[3]), ref);
    i++;
  }
  const timeRef = issued ?? ref;
  const validity = VALIDITY.exec(tokens[i] ?? '');
  if (!validity) {
    throw new Error(`TAF validity period not found in "${raw.slice(0, 40)}…"`);
  }
  i++;
  const range = (m: RegExpExecArray): [Date, Date] => [
    resolveTime(Number(m[1]), Number(m[2]), 0, timeRef),
    resolveTime(Number(m[3]), Number(m[4]), 0, timeRef),
  ];
  const [validFrom, validTo] = range(validity);

  const periods: TafPeriod[] = [];
  let current: TafPeriod = { kind: 'BASE', from: validFrom, to: validTo, raw: '' };
  const words: string[] = [];
  const start = (next: TafPeriod, header: string[]) => {
    current.raw = words.join(' ');
    periods.push(current);
    current = next;
    words.length = 0;
    words.push(...header);
  };

  while (i < tokens.length) {
    const token = tokens[i];
    let m: RegExpExecArray | null;

    if ((m = FROM.exec(token))) {
      const from = resolveTime(Number(m[1]), Number(m[2]), Number(m[3]), timeRef);
      start({ kind: 'FM', from, to: validTo, raw: '' }, [token]);
      i++;
      continue;
    }
    if ((token === 'BECMG' || token === 'TEMPO') && (m = VALIDITY.exec(tokens[i + 1] ?? ''))) {
      const [from, to] = range(m);
      start({ kind: token, from, to, raw: '' }, [token, tokens[i + 1]]);
      i += 2;
      continue;
    }
    if ((m = PROB.exec(token))) {
      const temporary = tokens[i + 1] === 'TEMPO';
      const v = VALIDITY.exec(tokens[i + (temporary ? 2 : 1)] ?? '');
      if (v) {
        const [from, to] = range(v);
        const header = tokens.slice(i, i + (temporary ? 3 : 2));
        start({ kind: 'PROB', probability: Number(m[1]), temporary, from, to, raw: '' }, header);
        i += header.length;
        continue;
      }
    }

    words.push(token);
    const used = readConditionGroup(tokens, i, current);
    if (used > 1) {
      words.push(...tokens.slice(i + 1, i + used));
    }
    i += Math.max(used, 1);
  }
  current.raw = words.join(' ');
  periods.push(current);

  // BASE and FM groups last until the next FM group (or the end of validity).
  const persistent = periods.filter((p) => p.kind === 'BASE' || p.kind === 'FM');
  persistent.forEach((p, idx) => {
    p.to = persistent[idx + 1]?.from ?? validTo;
  });

  return { raw, station, issued, amended, validFrom, validTo, periods };
}
