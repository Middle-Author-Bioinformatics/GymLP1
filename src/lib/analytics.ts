import { CLIENT_SIM } from '../data/clients';
import { getExercise } from '../data/exercises';
import { daysBetween, iso, parseIso, TODAY, type ClientHistory } from './history';
import { backCalculatedTdee, e1rm } from './training';
import type { ClientAnalytics, Muscle, RiskFactor, Session } from './types';

const KEY_LIFTS = ['back-squat', 'bench-press', 'deadlift', 'overhead-press', 'romanian-deadlift', 'leg-press', 'db-bench'];

/** Centered-ish trailing mean. Raw daily weight makes people quit; the trend does not. */
export function rollingMean(points: { date: string; value: number }[], window = 7): { date: string; raw: number; smoothed: number }[] {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1);
    const mean = slice.reduce((s, x) => s + x.value, 0) / slice.length;
    return { date: p.date, raw: p.value, smoothed: Math.round(mean * 10) / 10 };
  });
}

/** Least-squares slope, returned per week. */
function weeklySlope(points: { date: string; value: number }[]): number {
  if (points.length < 3) return 0;
  const t0 = parseIso(points[0].date).getTime();
  const xs = points.map((p) => (parseIso(p.date).getTime() - t0) / 86400000);
  const ys = points.map((p) => p.value);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((s, x, i) => s + (x - meanX) * (ys[i] - meanY), 0);
  const den = xs.reduce((s, x) => s + (x - meanX) ** 2, 0);
  if (den === 0) return 0;
  return (num / den) * 7;
}

function isoWeekLabel(date: string): string {
  const d = parseIso(date);
  return `${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}`;
}

