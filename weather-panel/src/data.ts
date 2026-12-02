import type { DataFrame, Field } from '@grafana/data';
import { parseMetar, type Metar } from './parser/metar';
import { parseTaf, type Taf } from './parser/taf';

export interface StationReport {
  station: string;
  name?: string;
  bases?: string;
  rawMetar?: string;
  rawTaf?: string;
  metar?: Metar;
  taf?: Taf;
  tafError?: string;
}

function findField(frame: DataFrame, ...names: string[]): Field | undefined {
  const wanted = names.map((n) => n.toLowerCase());
  return frame.fields.find((f) => wanted.includes((f.config?.displayName ?? f.name).toLowerCase()) || wanted.includes(f.name.toLowerCase()));
}

function text(field: Field | undefined, row: number): string | undefined {
  const value = field?.values[row];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * Reads one station per row from frames having METAR and/or TAF string fields
 * (optional Station, Name and Bases fields). Rows without a report are skipped.
 */
export function readStations(series: DataFrame[], now = new Date()): StationReport[] {
  const stations: StationReport[] = [];
  for (const frame of series) {
    const metarField = findField(frame, 'metar', 'rawOb');
    const tafField = findField(frame, 'taf', 'rawTaf');
    if (!metarField && !tafField) {
      continue;
    }
    const stationField = findField(frame, 'station', 'icaoId', 'icao');
    const nameField = findField(frame, 'name');
    const basesField = findField(frame, 'bases');

    for (let row = 0; row < frame.length; row++) {
      const rawMetar = text(metarField, row);
      const rawTaf = text(tafField, row);
      if (!rawMetar && !rawTaf) {
        continue;
      }
      const report: StationReport = {
        station: text(stationField, row) ?? '',
        name: text(nameField, row),
        bases: text(basesField, row),
        rawMetar,
        rawTaf,
      };
      if (rawMetar) {
        report.metar = parseMetar(rawMetar, now);
      }
      if (rawTaf) {
        try {
          report.taf = parseTaf(rawTaf, now);
        } catch (e) {
          report.tafError = e instanceof Error ? e.message : String(e);
        }
      }
      report.station ||= report.metar?.station ?? report.taf?.station ?? '?';
      stations.push(report);
    }
  }
  return stations;
}
