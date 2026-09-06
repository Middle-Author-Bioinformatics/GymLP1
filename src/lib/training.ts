import { EXERCISES, getExercise } from '../data/exercises';
import type {
  Client,
  Exercise,
  LoggedSet,
  MovementPattern,
  PlannedSet,

  Session,
} from './types';

/* ------------------------------------------------------------------ *
 * Load math
 * ------------------------------------------------------------------ */

/**
 * Estimated 1RM. Epley is the standard for reps in the 1–10 range and is what
 * every lifter's spreadsheet already uses, so the numbers look familiar.
 * RPE is folded in as reps-in-reserve: a set at RPE 8 had ~2 reps left.
 */
export function e1rm(load: number, reps: number, rpe = 10): number {
  const rir = Math.max(0, 10 - rpe);
  const effectiveReps = reps + rir;
  if (effectiveReps <= 1) return load;
  return Math.round(load * (1 + effectiveReps / 30));
}

/** Load for a target rep count at a target RPE, given an estimated 1RM. */
export function loadFor(estimated1rm: number, reps: number, rpe: number, increment: number): number {
  const rir = Math.max(0, 10 - rpe);
  const effectiveReps = reps + rir;
  const raw = estimated1rm / (1 + effectiveReps / 30);
  return roundToIncrement(raw, increment);
}

export function roundToIncrement(load: number, increment: number): number {
  return Math.max(increment, Math.round(load / increment) * increment);
}

/** Plate math for a barbell, heaviest first. Assumes a 45 lb bar. */
export function platesFor(totalLoad: number, barWeight = 45): number[] {
  let perSide = (totalLoad - barWeight) / 2;
  if (perSide <= 0) return [];
  const plates: number[] = [];
  for (const p of [45, 35, 25, 10, 5, 2.5]) {
    while (perSide >= p - 0.01) {
      plates.push(p);
      perSide -= p;
    }
  }
  return plates;
}

/** Warmup ramp: three ascending sets that do not eat into the working sets. */
export function warmupSets(workingLoad: number, increment: number): PlannedSet[] {
  return [
    { targetReps: 8, repRangeTop: 8, targetRpe: 4, load: roundToIncrement(workingLoad * 0.45, increment), isWarmup: true },
    { targetReps: 5, repRangeTop: 5, targetRpe: 5, load: roundToIncrement(workingLoad * 0.65, increment), isWarmup: true },
    { targetReps: 3, repRangeTop: 3, targetRpe: 6, load: roundToIncrement(workingLoad * 0.82, increment), isWarmup: true },
  ];
}

/* ------------------------------------------------------------------ *
 * Readiness
 * ------------------------------------------------------------------ */

export interface ReadinessInput {
  sleepHours: number;
  sleepQuality: number;
  soreness: number;
  energy: number;
  stress: number;
}

/**
 * Readiness score, 0–100.
 *
 * Three taps plus a sleep number gets most of the signal an HRV strap would,
 * at zero integration cost. Weights: sleep duration 30%, sleep quality 20%,
 * energy 20%, soreness 20%, stress 10%.
 *
 * MIRRORED IN infrastructure/src/readiness.mjs — change both.
 */
export function scoreReadiness(input: ReadinessInput): { score: number; loadFactor: number; note: string } {
  const sleepDuration = clamp((input.sleepHours - 4) / 4, 0, 1); // 4h → 0, 8h+ → 1
  const quality = (input.sleepQuality - 1) / 4;
  const energy = (input.energy - 1) / 4;
  const soreness = 1 - (input.soreness - 1) / 4; // high soreness lowers readiness
  const stress = 1 - (input.stress - 1) / 4;

  const score = Math.round(
    (sleepDuration * 0.3 + quality * 0.2 + energy * 0.2 + soreness * 0.2 + stress * 0.1) * 100,
  );

  let loadFactor = 1;
  let note = 'Full prescribed loads today.';
  if (score < 35) {
    loadFactor = 0.9;
    note = 'Top sets cut 10% and the last accessory dropped. Showing up is the win today.';
  } else if (score < 50) {
    loadFactor = 0.94;
    note = 'Top sets cut 6%. Stop one rep shy of your target RPE.';
  } else if (score < 65) {
    loadFactor = 0.97;
    note = 'Slight cut to the top sets. Everything else stands.';
  } else if (score >= 85) {
    loadFactor = 1.03;
    note = 'Green light — loads nudged up 3%. Go get a rep PR if it is there.';
  }

  return { score, loadFactor, note };
}

export function readinessLabel(score: number): { label: string; tone: 'good' | 'ok' | 'low' } {
  if (score >= 75) return { label: 'Primed', tone: 'good' };
  if (score >= 55) return { label: 'Ready', tone: 'ok' };
  if (score >= 38) return { label: 'Run it back easy', tone: 'ok' };
  return { label: 'Recovery day', tone: 'low' };
}

/* ------------------------------------------------------------------ *
 * Progression
 * ------------------------------------------------------------------ */

export interface ProgressionResult {
  nextLoad: number;
  nextReps: number;
  action: 'add-load' | 'add-reps' | 'hold' | 'deload';
  reason: string;
}

/**
 * Double progression with an RPE gate.
 *
 * Hit the top of the rep range under the target RPE → add load and reset reps.
 * Hit the range but it was a grind → hold and let it get easier.
 * Missed the range twice → back off 10%.
 */
