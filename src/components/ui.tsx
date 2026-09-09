import type { ReactNode } from 'react';
import { Icon, type IconKey } from './Icon';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card p-5 ${className}`}>{children}</div>;
}

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}) {
  const tones = {
    default: 'text-steel-100',
    good: 'text-chrome',
    warn: 'text-amber',
    bad: 'text-red',
  };
  return (
    <div className="rounded-xl border border-hair bg-panel px-4 py-3 shadow-card">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-steel-500">{label}</p>
      <p className={`num mt-1 text-[22px] font-extrabold leading-none ${tones[tone]}`}>{value}</p>
      {sub && <p className="mt-1 text-[11.5px] leading-snug text-steel-500">{sub}</p>}
    </div>
  );
}

export function Callout({
  tone = 'info',
  icon = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'good' | 'bad';
  icon?: IconKey;
  children: ReactNode;
}) {
  const tones = {
    info: 'border-hair-hi bg-panel-hi',
    warn: 'border-amber/35 bg-amber-soft',
    good: 'border-steel-600 bg-panel-hi',
    bad: 'border-red/40 bg-red-soft',
  };
  return (
    <div className={`flex gap-2.5 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${tones[tone]}`}>
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0 opacity-70" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Empty({ icon, title, note }: { icon: IconKey; title: string; note: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-hair-hi bg-panel/60 px-6 py-10 text-center">
      <Icon name={icon} className="mx-auto h-7 w-7 text-steel-700" />
      <p className="mt-3 text-[15px] font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed text-steel-500">{note}</p>
    </div>
  );
}

export function SegmentedScale({
  value,
  onChange,
  low,
  high,
}: {
  value: number;
  onChange: (v: number) => void;
  low: string;
  high: string;
}) {
  return (
    <div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n === value;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={active}
              aria-label={`${n} of 5`}
              className={`num h-11 flex-1 rounded-lg border-2 text-[15px] font-extrabold transition ${
                active
                  ? 'border-red bg-red text-ink'
                  : 'border-hair bg-panel-hi text-steel-400 hover:border-hair-hi'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] font-semibold uppercase tracking-wide text-steel-500">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

export function RiskBadge({ risk }: { risk: number }) {
  const tone =
    risk >= 70 ? 'bg-red text-ink' : risk >= 45 ? 'bg-amber-soft text-amber' : 'bg-panel-hi text-steel-400';
  return <span className={`chip num ${tone}`}>{risk}% risk</span>;
}

export function Meter({ value, max, tone = 'red' }: { value: number; max: number; tone?: 'red' | 'ember' | 'amber' }) {
  const pct = Math.max(2, Math.min(100, (value / Math.max(1, max)) * 100));
  const bg = tone === 'red' ? 'bg-red' : tone === 'ember' ? 'bg-ember' : 'bg-amber';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-hair">
      <div className={`h-full origin-left rounded-full ${bg} animate-grow-x`} style={{ width: `${pct}%` }} />
    </div>
  );
}
