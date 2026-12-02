import { css, cx } from '@emotion/css';
import { dateTimeFormatTimeAgo, type GrafanaTheme2 } from '@grafana/data';
import { Tooltip, useStyles2, useTheme2 } from '@grafana/ui';
import { useMemo } from 'react';
import type { StationReport } from '../data';
import { buildTimeline, ceilingFt, flightCategory, resultingConditions, type FlightCategory } from '../parser/analysis';
import { describeConditions, describePeriodTiming, describeWeather, formatSm } from '../parser/describe';
import type { WeatherOptions } from '../types';
import { categoryColor } from './colors';
import type { Formatters } from './format';
import { TafTimeline } from './TafTimeline';
import { WindArrow } from './WindArrow';

interface Props {
  report: StationReport;
  options: WeatherOptions;
  fmt: Formatters;
  now: number;
}

const STALE_MS = 90 * 60_000;
const FOG_SPREAD_C = 3;

const degrees = (c: number) => `${c < 0 ? '−' : ''}${Math.abs(c)}°`;

function Badge({ category }: { category?: FlightCategory }) {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  if (!category) {
    return null;
  }
  const background = categoryColor(theme, category);
  return (
    <span className={styles.badge} style={{ background, color: theme.colors.getContrastText(background) }}>
      {category}
    </span>
  );
}

/** Splits a raw TAF before each change group, the way briefing offices print it. */
const formatRawTaf = (raw: string) => raw.replace(/\s+(?=(FM\d{6}|BECMG|TEMPO|PROB\d{2})\b)/g, '\n  ');

