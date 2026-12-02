import { PanelPlugin } from '@grafana/data';
import { WeatherPanel } from './components/WeatherPanel';
import type { WeatherOptions } from './types';

export const plugin = new PanelPlugin<WeatherOptions>(WeatherPanel).setPanelOptions((builder) =>
  builder
    .addBooleanSwitch({
      path: 'showDecoded',
      name: 'Plain-language TAF',
      description: 'List every forecast group decoded into a sentence.',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showRaw',
      name: 'Raw reports',
      description: 'Show the original METAR and TAF text.',
      defaultValue: false,
    })
    .addRadio({
      path: 'timeMode',
      name: 'Times',
      defaultValue: 'utc',
      settings: {
        options: [
          { value: 'utc', label: 'UTC (Z)' },
          { value: 'dashboard', label: 'Dashboard time zone' },
        ],
      },
    })
    .addNumberInput({
      path: 'minCardWidth',
      name: 'Minimum card width',
      description: 'Cards wrap into columns at least this wide (px).',
      defaultValue: 420,
      settings: { min: 280, integer: true },
    })
);
