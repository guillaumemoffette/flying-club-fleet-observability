import type { Wind } from '../parser/groups';

/** Arrow pointing where the wind blows to (meteorological direction + 180°); a ring when calm or variable. */
export function WindArrow({ wind, size = 22 }: { wind: Wind; size?: number }) {
  if (wind.speedKt === 0 || wind.direction === 'VRB') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle cx={12} cy={12} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <g transform={`rotate(${wind.direction} 12 12)`}>
        <path d="M12 3v17M6 14l6 6 6-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
