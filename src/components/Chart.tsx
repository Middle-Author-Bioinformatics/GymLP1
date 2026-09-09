import { parseIso } from '../lib/history';
import { CHART } from '../lib/palette';

export interface Series {
  name: string;
  color: string;
  points: { date: string; value: number }[];
  dashed?: boolean;
  width?: number;
}

const W = 600;
const H = 190;
const PAD = { top: 14, right: 10, bottom: 22, left: 34 };

/**
 * Hand-rolled SVG line chart.
 *
 * A charting library would be 60 KB for something this specific. Strokes use
 * vectorEffect="non-scaling-stroke" so the SVG can stretch to any container
 * width without the lines getting fat or thin.
 */
export function LineChart({
  series,
  height = 190,
  format = (n: number) => String(Math.round(n)),
  yTicks = 4,
  zeroFloor = false,
}: {
  series: Series[];
  height?: number;
  format?: (n: number) => string;
  yTicks?: number;
  zeroFloor?: boolean;
}) {
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) {
    return (
      <div className="flex h-32 items-center justify-center rounded-xl bg-panel-hi text-[13px] text-steel-500">
        Not enough data logged yet
      </div>
    );
  }

  const times = all.map((p) => parseIso(p.date).getTime());
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const values = all.map((p) => p.value);
  let minV = zeroFloor ? 0 : Math.min(...values);
  let maxV = Math.max(...values);
  const span = maxV - minV || 1;
  if (!zeroFloor) minV -= span * 0.12;
  maxV += span * 0.12;

  const x = (d: string) => {
    const t = parseIso(d).getTime();
    const frac = maxT === minT ? 0.5 : (t - minT) / (maxT - minT);
    return PAD.left + frac * (W - PAD.left - PAD.right);
  };
  const y = (v: number) =>
    PAD.top + (1 - (v - minV) / (maxV - minV)) * (H - PAD.top - PAD.bottom);

  const ticks = Array.from({ length: yTicks + 1 }, (_, i) => minV + ((maxV - minV) * i) / yTicks);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height }} preserveAspectRatio="none" role="img">
      {ticks.map((t, i) => (
        <g key={i}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(t)}
            y2={y(t)}
            stroke={CHART.grid}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <text x={4} y={y(t) + 3} fontSize={9} fill={CHART.axis} fontWeight={600}>
            {format(t)}
          </text>
        </g>
      ))}

      {series.map((s) => {
        const pts = [...s.points].sort((a, b) => a.date.localeCompare(b.date));
        const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date)},${y(p.value)}`).join(' ');
        const last = pts[pts.length - 1];
        return (
          <g key={s.name}>
            <path
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2.4}
              strokeDasharray={s.dashed ? '5 4' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {!s.dashed && (
              <circle cx={x(last.date)} cy={y(last.value)} r={3.4} fill={s.color} stroke={CHART.page} strokeWidth={1.5} />
            )}
          </g>
        );
      })}

      {(() => {
        const pts = [...series[0].points].sort((a, b) => a.date.localeCompare(b.date));
        const first = pts[0];
        const last = pts[pts.length - 1];
        return (
          <>
            <text x={PAD.left} y={H - 6} fontSize={9} fill={CHART.axis} fontWeight={600}>
              {parseIso(first.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </text>
            <text x={W - PAD.right} y={H - 6} fontSize={9} fill={CHART.axis} fontWeight={600} textAnchor="end">
              {parseIso(last.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </text>
          </>
        );
      })()}
    </svg>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {series.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5 text-[12px] font-semibold text-steel-400">
          <span
            className="inline-block h-0.5 w-4 rounded-full"
            style={{ background: s.color, opacity: s.dashed ? 0.55 : 1 }}
          />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

/** Column chart for weekly totals — discrete buckets, not a trend. */
export function BarChart({
  data,
  format = (n: number) => String(Math.round(n)),
  height = 132,
}: {
  data: { label: string; value: number; highlight?: boolean }[];
  format?: (n: number) => string;
  height?: number;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d) => (
        <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="num text-[10.5px] font-bold text-steel-400">{format(d.value)}</span>
          <div
            className={`w-full origin-bottom rounded-t-md ${d.highlight ? 'bg-red' : 'bg-hair-hi'}`}
            style={{ height: `${Math.max(3, (d.value / max) * 100)}%` }}
          />
          <span className="text-[10px] font-bold uppercase tracking-wide text-steel-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Readiness dial. One number the client sees before every session. */
export function ReadinessRing({ score, size = 108 }: { score: number; size?: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 75 ? '#FF2A36' : score >= 55 ? '#FF7A1A' : score >= 38 ? '#FFB020' : '#8E0A14';
  return (
    <svg viewBox="0 0 110 110" style={{ width: size, height: size }} role="img" aria-label={`Readiness ${score} of 100`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke={CHART.grid} strokeWidth="9" />
      <circle
        cx="55"
        cy="55"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform="rotate(-90 55 55)"
      />
      <text
        x="55"
        y="58"
        textAnchor="middle"
        fontSize="26"
        fontWeight="800"
        fill="#F3F5F8"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {score}
      </text>
      <text x="55" y="74" textAnchor="middle" fontSize="9" fontWeight="700" fill={CHART.axis} letterSpacing="1.4">
        READY
      </text>
    </svg>
  );
}
