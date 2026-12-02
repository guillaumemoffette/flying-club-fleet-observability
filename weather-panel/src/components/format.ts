import { dateTimeFormat } from '@grafana/data';
import type { WeatherOptions } from '../types';

export interface Formatters {
  /** "Tue 14:00Z" */
  time: (d: Date) => string;
  /** Axis ticks: "14Z" */
  tick: (d: Date) => string;
}

export function makeFormatters(mode: WeatherOptions['timeMode'], dashboardTimeZone: string): Formatters {
  if (mode === 'utc') {
    return {
      time: (d) => `${dateTimeFormat(d, { format: 'ddd HH:mm', timeZone: 'utc' })}Z`,
      tick: (d) => `${dateTimeFormat(d, { format: 'HH', timeZone: 'utc' })}Z`,
    };
  }
  return {
    time: (d) => dateTimeFormat(d, { format: 'ddd HH:mm', timeZone: dashboardTimeZone }),
    tick: (d) => dateTimeFormat(d, { format: 'HH:mm', timeZone: dashboardTimeZone }),
  };
}
