import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReadinessRing } from '../components/Chart';
import { Icon } from '../components/Icon';
import { Card, SegmentedScale } from '../components/ui';
import { getExercise } from '../data/exercises';
import { fmtDate, iso, TODAY } from '../lib/history';
import { useStore } from '../lib/store';
import { estimatedMinutes, readinessLabel } from '../lib/training';

export function Today() {
  const { me, histories, todayReadiness, submitReadiness, todaySession } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState({ sleepHours: 7, sleepQuality: 3, soreness: 2, energy: 3, stress: 2 });
  const [saving, setSaving] = useState(false);
  const block = histories[me.id]?.block;

  async function submit() {
    setSaving(true);
    await submitReadiness(form);
    setSaving(false);
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header className="animate-fade-up">
        <p className="kicker">{fmtDate(iso(TODAY), { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1 className="mt-1 text-[32px] font-extrabold leading-none tracking-[-0.035em]">
          {todaySession ? todaySession.focus : 'Rest day'}
        </h1>
        {todaySession && block && (
          <p className="num mt-1.5 text-[13px] font-semibold text-slate-500">
            Week {todaySession.week} of {block.weeks} · ~{estimatedMinutes(todaySession)} min
          </p>
        )}
      </header>

      {!todayReadiness ? (
        <Card className="animate-fade-up">
          <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">How are you today?</h2>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-[14px] font-bold">Sleep</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Less sleep"
                onClick={() => setForm((f) => ({ ...f, sleepHours: Math.max(3, f.sleepHours - 0.5) }))}
                className="btn-ghost h-11 min-h-0 w-11 px-0"
              >
                <Icon name="minus" className="h-4 w-4" />
              </button>
              <output className="num w-16 text-center text-[26px] font-extrabold leading-none">{form.sleepHours}h</output>
              <button
                type="button"
                aria-label="More sleep"
                onClick={() => setForm((f) => ({ ...f, sleepHours: Math.min(12, f.sleepHours + 0.5) }))}
                className="btn-ghost h-11 min-h-0 w-11 px-0"
              >
                <Icon name="plus" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            {(
              [
                ['Sleep quality', 'sleepQuality', 'Terrible', 'Great', false],
                ['Soreness', 'soreness', 'None', 'Wrecked', true],
                ['Energy', 'energy', 'Empty', 'Buzzing', false],
                ['Stress', 'stress', 'Calm', 'Maxed', true],
              ] as const
            ).map(([label, key, low, high, invert]) => (
              <div key={key}>
                <p className="mb-1.5 text-[13px] font-bold">{label}</p>
                <SegmentedScale
                  value={form[key]}
                  onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
                  low={low}
                  high={high}
                  invert={invert}
                />
              </div>
            ))}
          </div>

          <button type="button" onClick={submit} disabled={saving} className="btn-volt mt-5 w-full">
            {saving ? 'Scoring…' : 'Done'}
          </button>
        </Card>
      ) : (
        <Card className="animate-pop !border-ink !bg-ink text-white">
          <div className="flex items-center gap-4">
            <ReadinessRing score={todayReadiness.score} size={96} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-volt">
                {readinessLabel(todayReadiness.score).label}
              </p>
              <p className="mt-1 text-[17px] font-bold leading-snug">
                {todayReadiness.loadFactor === 1
                  ? 'Full loads'
                  : todayReadiness.loadFactor > 1
                    ? `Loads up ${Math.round((todayReadiness.loadFactor - 1) * 100)}%`
                    : `Loads down ${Math.round((1 - todayReadiness.loadFactor) * 100)}%`}
              </p>
            </div>
          </div>
        </Card>
      )}

      {todaySession && (
        <Card>
          <ul className="divide-y divide-slate-100">
            {todaySession.exercises.map((ex, i) => {
              const working = ex.sets.filter((s) => !s.isWarmup);
              return (
                <li key={i} className="flex items-baseline gap-3 py-2.5 first:pt-0">
                  <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">
                    {getExercise(ex.exerciseId).name}
                  </span>
                  <span className="num shrink-0 text-[14px] font-extrabold text-slate-600">
                    {working.length} × {working[0]?.targetReps}
                    {working[0]?.load ? ` · ${working[0].load}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => navigate('/log')}
            disabled={!todayReadiness}
            className="btn-volt mt-4 w-full"
          >
            <Icon name="play" className="h-4 w-4" />
            Start
          </button>
        </Card>
      )}
    </div>
  );
}
