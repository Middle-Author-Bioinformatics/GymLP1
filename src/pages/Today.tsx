import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReadinessRing } from '../components/Chart';
import { Icon } from '../components/Icon';
import { StreakFlame, streakLabel } from '../components/StreakFlame';
import { Card, SegmentedScale } from '../components/ui';
import { getExercise } from '../data/exercises';
import { fmtDate, iso, TODAY } from '../lib/history';
import { useStore } from '../lib/store';
import { estimatedMinutes, readinessLabel } from '../lib/training';

/**
 * Readiness inputs, worded as measurements rather than moods. Same five values
 * the scoring function has always taken — sleep duration and quality, soreness,
 * drive, outside load — just named for what they are.
 */
const INPUTS = [
  ['Sleep quality', 'sleepQuality', 'Broken', 'Solid'],
  ['Soreness', 'soreness', 'None', 'Severe'],
  ['Drive', 'energy', 'Flat', 'Primed'],
  ['Outside load', 'stress', 'Light', 'Heavy'],
] as const;

export function Today() {
  const { me, histories, analytics, todayReadiness, submitReadiness, todaySession } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState({ sleepHours: 7, sleepQuality: 3, soreness: 2, energy: 3, stress: 2 });
  const [saving, setSaving] = useState(false);
  const block = histories[me.id]?.block;
  const streak = analytics[me.id]?.weekStreak ?? 0;

  async function submit() {
    setSaving(true);
    await submitReadiness(form);
    setSaving(false);
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header className="animate-fade-up">
        <p className="kicker">{fmtDate(iso(TODAY), { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1 className="display mt-1.5 text-balance text-[30px] leading-[0.94] text-steel-100 sm:text-[38px]">
          {todaySession ? todaySession.focus : 'Rest day'}
        </h1>
        <div className="mt-2 flex items-center gap-3">
          {todaySession && block && (
            <p className="num text-[13px] font-semibold text-steel-500">
              Week {todaySession.week} of {block.weeks} · ~{estimatedMinutes(todaySession)} min
            </p>
          )}
          {streak > 0 && (
            <span className="flex items-center gap-1.5">
              <StreakFlame weeks={streak} className="h-5 w-5" />
              <span className="num text-[13px] font-bold text-steel-400">
                {streak}w · {streakLabel(streak)}
              </span>
            </span>
          )}
        </div>
      </header>

      {!todayReadiness ? (
        <Card className="animate-fade-up">
          <p className="kicker">Sets today&apos;s loads</p>
          <h2 className="display mt-1 text-[22px] text-steel-100">Readiness check</h2>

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
            {INPUTS.map(([label, key, low, high]) => (
              <div key={key}>
                <p className="mb-1.5 text-[13px] font-bold">{label}</p>
                <SegmentedScale
                  value={form[key]}
                  onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
                  low={low}
                  high={high}
                />
              </div>
            ))}
          </div>

          <button type="button" onClick={submit} disabled={saving} className="btn-red mt-5 w-full">
            {saving ? 'Scoring…' : 'Set my loads'}
          </button>
        </Card>
      ) : (
        <Card className="animate-pop !border-hair-hi !bg-panel-hi text-steel-100">
          <div className="flex items-center gap-4">
            <ReadinessRing score={todayReadiness.score} size={96} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-red">
                {readinessLabel(todayReadiness.score).label}
              </p>
              <p className="display mt-1 text-[24px] leading-none">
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
          <ul className="divide-y divide-hair">
            {todaySession.exercises.map((ex, i) => {
              const working = ex.sets.filter((s) => !s.isWarmup);
              return (
                <li key={i} className="flex items-baseline gap-3 py-2.5 first:pt-0">
                  <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">
                    {getExercise(ex.exerciseId).name}
                  </span>
                  <span className="num shrink-0 text-[14px] font-extrabold text-steel-400">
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
            className="btn-red mt-4 w-full"
          >
            <Icon name="play" className="h-4 w-4" />
            Start
          </button>
        </Card>
      )}
    </div>
  );
}
