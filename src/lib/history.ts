import { CLIENTS, CLIENT_SIM } from '../data/clients';
import { getExercise } from '../data/exercises';
import { EXPERIENCE_FACTOR, STRENGTH_RATIOS, pickBlock, type BlockTemplate } from '../data/program';
import { findSubstitutions, loadFor, roundToIncrement, scoreReadiness, warmupSets } from './training';
import type { Client, LoggedSet, Measurement, Readiness, Session, SessionExercise } from './types';

/* ---------------- deterministic randomness ---------------- */

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, and stable across reloads so charts never jitter. */
function rng(seed: string) {
  let a = hash(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- dates ---------------- */

export const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }): string {
  return parseIso(s).toLocaleDateString('en-US', opts);
}

/** Monday of the current week. Blocks always start on a Monday. */
function mondayOfThisWeek(): Date {
  const dow = TODAY.getDay(); // 0 Sun … 6 Sat
  return addDays(TODAY, dow === 0 ? -6 : 1 - dow);
}

const DAY_OFFSETS: Record<number, number[]> = {
  3: [0, 2, 4], // Mon Wed Fri
  4: [0, 1, 3, 4], // Mon Tue Thu Fri
  5: [0, 1, 2, 4],
};

/** Monday = 0 … Saturday = 5. Sunday is always closed. */
function todayOffset(): number {
  const dow = TODAY.getDay();
  return dow === 0 ? 5 : dow - 1;
}

/**
 * Rotates a training split so one of its days always lands on today.
 *
 * Without this, opening the demo on a rest day shows an empty Today and an empty
 * logger — technically correct, useless as a demonstration. The rotation is
 * deterministic, so the whole block stays internally consistent.
 */
function alignToToday(offsets: number[]): number[] {
  const target = todayOffset();
  if (offsets.includes(target)) return offsets;
  const nearest = offsets.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  const shift = target - nearest;
  return [...new Set(offsets.map((o) => ((o + shift) % 6 + 6) % 6))].sort((a, b) => a - b);
}

/* ---------------- starting strength ---------------- */

function startingE1rm(client: Client, exerciseId: string): number {
  const ratio = STRENGTH_RATIOS[exerciseId] ?? 0.4;
  if (ratio === 0) return 0; // bodyweight movement
  const sexFactor = client.sex === 'f' ? 0.72 : 1;
  const raw = client.startWeightLb * ratio * EXPERIENCE_FACTOR[client.experience] * sexFactor;
  return Math.round(raw / 5) * 5;
}

/** Weekly strength gain, before any stall. Newer lifters move faster. */
const WEEKLY_GAIN = { beginner: 0.024, intermediate: 0.014, advanced: 0.007 } as const;

export function projectedE1rm(client: Client, exerciseId: string, week: number): number {
  const sim = CLIENT_SIM[client.id];
  const start = startingE1rm(client, exerciseId);
  if (start === 0) return 0;
  const stalled = sim?.stalled.includes(exerciseId);
  const effectiveWeek = stalled ? Math.min(week, 2) : week;
  return Math.round(start * (1 + WEEKLY_GAIN[client.experience] * (effectiveWeek - 1)));
}

/* ---------------- session building ---------------- */

export interface BuiltSession extends Session {
  blockName: string;
}

/**
 * Builds one session from the block template for a given week, applying:
 * equipment substitution, pain-flag substitution, the week's projected loads,
 * the readiness load factor, and the deload week's reduced volume.
 */
