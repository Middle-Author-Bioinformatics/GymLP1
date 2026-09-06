import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Card, Empty } from '../components/ui';
import { VideoCapture } from '../components/VideoCapture';
import { getExercise } from '../data/exercises';
import { useStore } from '../lib/store';
import { e1rm, findSubstitutions, nextPrescription, platesFor, sessionTonnage } from '../lib/training';
import type { LoggedSet } from '../lib/types';

function RestTimer({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) {
      onDone();
      return;
    }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, onDone]);
  return (
    <div className="animate-pop rounded-2xl bg-ink p-4 text-white">
      <div className="flex items-center justify-between">
        <p className="num text-[34px] font-extrabold leading-none">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </p>
        <button type="button" onClick={onDone} className="text-[13px] font-bold text-volt">
          Skip
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full bg-volt transition-all duration-1000 ease-linear"
          style={{ width: `${(left / seconds) * 100}%` }}
        />
      </div>
    </div>
  );
}

export function Log() {
  const { me, histories, todaySession, todayReadiness, logSet, swapExercise, finishSession, sessionFinished } =
    useStore();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [resting, setResting] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [draft, setDraft] = useState<{ reps: number; rpe: number } | null>(null);

  const session = todaySession;
  const exercise = session?.exercises[index];
  const meta = exercise ? getExercise(exercise.exerciseId) : null;
  const working = exercise?.sets.filter((s) => !s.isWarmup) ?? [];
  const nextSetIndex = exercise ? exercise.logged.filter(Boolean).length : 0;
  const target = working[Math.min(nextSetIndex, working.length - 1)];

  const lastTime = useMemo(() => {
    if (!exercise) return null;
    const h = histories[me.id];
    const prior = h?.sessions
      .filter((s) => s.status === 'complete' && s.date !== session?.date)
      .sort((a, b) => b.date.localeCompare(a.date))
      .flatMap((s) => s.exercises.filter((e) => e.exerciseId === exercise.exerciseId))[0];
    if (!prior || prior.logged.length === 0) return null;
    return prior.logged.reduce((a, b) => (b.reps * b.load > a.reps * a.load ? b : a));
  }, [exercise, histories, me.id, session?.date]);

  useEffect(() => {
    setDraft(target ? { reps: target.targetReps, rpe: target.targetRpe } : null);
    setShowSwap(false);
  }, [index, nextSetIndex, target?.targetReps, target?.targetRpe]);

  if (!session) {
    return <Empty icon="dumbbell" title="Rest day" note="Nothing to log today." />;
  }

  if (!todayReadiness) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Empty icon="moon" title="Check in first" note="Your loads come from the check-in." />
        <button type="button" onClick={() => navigate('/')} className="btn-ink w-full">
          Go to check-in
        </button>
      </div>
    );
  }

  const totalSets = session.exercises.reduce((n, ex) => n + ex.sets.filter((s) => !s.isWarmup).length, 0);
  const doneSets = session.exercises.reduce((n, ex) => n + ex.logged.filter(Boolean).length, 0);

  if (sessionFinished) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <header>
          <p className="kicker">Done</p>
          <h1 className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.035em]">
            {sessionTonnage(session).toLocaleString()} lb moved
          </h1>
        </header>

        <Card>
          <p className="kicker">Next time</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {session.exercises.map((ex, i) => {
              const m = getExercise(ex.exerciseId);
              const logged = ex.logged.filter(Boolean);
              if (logged.length === 0) return null;
              const t = ex.sets.find((s) => !s.isWarmup);
              const next = nextPrescription(m, logged, {
                reps: t?.targetReps ?? 8,
                rpe: t?.targetRpe ?? 8,
                repRangeTop: t?.repRangeTop ?? (t?.targetReps ?? 8) + 2,
              });
              return (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 text-[14.5px] font-bold">{m.name}</span>
                  {next.action === 'add-load' && <Icon name="plus" className="h-4 w-4 text-volt-dark" strokeWidth={3} />}
                  {next.action === 'deload' && <Icon name="minus" className="h-4 w-4 text-coral-dark" strokeWidth={3} />}
                  <span className="num shrink-0 text-[14px] font-extrabold">
                    {next.nextLoad > 0 ? `${next.nextLoad} × ${next.nextReps}` : `${next.nextReps} reps`}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        <button type="button" onClick={() => navigate('/progress')} className="btn-ink w-full">
          See progress
        </button>
      </div>
    );
  }

  function commitSet() {
    if (!exercise || !draft || !target) return;
    const set: LoggedSet = { reps: draft.reps, load: target.load, rpe: draft.rpe, completedAt: new Date().toISOString() };
    logSet(index, nextSetIndex, set);
    if (nextSetIndex + 1 < working.length) setResting(true);
  }

  const subs = exercise ? findSubstitutions(exercise.exerciseId, me, 4) : [];
  const plates = target && meta?.equipment.includes('barbell') ? platesFor(target.load) : [];

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-4">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-volt transition-all" style={{ width: `${(doneSets / totalSets) * 100}%` }} />
        </div>
        <span className="num text-[12px] font-bold text-slate-500">
          {doneSets}/{totalSets}
        </span>
      </div>

      {meta && exercise && (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.03em]">{meta.name}</h1>
                <p className="num mt-0.5 text-[13px] font-bold text-slate-500">
                  {working.length} × {target?.targetReps}
                  {target && target.repRangeTop > target.targetReps ? `–${target.repRangeTop}` : ''} @ RPE{' '}
                  {target?.targetRpe}
                  {plates.length > 0 ? ` · ${plates.join('+')} per side` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSwap((s) => !s)}
                aria-label="Swap exercise"
                className="btn-ghost h-11 min-h-0 w-11 shrink-0 px-0"
              >
                <Icon name="swap" className="h-4 w-4" />
              </button>
            </div>

            {showSwap && (
              <ul className="mt-3 animate-fade-up space-y-2">
                {subs.map((s) => (
                  <li key={s.exercise.id}>
                    <button
                      type="button"
                      onClick={() => {
                        swapExercise(index, s.exercise.id);
                        setShowSwap(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-3 text-left text-[14px] font-bold transition hover:border-ink"
                    >
                      <span className="min-w-0 flex-1">{s.exercise.name}</span>
                      <Icon name="arrow" className="h-4 w-4 shrink-0 text-slate-300" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {lastTime && (
              <p className="num mt-3 text-[13px] font-bold text-slate-500">
                Last time {lastTime.load} × {lastTime.reps} @ RPE {lastTime.rpe}
              </p>
            )}

            <ul className="mt-3 space-y-2">
              {working.map((s, i) => {
                const done = exercise.logged[i];
                const current = i === nextSetIndex;
                return (
                  <li
                    key={i}
                    className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 ${
                      done
                        ? 'border-volt-dark/40 bg-volt-soft'
                        : current
                          ? 'border-ink'
                          : 'border-slate-200 opacity-50'
                    }`}
                  >
                    <span className="num w-4 shrink-0 text-[13px] font-extrabold text-slate-500">{i + 1}</span>
                    <span className="num flex-1 text-[15px] font-extrabold">
                      {done ? `${done.load} × ${done.reps}` : s.load > 0 ? `${s.load} × ${s.targetReps}` : `${s.targetReps} reps`}
                    </span>
                    {done && <span className="num text-[13px] font-bold text-slate-500">RPE {done.rpe}</span>}
                    {done && (
                      <span className="num text-[12px] font-bold text-slate-400">{e1rm(done.load, done.reps, done.rpe)}</span>
                    )}
                    {done && <Icon name="check" className="h-4 w-4 shrink-0 text-volt-dark" strokeWidth={3} />}
                  </li>
                );
              })}
            </ul>

            {resting ? (
              <div className="mt-3">
                <RestTimer seconds={exercise.restSeconds} onDone={() => setResting(false)} />
              </div>
            ) : nextSetIndex < working.length && draft ? (
              <div className="mt-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Fewer reps"
                    onClick={() => setDraft((d) => (d ? { ...d, reps: Math.max(1, d.reps - 1) } : d))}
                    className="btn-ghost h-12 min-h-0 w-12 px-0"
                  >
                    <Icon name="minus" className="h-4 w-4" />
                  </button>
                  <output className="num flex-1 text-center text-[30px] font-extrabold leading-none">{draft.reps}</output>
                  <button
                    type="button"
                    aria-label="More reps"
                    onClick={() => setDraft((d) => (d ? { ...d, reps: d.reps + 1 } : d))}
                    className="btn-ghost h-12 min-h-0 w-12 px-0"
                  >
                    <Icon name="plus" className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex gap-1.5">
                  {[6, 7, 8, 9, 10].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDraft((d) => (d ? { ...d, rpe: r } : d))}
                      aria-pressed={draft.rpe === r}
                      className={`num h-10 flex-1 rounded-lg border-2 text-[13px] font-extrabold ${
                        draft.rpe === r ? 'border-ink bg-ink text-white' : 'border-slate-200 text-slate-500'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={commitSet} className="btn-volt mt-2.5 w-full">
                  <Icon name="check" className="h-4 w-4" strokeWidth={2.8} />
                  Log set {nextSetIndex + 1}
                </button>
              </div>
            ) : null}
          </Card>

          <VideoCapture
            exerciseId={exercise.exerciseId}
            setContext={`${working.length} × ${target?.targetReps ?? ''} @ ${target?.load ?? 0} lb`}
          />

          <div className="flex gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous exercise"
              className="btn-ghost w-14 px-0"
            >
              <Icon name="arrow" className="h-4 w-4 rotate-180" />
            </button>
            {index < session.exercises.length - 1 ? (
              <button type="button" onClick={() => setIndex((i) => i + 1)} className="btn-ink flex-1">
                Next
                <Icon name="arrow" className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setFinishing(true);
                  await finishSession();
                  setFinishing(false);
                }}
                disabled={finishing || doneSets === 0}
                className="btn-volt flex-1"
              >
                {finishing ? 'Saving…' : 'Finish'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