export function StationCard({ report, options, fmt, now }: Props) {
  const styles = useStyles2(getStyles);
  const { metar, taf } = report;
  const timeline = useMemo(() => (taf ? buildTimeline(taf) : undefined), [taf]);
  const category = metar ? flightCategory(metar) : undefined;
  const ceiling = metar ? ceilingFt(metar) : null;
  const observed = metar?.time;
  const stale = observed ? now - observed.getTime() > STALE_MS : false;
  const spread =
    metar?.temperatureC !== undefined && metar.dewpointC !== undefined ? metar.temperatureC - metar.dewpointC : undefined;

  return (
    <section className={styles.card} aria-label={`Weather briefing ${report.station}`}>
      <header className={styles.header}>
        <div className={styles.title}>
          <span className={styles.station}>{report.station}</span>
          {report.name && <span className={styles.name}>{report.name}</span>}
        </div>
        <Badge category={category} />
      </header>
      <div className={styles.meta}>
        {report.bases && report.bases !== report.station && <span>Serves {report.bases}</span>}
        {observed && (
          <span className={cx(stale && styles.stale)} title={fmt.time(observed)}>
            Observed {dateTimeFormatTimeAgo(observed)}
            {metar?.auto ? ' · AUTO' : ''}
          </span>
        )}
      </div>

      {metar ? (
        <div className={styles.conditions}>
          {metar.wind && (
            <div className={styles.item}>
              <span className={styles.itemLabel}>Wind</span>
              <span className={styles.wind}>
                <WindArrow wind={metar.wind} />
                {metar.wind.speedKt === 0
                  ? 'Calm'
                  : `${metar.wind.direction === 'VRB' ? 'VRB' : `${String(metar.wind.direction).padStart(3, '0')}°`} ${metar.wind.speedKt} kt`}
                {metar.wind.gustKt ? <strong className={styles.gust}>G{metar.wind.gustKt}</strong> : null}
              </span>
            </div>
          )}
          {metar.visibility && (
            <div className={styles.item}>
              <span className={styles.itemLabel}>Visibility</span>
              <span>
                {metar.visibility.greaterThan ? '> ' : metar.visibility.lessThan ? '< ' : ''}
                {formatSm(metar.visibility.sm)} SM
              </span>
            </div>
          )}
          <div className={styles.item}>
            <span className={styles.itemLabel}>Ceiling</span>
            <span>{ceiling === null ? 'None' : `${ceiling.toLocaleString('en-US')} ft`}</span>
          </div>
          {metar.temperatureC !== undefined && (
            <div className={styles.item}>
              <span className={styles.itemLabel}>Temp / dew</span>
              <span>
                {degrees(metar.temperatureC)}
                {metar.dewpointC !== undefined ? ` / ${degrees(metar.dewpointC)}` : ''} C
              </span>
            </div>
          )}
          {metar.altimeterInHg !== undefined && (
            <div className={styles.item}>
              <span className={styles.itemLabel}>Altimeter</span>
              <span>{metar.altimeterInHg.toFixed(2)} inHg</span>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.muted}>No METAR</div>
      )}

      {(metar?.weather?.length || (spread !== undefined && spread <= FOG_SPREAD_C)) && (
        <div className={styles.alerts}>
          {metar?.weather?.map((w) => (
            <span key={w} className={styles.chip}>
              {describeWeather(w)}
            </span>
          ))}
          {spread !== undefined && spread <= FOG_SPREAD_C && (
            <Tooltip content="Temperature/dew point spread of 3 °C or less: mist or fog can form quickly, especially as the air cools.">
              <span className={cx(styles.chip, styles.warning)}>Spread {spread}° · fog risk</span>
            </Tooltip>
          )}
        </div>
      )}

      {taf && timeline ? (
        <>
          <div className={styles.sectionTitle}>
            TAF {fmt.time(taf.validFrom)} – {fmt.time(taf.validTo)}
            {taf.amended ? ' · amended' : ''}
            {taf.validTo.getTime() <= now && <span className={styles.stale}> · expired</span>}
          </div>
          <TafTimeline timeline={timeline} now={now} fmt={fmt} />
          {options.showDecoded && (
            <ol className={styles.periods}>
              {taf.periods.map((p, i) => {
                const temporary = p.kind === 'TEMPO' || p.kind === 'PROB';
                const past = p.to.getTime() <= now;
                return (
                  <li key={i} className={cx(styles.period, temporary && styles.temporary, past && styles.past)}>
                    <Badge category={flightCategory(resultingConditions(taf, p))} />
                    <div>
                      <strong>{describePeriodTiming(p, fmt.time)}</strong> — {describeConditions(p)}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      ) : (
        <div className={styles.muted}>{report.tafError ? `TAF not decoded: ${report.tafError}` : 'No TAF issued for this station'}</div>
      )}

      {options.showRaw && (
        <pre className={styles.raw}>
          {report.rawMetar}
          {report.rawMetar && report.rawTaf ? '\n\n' : ''}
          {report.rawTaf && formatRawTaf(report.rawTaf)}
        </pre>
      )}
    </section>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  card: css({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5),
    border: `1px solid ${theme.colors.border.weak}`,
    borderRadius: theme.shape.radius.default,
    background: theme.colors.background.primary,
    minWidth: 0,
  }),
  header: css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(1),
  }),
  title: css({
    display: 'flex',
    alignItems: 'baseline',
    gap: theme.spacing(1),
    minWidth: 0,
  }),
  station: css({
    fontSize: theme.typography.h4.fontSize,
    fontWeight: theme.typography.fontWeightBold,
  }),
  name: css({
    color: theme.colors.text.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  }),
  meta: css({
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: theme.spacing(2),
    marginTop: theme.spacing(-0.75),
    fontSize: theme.typography.bodySmall.fontSize,
    color: theme.colors.text.secondary,
  }),
  stale: css({
    color: theme.colors.warning.text,
  }),
  badge: css({
    flexShrink: 0,
    padding: theme.spacing(0, 0.75),
    borderRadius: theme.shape.radius.default,
    fontSize: theme.typography.bodySmall.fontSize,
    fontWeight: theme.typography.fontWeightBold,
    lineHeight: '20px',
    minWidth: 44,
    textAlign: 'center',
  }),
  conditions: css({
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1, 2.5),
  }),
  item: css({
    display: 'flex',
    flexDirection: 'column',
  }),
  itemLabel: css({
    fontSize: theme.typography.bodySmall.fontSize,
    color: theme.colors.text.secondary,
  }),
  wind: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    lineHeight: 1,
  }),
  gust: css({
    color: theme.colors.warning.text,
  }),
  alerts: css({
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5),
  }),
  chip: css({
    padding: theme.spacing(0.25, 1),
    borderRadius: theme.shape.radius.pill,
    background: theme.colors.background.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
  }),
  warning: css({
    background: theme.colors.warning.transparent,
    color: theme.colors.warning.text,
  }),
  sectionTitle: css({
    marginTop: theme.spacing(0.5),
    fontSize: theme.typography.bodySmall.fontSize,
    fontWeight: theme.typography.fontWeightMedium,
    color: theme.colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  }),
  periods: css({
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    fontSize: theme.typography.bodySmall.fontSize,
  }),
  period: css({
    display: 'grid',
    gridTemplateColumns: '48px 1fr',
    alignItems: 'start',
    gap: theme.spacing(1),
  }),
  temporary: css({
    paddingLeft: theme.spacing(2),
    gridTemplateColumns: '48px 1fr',
    fontStyle: 'italic',
  }),
  past: css({
    opacity: 0.5,
  }),
  muted: css({
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
  }),
  raw: css({
    margin: 0,
    padding: theme.spacing(1),
    fontSize: theme.typography.bodySmall.fontSize,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  }),
});