export function buildSession(
  client: Client,
  block: BlockTemplate,
  week: number,
  dayIndex: number,
  date: string,
  loadFactor = 1,
): BuiltSession {
  const day = block.days[dayIndex % block.days.length];
  const isDeload = week === block.deloadWeek;

  const exercises: SessionExercise[] = day.slots.map((slot) => {
    // Substitute when the client lacks the equipment or the movement hits a flagged joint.
    let exerciseId = slot.exerciseId;
    let originalExerciseId: string | undefined;
    const wanted = getExercise(slot.exerciseId);
    const missingKit = !wanted.equipment.every((eq) => client.equipment.includes(eq));
    const aggravates = wanted.stressOn.some((j) => client.painFlags.includes(j));
    if (missingKit || aggravates) {
      const alt = findSubstitutions(slot.exerciseId, client, 1)[0];
      if (alt) {
        originalExerciseId = slot.exerciseId;
        exerciseId = alt.exercise.id;
      }
    }

    const ex = getExercise(exerciseId);
    const est = projectedE1rm(client, exerciseId, week);
    const baseLoad =
      est > 0
        ? loadFor(est, slot.reps, slot.rpe, ex.increment)
        : roundToIncrement(client.startWeightLb * slot.intensity, ex.increment);

    const deloadFactor = isDeload ? 0.85 : 1;
    const working = est > 0 ? roundToIncrement(baseLoad * loadFactor * deloadFactor, ex.increment) : 0;
    const setCount = isDeload ? Math.max(2, slot.sets - 1) : slot.sets;

    const sets = [
      ...(est > 0 && slot.restSeconds >= 150 ? warmupSets(working, ex.increment) : []),
      ...Array.from({ length: setCount }, () => ({
        targetReps: slot.reps,
        repRangeTop: slot.repRangeTop,
        targetRpe: isDeload ? slot.rpe - 2 : slot.rpe,
        load: working,
      })),
    ];

    return {
      exerciseId,
      originalExerciseId,
      sets,
      restSeconds: slot.restSeconds,
      note: originalExerciseId
        ? aggravates
          ? `Swapped from ${getExercise(originalExerciseId).name} — easier on your ${wanted.stressOn.find((j) => client.painFlags.includes(j))}`
          : `Swapped from ${getExercise(originalExerciseId).name} — you do not have ${wanted.equipment.join(' + ')}`
        : slot.note,
      logged: [],
    };
  });

  return {
    id: `ses_${client.id}_${date}_${dayIndex}`,
    clientId: client.id,
    date,
    week,
    dayLabel: day.dayLabel,
    focus: isDeload ? `${day.focus} (deload)` : day.focus,
    status: 'upcoming',
    exercises,
    loadFactor,
    isDeload,
    blockName: block.name,
    durationMinutes: undefined,
  };
}

/** Fills in plausible logged sets for a completed session. */
function logSession(session: BuiltSession, client: Client): BuiltSession {
  const sim = CLIENT_SIM[client.id];
  const r = rng(`${session.id}|log`);
  const exercises = session.exercises.map((ex) => {
    const logged: LoggedSet[] = ex.sets
      .filter((s) => !s.isWarmup)
      .map((s, i) => {
        // Kept low on purpose: heavy rep noise swamps a real ~1%/week strength
        // trend and turns every estimated-1RM chart into a scribble. A missed
        // rep costs ~5% of estimated 1RM, so this stays rare and never large.
        const missChance = client.experience === 'beginner' ? 0.1 : 0.05;
        const shortfall = r() < missChance ? 1 : 0;
        const reps = Math.max(1, s.targetReps - shortfall + (r() < 0.18 ? 1 : 0));
        const rpe = Math.min(
          10,
          Math.max(5, s.targetRpe + (sim?.rpeDrift ?? 0) + i * 0.3 + (r() < 0.4 ? 0.5 : 0)),
        );
        return {
          reps,
          load: s.load,
          rpe: Math.round(rpe * 2) / 2,
          completedAt: `${session.date}T${String(17 + Math.floor(i / 3)).padStart(2, '0')}:${String(10 + i * 4).padStart(2, '0')}:00`,
        };
      });
    return { ...ex, logged };
  });
  return {
    ...session,
    exercises,
    status: 'complete',
    durationMinutes: 38 + Math.round(r() * 22),
  };
}

/* ---------------- full history ---------------- */

export interface ClientHistory {
  client: Client;
  block: BlockTemplate;
  sessions: BuiltSession[];
  readiness: Readiness[];
  checkIns: { date: string; weightLb: number; waistIn?: number; notes?: string }[];
  /** Quarterly measurement days: tape, scale, stopwatch, pulse. */
  measurements: Measurement[];
}

