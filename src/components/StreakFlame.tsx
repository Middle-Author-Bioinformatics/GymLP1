/**
 * The flame.
 *
 * It grows with consecutive weeks that hit the session target — five stages,
 * from a cold ember to a white-hot core. Two rules keep it honest:
 *
 *  1. It counts *finished weeks*, not days. A streak you can lose by Wednesday
 *     is a punishment mechanic, and punishment mechanics are why people delete
 *     fitness apps.
 *  2. It counts three of four sessions as a hit. The bar is consistency, not
 *     perfection.
 *
 * There is no notification, no leaderboard, and no way to buy the streak back.
 */

const STAGE_LABEL = ['Cold', 'Lit', 'Burning', 'Hot', 'Roaring', 'White hot'];

export function flameStage(weeks: number): number {
  return Math.max(0, Math.min(5, weeks));
}

export function StreakFlame({
  weeks,
  className = 'h-7 w-7',
  showCount = false,
}: {
  weeks: number;
  className?: string;
  showCount?: boolean;
}) {
  const stage = flameStage(weeks);
  const outer = ['#2A1013', '#8E0A14', '#C8102E', '#FF2A36', '#FF4A2A', '#FF6A1A'][stage];
  const core = ['none', 'none', 'none', '#FF7A1A', '#FFB020', '#FFF3D0'][stage];
  const scale = [0.72, 0.8, 0.88, 0.94, 1, 1][stage];

  return (
    <span className="inline-flex items-center gap-1.5" title={`${weeks} week streak · ${STAGE_LABEL[stage]}`}>
      <svg
        viewBox="0 0 40 40"
        className={`${className} ${stage >= 3 ? 'animate-flicker' : ''}`}
        aria-hidden="true"
        style={stage >= 4 ? { filter: 'drop-shadow(0 0 6px rgba(255,74,42,0.55))' } : undefined}
      >
        <g transform={`translate(20 21) scale(${scale}) translate(-20 -21)`}>
          <path
            d="M20 3.2c2 4.6 4.4 6.7 6 9.6.7-1.3.9-2.7.8-4.3 2.7 2.5 4.4 5.5 4.7 8.8 1.2-.7 2-1.7 2.6-3.1 1.4 2.5 2 5 2 7.6 0 7.7-5.7 14.1-16.1 17.4C9.6 35.7 3.9 29.3 3.9 21.6c0-2.6.6-5.1 2-7.6.6 1.4 1.4 2.4 2.6 3.1.3-3.3 2-6.3 4.7-8.8-.1 1.6.1 3 .8 4.3 1.6-2.9 4-5 6-9.6Z"
            fill={outer}
          />
          {core !== 'none' && (
            <path
              d="M20 14.4c1.3 3 2.9 4.4 3.9 6.3.5-.9.6-1.8.6-2.9 1.8 1.7 2.6 3.9 2.6 6.2 0 4.5-3.3 8.2-7.1 10-3.8-1.8-7.1-5.5-7.1-10 0-2.3.8-4.5 2.6-6.2 0 1.1.1 2 .6 2.9 1-1.9 2.6-3.3 3.9-6.3Z"
              fill={core}
              opacity={stage === 5 ? 0.95 : 0.8}
            />
          )}
        </g>
      </svg>
      {showCount && (
        <span className="num text-[13px] font-extrabold leading-none text-steel-200">{weeks}</span>
      )}
    </span>
  );
}

export function streakLabel(weeks: number): string {
  return STAGE_LABEL[flameStage(weeks)];
}
