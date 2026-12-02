import { css } from '@emotion/css';
import type { GrafanaTheme2 } from '@grafana/data';
import { Tooltip, useStyles2, useTheme2 } from '@grafana/ui';
import type { Segment, TafTimeline as Timeline } from '../parser/analysis';
import { describeConditions, describePeriodTiming } from '../parser/describe';
import { categoryColor } from './colors';
import type { Formatters } from './format';

const HOUR = 3_600_000;

interface Props {
  timeline: Timeline;
  now: number;
  fmt: Formatters;
}

/** Greedy lane assignment so overlapping TEMPO/PROB groups don't hide each other. */
function stack(segments: Segment[]): Segment[][] {
  const lanes: Segment[][] = [];
  for (const s of [...segments].sort((a, b) => a.from - b.from)) {
    const lane = lanes.find((l) => l[l.length - 1].to <= s.from);
    if (lane) {
      lane.push(s);
    } else {
      lanes.push([s]);
    }
  }
  return lanes;
}

export function TafTimeline({ timeline, now, fmt }: Props) {
  const styles = useStyles2(getStyles);
  const theme = useTheme2();
  const { from, to } = timeline;
  const span = to - from;
  const pct = (t: number) => `${((t - from) / span) * 100}%`;
  const widthPct = (s: Segment) => `${((s.to - s.from) / span) * 100}%`;
  // Labels only where they fit (~3 h on a 24-30 h TAF).
  const roomy = (s: Segment) => (s.to - s.from) / span >= 0.08;

  const ticks: number[] = [];
  for (let t = Math.ceil(from / (6 * HOUR)) * 6 * HOUR; t <= to; t += 6 * HOUR) {
    ticks.push(t);
  }
  const lanes = stack(timeline.temporary);

  const tip = (s: Segment) => (
    <div className={styles.tip}>
      <div>
        <strong>{s.period ? describePeriodTiming(s.period, fmt.time) : `${fmt.time(new Date(s.from))} – ${fmt.time(new Date(s.to))}`}</strong>
        {s.category ? ` · ${s.category}` : ''}
      </div>
      <div>{describeConditions(s.period ?? s.conditions)}</div>
    </div>
  );

  return (
    <div className={styles.timeline}>
      <div className={styles.lane} aria-label="Prevailing forecast">
        {timeline.prevailing.map((s) => (
          <Tooltip key={s.from} content={tip(s)} placement="top">
            <div
              className={styles.segment}
              style={{ left: pct(s.from), width: widthPct(s), background: categoryColor(theme, s.category) }}
            >
              {roomy(s) && <span className={styles.label}>{s.category}</span>}
            </div>
          </Tooltip>
        ))}
      </div>
      {lanes.map((lane, i) => (
        <div key={i} className={styles.lane + ' ' + styles.temporaryLane} aria-label="Temporary changes">
          {lane.map((s) => {
            const color = categoryColor(theme, s.category);
            return (
              <Tooltip key={s.from} content={tip(s)} placement="top">
                <div
                  className={styles.segment}
                  style={{
                    left: pct(s.from),
                    width: widthPct(s),
                    border: `1px solid ${color}`,
                    background: `repeating-linear-gradient(135deg, ${color} 0 4px, transparent 4px 8px)`,
                  }}
                >
                  {roomy(s) && (
                    <span className={styles.label}>
                      {s.period?.kind === 'PROB' ? `${s.period.probability}%` : 'TEMPO'}
                    </span>
                  )}
                </div>
              </Tooltip>
            );
          })}
        </div>
      ))}
      <div className={styles.axis}>
        {ticks.map((t) => (
          <span
            key={t}
            className={styles.tick}
            style={{ left: pct(t), transform: t === from ? 'none' : t === to ? 'translateX(-100%)' : undefined }}
          >
            {fmt.tick(new Date(t))}
          </span>
        ))}
      </div>
      {now > from && now < to && <div className={styles.now} style={{ left: pct(now) }} title="Now" />}
    </div>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  timeline: css({
    position: 'relative',
    paddingBottom: theme.spacing(2.5),
    marginTop: theme.spacing(0.5),
  }),
  lane: css({
    position: 'relative',
    height: 20,
    marginBottom: 2,
    borderRadius: theme.shape.radius.default,
    background: theme.colors.background.secondary,
  }),
  temporaryLane: css({
    height: 14,
    background: 'transparent',
  }),
  segment: css({
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRight: `1px solid ${theme.colors.background.primary}`,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    paddingLeft: theme.spacing(0.5),
    cursor: 'default',
  }),
  label: css({
    fontSize: theme.typography.bodySmall.fontSize,
    fontWeight: theme.typography.fontWeightMedium,
    color: theme.colors.text.maxContrast,
    textShadow: `0 0 3px ${theme.colors.background.primary}`,
    whiteSpace: 'nowrap',
  }),
  axis: css({
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: theme.spacing(2),
  }),
  tick: css({
    position: 'absolute',
    transform: 'translateX(-50%)',
    fontSize: theme.typography.bodySmall.fontSize,
    color: theme.colors.text.secondary,
  }),
  now: css({
    position: 'absolute',
    top: -2,
    bottom: theme.spacing(2),
    width: 2,
    marginLeft: -1,
    background: theme.colors.text.primary,
    boxShadow: `0 0 0 1px ${theme.colors.background.primary}`,
    pointerEvents: 'none',
  }),
  tip: css({
    maxWidth: 320,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
  }),
});