export function computeAnalytics(history: ClientHistory): ClientAnalytics {
  const { client, sessions, checkIns, block } = history;
  const sim = CLIENT_SIM[client.id];
  const today = iso(TODAY);

  const past = sessions.filter((s) => daysBetween(s.date, today) > 0);
  const recent = past.filter((s) => daysBetween(s.date, today) <= 28);
  const logged = recent.filter((s) => s.status === 'complete');
  const priorWindow = past.filter((s) => {
    const d = daysBetween(s.date, today);
    return d > 28 && d <= 56;
  });

  const adherence4wk = recent.length ? logged.length / recent.length : 0;
  const priorAdherence = priorWindow.length
    ? priorWindow.filter((s) => s.status === 'complete').length / priorWindow.length
    : adherence4wk;

  const completedAll = past.filter((s) => s.status === 'complete').sort((a, b) => b.date.localeCompare(a.date));
  const lastLoggedDaysAgo = completedAll.length ? daysBetween(completedAll[0].date, today) : null;

  /* ---- weight trend ---- */
  const weightPoints = checkIns.map((c) => ({ date: c.date, value: c.weightLb }));
  const weightTrend = rollingMean(weightPoints, 4);
  const weeklyRateLb = Math.round(weeklySlope(weightPoints.slice(-8)) * 10) / 10;
  const estimatedTdee = sim?.intakeAvg ? backCalculatedTdee(sim.intakeAvg, weeklyRateLb) : null;

  /* ---- tonnage by week ---- */
  const tonnageMap = new Map<string, number>();
  for (const s of completedAll) {
    const weekKey = `W${s.week}`;
    const t = s.exercises.reduce((sum, ex) => sum + ex.logged.reduce((x, set) => x + set.reps * set.load, 0), 0);
    tonnageMap.set(weekKey, (tonnageMap.get(weekKey) ?? 0) + t);
  }
  const tonnageByWeek = [...tonnageMap.entries()]
    .sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))
    .map(([week, tonnage]) => ({ week, tonnage: Math.round(tonnage) }));

  /* ---- weekly volume by muscle (hard sets, last 7 days) ---- */
  const volMap = new Map<Muscle, number>();
  for (const s of completedAll.filter((x) => daysBetween(x.date, today) <= 7)) {
    for (const ex of s.exercises) {
      const meta = getExercise(ex.exerciseId);
      const hardSets = ex.logged.filter((l) => l.rpe >= 7).length;
      volMap.set(meta.primary, (volMap.get(meta.primary) ?? 0) + hardSets);
      for (const sec of meta.secondary) volMap.set(sec, (volMap.get(sec) ?? 0) + hardSets * 0.5);
    }
  }
  const volumeByMuscle = [...volMap.entries()]
    .map(([muscle, sets]) => ({ muscle, sets: Math.round(sets * 10) / 10 }))
    .sort((a, b) => b.sets - a.sets);

  /* ---- estimated 1RM series per key lift ----
   * Reduced to the best set of each training week. Per-session points are noisy
   * enough that a real upward trend looks like a scribble. */
  const e1rmByWeek = new Map<string, Map<number, { date: string; value: number }>>();
  for (const s of [...completedAll].reverse()) {
    for (const ex of s.exercises) {
      if (!KEY_LIFTS.includes(ex.exerciseId) || ex.logged.length === 0) continue;
      const best = Math.max(...ex.logged.map((l) => e1rm(l.load, l.reps, l.rpe)));
      const perLift = e1rmByWeek.get(ex.exerciseId) ?? new Map();
      const existing = perLift.get(s.week);
      if (!existing || best > existing.value) perLift.set(s.week, { date: s.date, value: best });
      e1rmByWeek.set(ex.exerciseId, perLift);
    }
  }
  const e1rmSeries: Record<string, { date: string; value: number }[]> = {};
  for (const [exerciseId, perLift] of e1rmByWeek) {
    e1rmSeries[exerciseId] = [...perLift.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);
  }

  const prs = Object.entries(e1rmSeries).map(([exerciseId, series]) => {
    const top = series.reduce((a, b) => (b.value > a.value ? b : a));
    return { exerciseId, value: top.value, date: top.date };
  });

  /* ---- plateau detection: no e1RM improvement over 3+ weeks ---- */
  const plateaus: { exerciseId: string; weeks: number }[] = [];
  for (const [exerciseId, series] of Object.entries(e1rmSeries)) {
    if (series.length < 3) continue;
    const peak = Math.max(...series.map((p) => p.value));
    const peakIndex = series.findIndex((p) => p.value === peak);
    const weeksSincePeak = series.length - 1 - peakIndex;
    // Three weeks without a new weekly best. Two weeks is week-to-week noise.
    if (weeksSincePeak >= 3) plateaus.push({ exerciseId, weeks: weeksSincePeak });
  }

  /* ---- deload signal: RPE climbing while loads are not ---- */
  const rpeOf = (list: Session[]) => {
    const all = list.flatMap((s) => s.exercises.flatMap((ex) => ex.logged.map((l) => l.rpe)));
    return all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0;
  };
  const recentRpe = rpeOf(completedAll.filter((s) => daysBetween(s.date, today) <= 14));
  const olderRpe = rpeOf(completedAll.filter((s) => {
    const d = daysBetween(s.date, today);
    return d > 14 && d <= 35;
  }));
  const needsDeload = recentRpe >= 8.6 || (olderRpe > 0 && recentRpe - olderRpe >= 0.6 && plateaus.length > 0);

  /* ---- at-risk score ----
   * Additive, capped, and fully itemised. Every point that lands on a client
   * carries a label and a number so the coach can audit the total instead of
   * trusting it. RISK_RULES below is the same rule book, published in the UI. */
  const churnFactors: RiskFactor[] = [];
  const add = (label: string, points: number, detail: string) => churnFactors.push({ label, points, detail });

  if (lastLoggedDaysAgo === null) {
    add('Never logged', 40, 'No completed session on record');
  } else if (lastLoggedDaysAgo >= 10) {
    add('Gone quiet', 45, `No session logged in ${lastLoggedDaysAgo} days`);
  } else if (lastLoggedDaysAgo >= 6) {
    add('Slowing down', 25, `Quiet for ${lastLoggedDaysAgo} days`);
  }
  if (adherence4wk < 0.5) {
    add('Adherence under 50%', 30, `${Math.round(adherence4wk * 100)}% of planned sessions over four weeks`);
  } else if (adherence4wk < 0.7) {
    add('Adherence under 70%', 15, `${Math.round(adherence4wk * 100)}% of planned sessions over four weeks`);
  }
  const adherenceTrend = Math.round((adherence4wk - priorAdherence) * 100);
  if (adherenceTrend <= -15) {
    add('Falling off', 15, `Down ${Math.abs(adherenceTrend)} points versus the prior month`);
  }
  if (client.joinedDaysAgo < 30 && adherence4wk < 0.8) {
    add('New and wobbling', 10, 'Inside the first 30 days, when the habit is not built yet');
  }
  const churnRisk = Math.min(99, churnFactors.reduce((sum, f) => sum + f.points, 0));
  const churnReasons = churnFactors.map((f) => f.detail);

  /* ---- streak: consecutive finished weeks at or above target ----
   * Counted backwards from the most recent complete week. The current week is
   * excluded because it is not over yet, and a streak that can be lost by
   * Wednesday is a punishment, not a reward. */
  let weekStreak = 0;
  const weeksElapsed = sim?.weeksElapsed ?? 0;
  for (let w = weeksElapsed - 1; w >= 1; w--) {
    const inWeek = past.filter((x) => x.week === w);
    if (inWeek.length === 0) break;
    const done = inWeek.filter((x) => x.status === 'complete').length;
    // Hitting three of four counts. Perfection is not the bar.
    if (done >= Math.max(1, Math.ceil(inWeek.length * 0.75))) weekStreak++;
    else break;
  }

  const blockWeeksRemaining = Math.max(0, block.weeks - (sim?.weeksElapsed ?? 0));

  return {
    adherence4wk,
    adherenceTrend,
    sessionsLogged: logged.length,
    sessionsPlanned: recent.length,
    lastLoggedDaysAgo,
    weightTrend,
    weeklyRateLb,
    estimatedTdee,
    tonnageByWeek,
    volumeByMuscle,
    recentAvgRpe: Math.round(recentRpe * 10) / 10,
    e1rm: e1rmSeries,
    prs,
    churnRisk,
    churnReasons,
    churnFactors,
    weekStreak,
    plateaus,
    needsDeload,
    blockWeeksRemaining,
  };
}

