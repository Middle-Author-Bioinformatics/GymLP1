import type { ReactNode } from 'react';
import { Icon, type IconKey } from './Icon';

/** Iron & Ember mark — a bar loaded with plates, drawn as one stroke weight. */
export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <path
        d="M10 15v10M30 15v10M14.5 12v16M25.5 12v16M14.5 20h11"
        stroke="#C8F531"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
    default: 'text-ink',
    good: 'text-teal-dark',
    warn: 'text-[#B07400]',
    bad: 'text-coral-dark',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className={`num mt-1 text-[22px] font-extrabold leading-none ${tones[tone]}`}>{value}</p>
      {sub && <p className="mt-1 text-[11.5px] leading-snug text-slate-500">{sub}</p>}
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
    info: 'border-teal/30 bg-teal/[0.07]',
    warn: 'border-amber/40 bg-amber-soft',
    good: 'border-volt-dark/40 bg-volt-soft',
    bad: 'border-coral/40 bg-coral-soft',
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
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <Icon name={icon} className="mx-auto h-7 w-7 text-slate-300" />
      <p className="mt-3 text-[15px] font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed text-slate-500">{note}</p>
    </div>
  );
}

export function SegmentedScale({
  value,
  onChange,
  low,
  high,
  invert = false,
}: {
  value: number;
  onChange: (v: number) => void;
  low: string;
  high: string;
  invert?: boolean;
}) {
  return (
    <div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n === value;
          const good = invert ? n <= 2 : n >= 4;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={active}
              aria-label={`${n} of 5`}
              className={`num h-11 flex-1 rounded-lg border-2 text-[15px] font-extrabold transition ${
                active
                  ? good
                    ? 'border-volt-dark bg-volt text-ink'
                    : 'border-ink bg-ink text-white'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

export function RiskBadge({ risk }: { risk: number }) {
  const tone =
    risk >= 70 ? 'bg-coral-soft text-coral-dark' : risk >= 45 ? 'bg-amber-soft text-[#8A5D00]' : 'bg-slate-100 text-slate-600';
  return <span className={`chip num ${tone}`}>{risk}% risk</span>;
}

export function Meter({ value, max, tone = 'volt' }: { value: number; max: number; tone?: 'volt' | 'teal' | 'coral' }) {
  const pct = Math.max(2, Math.min(100, (value / Math.max(1, max)) * 100));
  const bg = tone === 'volt' ? 'bg-volt' : tone === 'teal' ? 'bg-teal' : 'bg-coral';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
      <div className={`h-full origin-left rounded-full ${bg} animate-grow-x`} style={{ width: `${pct}%` }} />
    </div>
  );
}
