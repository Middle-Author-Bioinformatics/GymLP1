import { useState } from 'react';
import { RISK_RULES, riskBand } from '../lib/analytics';
import { BAND_CLASS } from '../lib/benchmarks';
import type { RiskFactor } from '../lib/types';
import { Card } from './ui';

/**
 * The at-risk score, shown as arithmetic.
 *
 * Every alert in this app is a threshold crossing on logged data, and a coach
 * who cannot see the threshold has no reason to trust the alert. So the rule
 * book is published verbatim and each client's total is itemised.
 */
export function RiskRules() {
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="kicker">The rule book</span>
          <span className="mt-1 block text-[16px] font-extrabold">How at-risk is scored</span>
        </span>
        <span className="shrink-0 text-[12.5px] font-extrabold text-red">{open ? 'Hide' : 'Show'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-[13.5px] leading-relaxed text-steel-300">
            Points are additive and capped at 99. Nothing here is a prediction from a model — these are thresholds on
            logged behaviour, chosen as a starting position and meant to be retuned against real cancellations.
          </p>

          <ul className="divide-y divide-hair rounded-xl border border-hair">
            {RISK_RULES.map((r) => (
              <li key={r.label} className="flex items-start gap-3 px-3.5 py-2.5">
                <span className="num w-9 shrink-0 text-[15px] font-extrabold text-red">+{r.points}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-bold">{r.label}</span>
                  <span className="block text-[12.5px] leading-snug text-steel-500">{r.trigger}</span>
                </span>
              </li>
            ))}
          </ul>

          <div>
            <p className="kicker">What the total means</p>
            <ul className="mt-1.5 space-y-1">
              {[
                ['70–99', 'Act today. Call, do not email.'],
                ['45–69', 'Watch this week. A drafted message is waiting.'],
                ['1–44', 'Steady. No action.'],
              ].map(([range, meaning]) => (
                <li key={range} className="flex gap-3 text-[13px]">
                  <span className="num w-14 shrink-0 font-extrabold text-steel-200">{range}</span>
                  <span className="text-steel-400">{meaning}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[12px] leading-relaxed text-steel-500">
            Fatigue, plateau, block-end, and benchmark alerts are separate and do not add to this score. Their triggers:
            average RPE at or above 8.6 over two weeks, no weekly best for three or more weeks, one week of the block
            remaining, and a left/right balance gap above 15%.
          </p>
        </div>
      )}
    </Card>
  );
}

/** Itemised total for one client. */
export function RiskBreakdown({ risk, factors }: { risk: number; factors: RiskFactor[] }) {
  const band = riskBand(risk);
  return (
    <div className="rounded-xl border border-hair bg-panel-hi p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="kicker">At-risk score</p>
        <p className={`text-[11px] font-bold uppercase tracking-[0.14em] ${BAND_CLASS[band.tone]}`}>{band.label}</p>
      </div>
      <p className="display mt-1 text-[30px] leading-none text-steel-100">{risk}</p>

      {factors.length === 0 ? (
        <p className="mt-2 text-[13px] text-steel-400">No factors triggered. Nothing to explain.</p>
      ) : (
        <ul className="mt-2.5 space-y-1.5">
          {factors.map((f) => (
            <li key={f.label} className="flex gap-2.5 text-[13px]">
              <span className="num w-8 shrink-0 font-extrabold text-red">+{f.points}</span>
              <span className="min-w-0 text-steel-300">
                <span className="font-bold text-steel-200">{f.label}</span> — {f.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