export function buildHistory(client: Client): ClientHistory {
  const sim = CLIENT_SIM[client.id];
  const block = pickBlock(client.daysPerWeek, client.goal);
  const weeksElapsed = sim?.weeksElapsed ?? 0;
  const offsets = alignToToday(DAY_OFFSETS[block.daysPerWeek] ?? DAY_OFFSETS[3]);
  const monday = mondayOfThisWeek();
  const blockStart = addDays(monday, -(weeksElapsed - 1) * 7);
  const r = rng(`${client.id}|history`);

  const sessions: BuiltSession[] = [];

  // Two extra weeks are generated forward so the program tab has a future.
  for (let week = 1; week <= Math.max(weeksElapsed + 2, 2); week++) {
    offsets.forEach((offset, dayIndex) => {
      const date = iso(addDays(blockStart, (week - 1) * 7 + offset));
      const delta = daysBetween(iso(TODAY), date);
      if (week > block.weeks) return;

      const built = buildSession(client, block, week, dayIndex, date, 1);

      if (delta > 0) {
        sessions.push(built);
        return;
      }

      const forcedGap = sim?.lastLoggedDaysAgo;
      const insideForcedGap = forcedGap !== undefined && -delta < forcedGap;
      const weekAdherence = Math.max(
        0.15,
        Math.min(1, (sim?.adherence ?? 0) + (sim?.adherenceDrift ?? 0) * (week - 1)),
      );
      const attended = !insideForcedGap && r() < weekAdherence;

      if (!attended) {
        sessions.push({ ...built, status: delta === 0 ? 'upcoming' : 'missed' });
        return;
      }
      if (delta === 0) {
        // Today's session stays open at prescribed loads. The readiness check-in
        // is what applies a load factor, so it must not be pre-applied here.
        sessions.push(built);
        return;
      }
      sessions.push(logSession(built, client));
    });
  }

  // Readiness log for the last 35 days.
  const readiness: Readiness[] = [];
  for (let i = 35; i >= 0; i--) {
    const date = iso(addDays(TODAY, -i));
    const rr = rng(`${client.id}|${date}|rd`);
    const sleepHours = Math.round((5.4 + rr() * 3) * 10) / 10;
    const input = {
      sleepHours,
      sleepQuality: 2 + Math.round(rr() * 3),
      soreness: 1 + Math.round(rr() * 3 + (sim?.rpeDrift ?? 0)),
      energy: 2 + Math.round(rr() * 3),
      stress: 1 + Math.round(rr() * 3),
    };
    const { score, loadFactor } = scoreReadiness(input);
    readiness.push({ date, ...input, score, loadFactor });
  }

  // Weekly check-ins with realistic daily scale noise.
  const checkIns: ClientHistory['checkIns'] = [];
  // Check-ins predate the current block — they started when the client joined.
  const weeksOfCheckins = Math.min(14, Math.max(weeksElapsed, Math.floor(client.joinedDaysAgo / 7)));
  for (let w = weeksOfCheckins; w >= 0; w--) {
    const date = iso(addDays(monday, -w * 7));
    const rr = rng(`${client.id}|${date}|ci`);
    const elapsedWeeks = weeksOfCheckins - w;
    const weight = client.startWeightLb + client.targetRateLb * elapsedWeeks + (rr() - 0.5) * 2.6;
    checkIns.push({
      date,
      weightLb: Math.round(weight * 10) / 10,
      waistIn: Math.round((client.heightIn * 0.48 + client.targetRateLb * elapsedWeeks * 0.25) * 10) / 10,
      notes: rr() > 0.7 ? 'Felt strong this week, sleep was better.' : undefined,
    });
  }

  /* Measurement days. Anchored to five evenly spaced check-ins so every
   * measurement has a real scale weight behind it rather than a clamped one.
   * BALANCE_BIAS gives one client a genuine left/right gap for the coach view. */
  const measurements: Measurement[] = [];
  const baseBalance = client.age < 40 ? 44 : client.age < 50 ? 34 : 26;
  const bias = BALANCE_BIAS[client.id] ?? 1;
  const anchorCount = Math.min(5, checkIns.length);
  for (let i = 0; i < anchorCount; i++) {
    const ci = checkIns[Math.round((i * (checkIns.length - 1)) / Math.max(1, anchorCount - 1))];
    const rr = rng(`${client.id}|${ci.date}|ms`);
    const trained = (sim?.adherence ?? 0) > 0.6;
    const gain = trained ? i : 0;
    const waistIn = ci.waistIn ?? client.heightIn * 0.48;
    const balance = baseBalance + gain * 2.4;
    measurements.push({
      date: ci.date,
      weightLb: ci.weightLb,
      neckIn: Math.round(((client.sex === 'm' ? 15.4 : 12.9) + (rr() - 0.5) * 0.2) * 10) / 10,
      waistIn,
      hipIn: client.sex === 'f' ? Math.round(waistIn * 1.24 * 10) / 10 : undefined,
      balanceLSec: Math.round(balance + (rr() - 0.5) * 3),
      balanceRSec: Math.round((balance + (rr() - 0.5) * 3) * bias),
      restingHr: Math.round(70 - gain * 1.8 + (rr() - 0.5) * 3),
    });
  }

  return { client, block, sessions, readiness, checkIns, measurements };
}

/**
 * A deliberate left/right balance gap for one client, so the asymmetry alert
 * has something real to fire on in the demo.
 */
const BALANCE_BIAS: Record<string, number> = {
  clt_dev: 0.74,
};

export function buildAllHistories(): Record<string, ClientHistory> {
  const out: Record<string, ClientHistory> = {};
  for (const c of CLIENTS) out[c.id] = buildHistory(c);
  return out;
}
