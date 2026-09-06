import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Callout, Card } from '../components/ui';
import { ALL_EQUIPMENT, EQUIPMENT_LABEL, getExercise } from '../data/exercises';
import { pickBlock } from '../data/program';
import { buildSession, iso, TODAY } from '../lib/history';
import { useStore } from '../lib/store';
import { bmr, safeCalorieTarget } from '../lib/training';
import type { Client, Equipment, Goal, Screening } from '../lib/types';

const GOALS: { id: Goal; label: string; sub: string; rate: number }[] = [
  { id: 'fat-loss', label: 'Lose fat', sub: 'Keep strength, drop weight steadily', rate: -0.9 },
  { id: 'muscle', label: 'Build muscle', sub: 'Gain slowly, minimise fat gain', rate: 0.25 },
  { id: 'strength', label: 'Get stronger', sub: 'Prioritise the big lifts', rate: 0.15 },
  { id: 'general', label: 'General health', sub: 'Move well, feel better, stay consistent', rate: 0 },
];

const SCREEN_QUESTIONS: { key: keyof Omit<Screening, 'cleared' | 'clearedBy'>; text: string }[] = [
  { key: 'cardiacHistory', text: 'Has a doctor ever said you have a heart condition?' },
  { key: 'chestPain', text: 'Do you feel pain in your chest during physical activity?' },
  { key: 'dizziness', text: 'Do you lose your balance from dizziness, or ever lose consciousness?' },
  { key: 'boneJointIssue', text: 'Do you have a bone or joint problem that could be made worse by exercise?' },
  { key: 'bloodPressureMeds', text: 'Are you currently taking medication for blood pressure or a heart condition?' },
  { key: 'pregnancy', text: 'Are you pregnant, or have you given birth in the last 6 months?' },
  { key: 'otherReason', text: 'Do you know of any other reason you should not exercise?' },
];

const PAIN_OPTIONS = ['knee', 'shoulder', 'lowback', 'elbow', 'hip'] as const;
const PAIN_LABEL: Record<string, string> = {
  knee: 'Knees',
  shoulder: 'Shoulders',
  lowback: 'Lower back',
  elbow: 'Elbows',
  hip: 'Hips',
};

