import { css } from '@emotion/css';
import type { GrafanaTheme2, PanelProps } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';
import { useMemo } from 'react';
import { readStations } from '../data';
import type { WeatherOptions } from '../types';
import { makeFormatters } from './format';
import { StationCard } from './StationCard';

export function WeatherPanel({ data, options, width, height, timeZone }: PanelProps<WeatherOptions>) {
  const styles = useStyles2(getStyles);
  const stations = useMemo(() => readStations(data.series), [data.series]);
  const fmt = useMemo(() => makeFormatters(options.timeMode, timeZone), [options.timeMode, timeZone]);
  const now = Date.now();

  if (!stations.length) {
    return (
      <div className={styles.empty} style={{ width, height }}>
        No METAR/TAF data. The query should return string fields named <code>METAR</code> and/or <code>TAF</code>{' '}
        (optional <code>Station</code>, <code>Name</code>, <code>Bases</code>).
      </div>
    );
  }

  const minWidth = Math.min(options.minCardWidth, width);
  return (
    <div className={styles.scroll} style={{ width, height }}>
      <div className={styles.grid} style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}px, 1fr))` }}>
        {stations.map((s, i) => (
          <StationCard key={`${s.station}-${i}`} report={s} options={options} fmt={fmt} now={now} />
        ))}
      </div>
    </div>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  scroll: css({
    overflowY: 'auto',
    overflowX: 'hidden',
  }),
  grid: css({
    display: 'grid',
    gap: theme.spacing(1),
    alignItems: 'start',
  }),
  empty: css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: theme.spacing(2),
    color: theme.colors.text.secondary,
  }),
});
