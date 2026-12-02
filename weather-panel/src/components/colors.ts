import type { GrafanaTheme2 } from '@grafana/data';
import type { FlightCategory } from '../parser/analysis';

const COLOR_NAMES: Record<FlightCategory, string> = {
  VFR: 'green',
  MVFR: 'blue',
  IFR: 'red',
  LIFR: 'purple',
};

export function categoryColor(theme: GrafanaTheme2, category?: FlightCategory): string {
  return category ? theme.visualization.getColorByName(COLOR_NAMES[category]) : theme.colors.border.medium;
}