export function nextPrescription(
  exercise: Exercise,
  lastSets: LoggedSet[],
  target: { reps: number; rpe: number; repRangeTop: number },
  consecutiveMisses = 0,
): ProgressionResult {
  if (lastSets.length === 0) {
    return { nextLoad: 0, nextReps: target.reps, action: 'hold', reason: 'No history yet' };
  }
  const best = lastSets.reduce((a, b) => (b.reps * b.load > a.reps * a.load ? b : a));
  const avgRpe = lastSets.reduce((s, x) => s + x.rpe, 0) / lastSets.length;

  if (consecutiveMisses >= 2) {
    return {
      nextLoad: roundToIncrement(best.load * 0.9, exercise.increment),
      nextReps: target.reps,
      action: 'deload',
      reason: 'Two sessions short of the rep target — backing off 10% to rebuild',
    };
  }
  if (best.reps >= target.repRangeTop && avgRpe <= target.rpe) {
    return {
      nextLoad: best.load + exercise.increment,
      nextReps: target.reps,
      action: 'add-load',
      reason: `Hit ${best.reps} at RPE ${avgRpe.toFixed(1)} — earned the jump`,
    };
  }
  if (best.reps >= target.repRangeTop) {
    return {
      nextLoad: best.load,
      nextReps: target.repRangeTop,
      action: 'hold',
      reason: `Reps are there but RPE ${avgRpe.toFixed(1)} is high — same load until it settles`,
    };
  }
  return {
    nextLoad: best.load,
    nextReps: Math.min(target.repRangeTop, best.reps + 1),
    action: 'add-reps',
    reason: `Chase ${best.reps + 1} reps at the same load`,
  };
}

/* ------------------------------------------------------------------ *
 * Substitution
 * ------------------------------------------------------------------ */

export interface SubstitutionOption {
  exercise: Exercise;
  score: number;
  why: string;
}

/**
 * The most-used feature in any real training app: the rack is taken, the
 * shoulder is cranky, or they are in a hotel gym. Same pattern, same primary
 * muscle, filtered to what they actually have and what does not hurt.
 */
export function findSubstitutions(
  exerciseId: string,
  client: Pick<Client, 'equipment' | 'painFlags'>,
  limit = 4,
): SubstitutionOption[] {
  const target = getExercise(exerciseId);
  return EXERCISES.filter((e) => e.id !== target.id)
    .map((e) => {
      const hasEquipment = e.equipment.every((eq) => client.equipment.includes(eq));
      const aggravates = e.stressOn.some((j) => client.painFlags.includes(j));
      let score = 0;
      const why: string[] = [];
      if (e.pattern === target.pattern) {
        score += 50;
        why.push('same movement pattern');
      }
      if (e.primary === target.primary) {
        score += 30;
        why.push(`still trains ${e.primary}`);
      }
      if (hasEquipment) score += 15;
      else score -= 40;
      if (aggravates) score -= 45;
      else if (target.stressOn.some((j) => client.painFlags.includes(j))) {
        score += 20;
        why.push('easier on the joint you flagged');
      }
      return { exercise: e, score, why: why.join(', ') || 'similar stimulus' };
    })
    .filter((o) => o.score > 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function patternLabel(p: MovementPattern): string {
  return p
    .split('-')
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join(' ');
}

/* ------------------------------------------------------------------ *
 * Nutrition targets
 * ------------------------------------------------------------------ */

/** Mifflin-St Jeor, imperial in / lb, activity multiplier applied by caller. */
export function bmr(weightLb: number, heightIn: number, age: number, sex: 'm' | 'f'): number {
  const kg = weightLb * 0.4536;
  const cm = heightIn * 2.54;
  const base = 10 * kg + 6.25 * cm - 5 * age;
  return Math.round(sex === 'm' ? base + 5 : base - 161);
}

/**
 * Back-calculated expenditure. Compare what they actually ate against what the
 * scale actually did — 3,500 kcal per lb. This beats any equation because it
 * uses their real data, and it is just arithmetic on two time series.
 */
export function backCalculatedTdee(
  avgIntake: number,
  weeklyRateLb: number,
): number {
  const dailyDelta = (weeklyRateLb * 3500) / 7;
  return Math.round(avgIntake - dailyDelta);
}

/**
 * Hard floors. An automated calorie target that will happily prescribe 1,100
 * kcal is a liability, not a feature.
 */
export function safeCalorieTarget(tdee: number, goalRateLb: number, weightLb: number, sex: 'm' | 'f'): {
  target: number;
  clamped: boolean;
  floor: number;
} {
  const floor = Math.max(sex === 'm' ? 1500 : 1200, Math.round(weightLb * 8));
  const raw = Math.round(tdee + (goalRateLb * 3500) / 7);
  const target = Math.max(floor, raw);
  return { target, clamped: target !== raw, floor };
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ------------------------------------------------------------------ *
 * Session helpers
 * ------------------------------------------------------------------ */

export function sessionTonnage(session: Session): number {
  return session.exercises.reduce(
    (total, ex) => total + ex.logged.reduce((s, set) => s + set.reps * set.load, 0),
    0,
  );
}

export function sessionWorkingSetCount(session: Session): number {
  return session.exercises.reduce((n, ex) => n + ex.sets.filter((s) => !s.isWarmup).length, 0);
}

export function estimatedMinutes(session: Session): number {
  return Math.round(
    session.exercises.reduce((m, ex) => {
      const sets = ex.sets.length;
      return m + (sets * (ex.restSeconds + 45)) / 60;
    }, 0),
  );
}
