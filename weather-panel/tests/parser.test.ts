import { describe, expect, it } from 'vitest';
import { parseMetar } from '../src/parser/metar';
import { parseTaf } from '../src/parser/taf';
import { buildTimeline, ceilingFt, flightCategory, prevailingAt } from '../src/parser/analysis';
import { describeConditions, describePeriodTiming, describeWeather, formatSm } from '../src/parser/describe';

const REF = new Date('2026-12-02T03:00:00Z');

describe('parseMetar', () => {
  it('decodes a typical Canadian METAR', () => {
    const m = parseMetar('METAR CYHU 020200Z AUTO 30004KT 9SM CLR M02/M07 A3028 RMK SLP257', REF);
    expect(m.station).toBe('CYHU');
    expect(m.time?.toISOString()).toBe('2026-12-02T02:00:00.000Z');
    expect(m.auto).toBe(true);
    expect(m.wind).toEqual({ direction: 300, speedKt: 4, gustKt: undefined });
    expect(m.visibility).toEqual({ sm: 9, greaterThan: false, lessThan: false });
    expect(m.clouds).toEqual([]);
    expect(m.temperatureC).toBe(-2);
    expect(m.dewpointC).toBe(-7);
    expect(m.altimeterInHg).toBe(30.28);
  });

  it('handles gusts, variable direction, fractional visibility, weather and layers', () => {
    const m = parseMetar('SPECI CYQB 021530Z 25015G25KT 220V290 1 1/2SM -SN BR BKN008 OVC015 M01/M02 A2992', REF);
    expect(m.wind).toMatchObject({ direction: 250, speedKt: 15, gustKt: 25, variableFrom: 220, variableTo: 290 });
    expect(m.visibility?.sm).toBe(1.5);
    expect(m.weather).toEqual(['-SN', 'BR']);
    expect(ceilingFt(m)).toBe(800);
    expect(flightCategory(m)).toBe('IFR');
  });

  it('converts metric visibility and QNH', () => {
    const m = parseMetar('METAR LFPG 021000Z 18010KT 9999 FEW030 08/04 Q1013', REF);
    expect(m.visibility?.greaterThan).toBe(true);
    expect(m.altimeterInHg).toBe(29.91);
    expect(flightCategory(m)).toBe('VFR');
  });

  it('resolves report days across a month boundary', () => {
    const m = parseMetar('METAR CYUL 302300Z 00000KT 15SM SKC', new Date('2026-12-01T01:00:00Z'));
    expect(m.time?.toISOString()).toBe('2026-11-30T23:00:00.000Z');
  });
});

const TAF_CYHU =
  'TAF CYHU 012343Z 0200/0224 29006KT P6SM SKC FM020600 VRB03KT P6SM SCT200 FM020800 VRB03KT P6SM FEW003 SCT140 BKN220 ' +
  'BECMG 0208/0210 FEW003 BKN120 FM021400 VRB03KT P6SM FEW025 BKN100 BECMG 0214/0216 17010KT ' +
  'TEMPO 0218/0222 2SM -SN BKN008 PROB30 0222/0224 1/2SM FG VV002 RMK FCST BASED ON AUTO OBS. NXT FCST BY 020600Z';

describe('parseTaf', () => {
  const taf = parseTaf(TAF_CYHU, REF);

  it('reads the header and validity', () => {
    expect(taf.station).toBe('CYHU');
    expect(taf.issued?.toISOString()).toBe('2026-12-01T23:43:00.000Z');
    expect(taf.validFrom.toISOString()).toBe('2026-12-02T00:00:00.000Z');
    expect(taf.validTo.toISOString()).toBe('2026-12-03T00:00:00.000Z');
  });

  it('splits change groups and ends FM groups at the next FM', () => {
    expect(taf.periods.map((p) => p.kind)).toEqual(['BASE', 'FM', 'FM', 'BECMG', 'FM', 'BECMG', 'TEMPO', 'PROB']);
    const [base, fm1] = taf.periods;
    expect(base.to.toISOString()).toBe('2026-12-02T06:00:00.000Z');
    expect(fm1.wind?.direction).toBe('VRB');
    expect(fm1.raw).toBe('FM020600 VRB03KT P6SM SCT200');
    const prob = taf.periods[7];
    expect(prob).toMatchObject({ probability: 30, temporary: false });
    expect(prob.visibility?.sm).toBe(0.5);
  });

  it('keeps unchanged elements when applying BECMG', () => {
    const at = prevailingAt(taf, Date.parse('2026-12-02T15:00:00Z'));
    expect(at.wind).toMatchObject({ direction: 170, speedKt: 10 });
    expect(at.clouds?.map((c) => c.cover)).toEqual(['FEW', 'BKN']);
  });

  it('builds prevailing and temporary timeline segments', () => {
    const timeline = buildTimeline(taf);
    // 00Z, FM 06Z, FM+BECMG 08Z, FM+BECMG 14Z → 4 segments.
    expect(timeline.prevailing).toHaveLength(4);
    expect(timeline.prevailing[0].category).toBe('VFR');
    expect(timeline.temporary.map((s) => s.category)).toEqual(['IFR', 'LIFR']);
  });

  it('throws without a validity period', () => {
    expect(() => parseTaf('TAF CYHU 012343Z NIL', REF)).toThrow(/validity/);
  });
});

describe('describe', () => {
  it('decodes weather codes', () => {
    expect(describeWeather('-SN')).toBe('light snow');
    expect(describeWeather('+TSRA')).toBe('heavy thunderstorm with rain');
    expect(describeWeather('VCSH')).toBe('showers in the vicinity');
    expect(describeWeather('FZDZ')).toBe('freezing drizzle');
    expect(describeWeather('-SHRASN')).toBe('light rain and snow showers');
  });

  it('formats visibility fractions', () => {
    expect(formatSm(0.25)).toBe('1/4');
    expect(formatSm(1.5)).toBe('1 1/2');
    expect(formatSm(15)).toBe('15');
  });

  it('writes a readable sentence for a forecast group', () => {
    const taf = parseTaf(TAF_CYHU, REF);
    const tempo = taf.periods[6];
    expect(describeConditions(tempo)).toBe('Visibility 2 SM, light snow, broken clouds at 800 ft (ceiling)');
    const fmt = (d: Date) => `${d.getUTCHours()}Z`;
    expect(describePeriodTiming(tempo, fmt)).toBe('Temporarily 18Z – 22Z');
    expect(describePeriodTiming(taf.periods[1], fmt)).toBe('From 6Z');
  });
});