/** Volume landmarks for a general-population lifter, weekly hard sets. */
export const VOLUME_TARGET: Record<Muscle, { min: number; max: number }> = {
  quads: { min: 8, max: 18 },
  hamstrings: { min: 6, max: 16 },
  glutes: { min: 6, max: 16 },
  chest: { min: 8, max: 18 },
  back: { min: 10, max: 22 },
  shoulders: { min: 6, max: 16 },
  biceps: { min: 5, max: 14 },
  triceps: { min: 5, max: 14 },
  core: { min: 4, max: 12 },
  calves: { min: 4, max: 12 },
};

export const MUSCLE_LABEL: Record<Muscle, string> = {
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Core',
  calves: 'Calves',
};

export { isoWeekLabel };

/**
 * The at-risk rule book, published so the coach view can show it verbatim.
 * Points are additive and capped at 99. These thresholds are a starting
 * position, not a finding — they are meant to be tuned against real
 * cancellations once there are any.
 */
export const RISK_RULES: { label: string; trigger: string; points: number }[] = [
  { label: 'Never logged', trigger: 'No completed session on record', points: 40 },
  { label: 'Gone quiet', trigger: '10+ days since the last logged session', points: 45 },
  { label: 'Slowing down', trigger: '6–9 days since the last logged session', points: 25 },
  { label: 'Adherence under 50%', trigger: 'Under half of planned sessions in four weeks', points: 30 },
  { label: 'Adherence under 70%', trigger: '50–69% of planned sessions in four weeks', points: 15 },
  { label: 'Falling off', trigger: 'Adherence down 15+ points versus the prior month', points: 15 },
  { label: 'New and wobbling', trigger: 'Under 30 days on the roster and below 80% adherence', points: 10 },
];

/** Where the score turns into a coach action. */
export const RISK_BANDS = [
  { min: 70, label: 'Act today', tone: 'flag' as const },
  { min: 45, label: 'Watch this week', tone: 'watch' as const },
  { min: 1, label: 'Steady', tone: 'ok' as const },
  { min: 0, label: 'No signal', tone: 'good' as const },
];

export function riskBand(risk: number) {
  return RISK_BANDS.find((b) => risk >= b.min) ?? RISK_BANDS[RISK_BANDS.length - 1];
}