export function Intake() {
  const { addClient, pushToast } = useStore();
  const [form, setForm] = useState({
    name: '',
    email: '',
    age: 38,
    sex: 'f' as 'm' | 'f',
    heightIn: 66,
    weightLb: 170,
    goal: 'fat-loss' as Goal,
    daysPerWeek: 3,
    ceiling: 45,
  });
  const [equipment, setEquipment] = useState<Equipment[]>(['dumbbell', 'bodyweight', 'bench']);
  const [pain, setPain] = useState<string[]>([]);
  const [screening, setScreening] = useState<Record<string, boolean>>({});
  const [cleared, setCleared] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(false);

  const flaggedKeys = SCREEN_QUESTIONS.filter((q) => screening[q.key]).map((q) => q.text);
  const blocked = flaggedKeys.length > 0 && !cleared;
  const ready = form.name.trim().length > 1 && equipment.length > 0;

  const goalMeta = GOALS.find((g) => g.id === form.goal)!;

  const targets = useMemo(() => {
    const maintenance = Math.round(bmr(form.weightLb, form.heightIn, form.age, form.sex) * 1.45);
    const { target, clamped, floor } = safeCalorieTarget(maintenance, goalMeta.rate, form.weightLb, form.sex);
    return { maintenance, target, clamped, floor, protein: Math.round(form.weightLb * 0.8) };
  }, [form, goalMeta.rate]);

  const preview = useMemo(() => {
    if (!generated || blocked) return null;
    const block = pickBlock(form.daysPerWeek, form.goal);
    const draftClient: Client = {
      id: 'preview',
      name: form.name || 'New client',
      email: form.email,
      avatarInitials: initials(form.name),
      goal: form.goal,
      age: form.age,
      sex: form.sex,
      experience: 'beginner',
      daysPerWeek: form.daysPerWeek,
      sessionCeilingMinutes: form.ceiling,
      equipment,
      painFlags: pain as Client['painFlags'],
      heightIn: form.heightIn,
      startWeightLb: form.weightLb,
      targetWeightLb: Math.round(form.weightLb + goalMeta.rate * 12),
      targetRateLb: goalMeta.rate,
      calorieTarget: targets.target,
      proteinTargetG: targets.protein,
      blockName: block.name,
      blockWeeks: block.weeks,
      blockStart: iso(TODAY),
      joinedDaysAgo: 0,
      plan: 'Coached',
      screening: {
        cardiacHistory: !!screening.cardiacHistory,
        chestPain: !!screening.chestPain,
        dizziness: !!screening.dizziness,
        boneJointIssue: !!screening.boneJointIssue,
        bloodPressureMeds: !!screening.bloodPressureMeds,
        pregnancy: !!screening.pregnancy,
        otherReason: !!screening.otherReason,
        cleared: flaggedKeys.length === 0 ? true : cleared,
        clearedBy: cleared ? 'Clearance recorded during intake' : undefined,
      },
    };
    const sessions = block.days.map((_, i) =>
      buildSession(draftClient, block, 1, i, iso(TODAY), 1),
    );
    return { block, sessions, draftClient };
  }, [generated, blocked, form, equipment, pain, screening, cleared, targets, goalMeta.rate, flaggedKeys.length]);

  async function save() {
    if (!preview) return;
    setSaving(true);
    await addClient({ ...preview.draftClient, id: `clt_${Date.now().toString(36)}` });
    setSaving(false);
    setAdded(true);
    pushToast('Program assigned — visible in the coach console');
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header>
        <p className="kicker">New client</p>
        <h1 className="mt-1 text-[32px] font-extrabold leading-none tracking-[-0.035em]">Intake</h1>
      </header>

      <Card>
        <p className="kicker">Basics</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="in-name">Name</label>
            <input id="in-name" className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Try any name" />
          </div>
          <div>
            <label className="field-label" htmlFor="in-email">Email</label>
            <input id="in-email" type="email" className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label className="field-label" htmlFor="in-age">Age</label>
              <input id="in-age" type="number" className="field num" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} />
            </div>
            <div>
              <label className="field-label" htmlFor="in-height">Height (in)</label>
              <input id="in-height" type="number" className="field num" value={form.heightIn} onChange={(e) => setForm({ ...form, heightIn: Number(e.target.value) })} />
            </div>
            <div>
              <label className="field-label" htmlFor="in-weight">Weight (lb)</label>
              <input id="in-weight" type="number" className="field num" value={form.weightLb} onChange={(e) => setForm({ ...form, weightLb: Number(e.target.value) })} />
            </div>
          </div>
          <div className="sm:col-span-2">
            <p className="field-label">Sex</p>
            <div className="flex gap-2">
              {(['f', 'm'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm({ ...form, sex: s })}
                  aria-pressed={form.sex === s}
                  className={`btn flex-1 ${form.sex === s ? 'btn-ink' : 'btn-ghost'}`}
                >
                  {s === 'f' ? 'Female' : 'Male'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <p className="kicker">Goal</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {GOALS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setForm({ ...form, goal: g.id })}
              aria-pressed={form.goal === g.id}
              className={`rounded-xl border-2 px-4 py-3 text-left transition ${
                form.goal === g.id ? 'border-volt-dark bg-volt-soft' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className="block text-[15px] font-extrabold">{g.label}</span>
              <span className="mt-0.5 block text-[12.5px] text-slate-600">{g.sub}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* ---- Screening ---- */}
      <Card className={blocked ? '!border-coral !border-2' : ''}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink text-volt">
            <Icon name="shield" className="h-4 w-4" />
          </span>
          <p className="kicker">Screening · any yes stops the program</p>
        </div>

        <ul className="mt-4 space-y-2">
          {SCREEN_QUESTIONS.map((q) => {
            const yes = !!screening[q.key];
            return (
              <li key={q.key} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5">
                <span className="min-w-0 flex-1 text-[13.5px] leading-snug">{q.text}</span>
                <div className="flex shrink-0 gap-1">
                  {[false, true].map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      onClick={() => {
                        setScreening((s) => ({ ...s, [q.key]: v }));
                        setGenerated(false);
                        setCleared(false);
                      }}
                      aria-pressed={yes === v}
                      className={`h-9 w-12 rounded-lg border-2 text-[12.5px] font-extrabold transition ${
                        yes === v
                          ? v
                            ? 'border-coral bg-coral text-white'
                            : 'border-ink bg-ink text-white'
                          : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      {v ? 'Yes' : 'No'}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>

        {flaggedKeys.length > 0 && (
          <div className="mt-4">
            {cleared ? (
              <Callout tone="good" icon="check">
                Clearance recorded. The flags stay on file.
              </Callout>
            ) : (
              <div className="rounded-xl border-2 border-coral bg-coral-soft p-4">
                <p className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wide text-coral-dark">
                  <Icon name="alert" className="h-4 w-4" />
                  Program generation blocked
                </p>
                <p className="mt-1.5 text-[14px] font-bold">
                  {flaggedKeys.length} answer{flaggedKeys.length > 1 ? 's' : ''} need medical clearance first.
                </p>
                <button type="button" onClick={() => setCleared(true)} className="btn-ink mt-3">
                  <Icon name="check" className="h-4 w-4" />
                  Record clearance
                </button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* ---- Logistics ---- */}
      <Card>
        <p className="kicker">Availability</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="field-label">Days per week</p>
            <div className="flex gap-2">
              {[2, 3, 4, 5].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setForm({ ...form, daysPerWeek: d });
                    setGenerated(false);
                  }}
                  aria-pressed={form.daysPerWeek === d}
                  className={`num h-11 flex-1 rounded-lg border-2 text-[15px] font-extrabold ${
                    form.daysPerWeek === d ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="field-label">Minutes, max</p>
            <div className="flex gap-2">
              {[30, 45, 60, 75].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setForm({ ...form, ceiling: m })}
                  aria-pressed={form.ceiling === m}
                  className={`num h-11 flex-1 rounded-lg border-2 text-[14px] font-extrabold ${
                    form.ceiling === m ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <p className="field-label">Equipment</p>
          <div className="flex flex-wrap gap-2">
            {ALL_EQUIPMENT.map((eq) => {
              const on = equipment.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  onClick={() => {
                    setEquipment((prev) => (on ? prev.filter((x) => x !== eq) : [...prev, eq]));
                    setGenerated(false);
                  }}
                  aria-pressed={on}
                  className={`rounded-full border-2 px-3.5 py-2 text-[13px] font-bold transition ${
                    on ? 'border-ink bg-ink text-volt' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {EQUIPMENT_LABEL[eq]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <p className="field-label">Anything that hurts</p>
          <div className="flex flex-wrap gap-2">
            {PAIN_OPTIONS.map((p) => {
              const on = pain.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPain((prev) => (on ? prev.filter((x) => x !== p) : [...prev, p]));
                    setGenerated(false);
                  }}
                  aria-pressed={on}
                  className={`rounded-full border-2 px-3.5 py-2 text-[13px] font-bold transition ${
                    on ? 'border-coral bg-coral text-white' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {PAIN_LABEL[p]}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* ---- Targets ---- */}
      <Card>
        <p className="kicker">Targets</p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {[
            { label: 'Maintenance', value: `${targets.maintenance}`, sub: 'kcal' },
            { label: 'Target', value: `${targets.target}`, sub: `kcal · ${goalMeta.rate} lb/wk` },
            { label: 'Protein', value: `${targets.protein} g`, sub: 'per day' },
          ].map((t) => (
            <div key={t.label} className="rounded-xl bg-slate-50 px-3.5 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{t.label}</p>
              <p className="num mt-1 text-[20px] font-extrabold leading-none">{t.value}</p>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">{t.sub}</p>
            </div>
          ))}
        </div>
        {targets.clamped ? (
          <Callout tone="warn" icon="shield">
            Raised to the {targets.floor} kcal floor.
          </Callout>
        ) : (
          <p className="mt-3 text-[12.5px] text-slate-500">Floor: {targets.floor} kcal.</p>
        )}
      </Card>

      {/* ---- Generate ---- */}
      {!generated ? (
        <button type="button" onClick={() => setGenerated(true)} disabled={!ready} className="btn-volt w-full">
          <Icon name="bolt" className="h-4 w-4" />
          Generate the first block
        </button>
      ) : blocked ? (
        <Callout tone="bad" icon="shield">
          Blocked on screening.
        </Callout>
      ) : (
        preview && (
          <div className="animate-pop space-y-4">
            <Card className="!border-2 !border-ink">
              <h2 className="text-[21px] font-extrabold tracking-[-0.02em]">{preview.block.name}</h2>
              <p className="num mt-1 text-[13px] font-semibold text-slate-500">
                {preview.block.weeks} weeks · {preview.block.daysPerWeek} days · deload week{' '}
                {preview.block.deloadWeek}
              </p>

              <ul className="mt-4 space-y-3">
                {preview.sessions.map((s, i) => (
                  <li key={i} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="chip bg-slate-100 text-slate-700">{s.dayLabel}</span>
                      <span className="text-[14.5px] font-extrabold">{s.focus}</span>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {s.exercises.map((ex, j) => {
                        const m = getExercise(ex.exerciseId);
                        const w = ex.sets.filter((x) => !x.isWarmup);
                        return (
                          <li key={j} className="flex items-baseline gap-2 text-[13px]">
                            <span className="min-w-0 flex-1 truncate font-semibold">{m.name}</span>
                            {ex.originalExerciseId && (
                              <span className="chip bg-teal/15 text-teal-dark">swapped</span>
                            )}
                            <span className="num shrink-0 font-bold text-slate-600">
                              {w.length} × {w[0]?.targetReps}
                              {w[0]?.load ? ` @ ${w[0].load} lb` : ''}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            </Card>

            {added ? (
              <Callout tone="good" icon="check">
                <strong>{preview.draftClient.name} is on the roster.</strong>
              </Callout>
            ) : (
              <button type="button" onClick={save} disabled={saving} className="btn-ink w-full">
                {saving ? 'Assigning…' : 'Assign and add to roster'}
                {!saving && <Icon name="arrow" className="h-4 w-4" />}
              </button>
            )}
          </div>
        )
      )}

    </div>
  );
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'NC'
  );
}
