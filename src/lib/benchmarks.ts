/**
 * Benchmarks — the numbers that are not lifts.
 *
 * Everything here is derived from one quarterly `Measurement` record: a scale,
 * a tape measure, a stopwatch, and a pulse. No hardware, no wearable, no
 * subscription. That constraint is deliberate — a benchmark a client cannot
 * collect at home is a benchmark that stops getting collected.
 *
 * Sources for every band and formula are attached to the metric itself and
 * surfaced in the UI, because an unsourced category label is just an opinion.
 */

import type { Client, Measurement } from './types';

export interface Source {
  name: string;
  url: string;
}

export type BandTone = 'good' | 'ok' | 'watch' | 'flag';

export interface Band {
  label: string;
  tone: BandTone;
}

export interface BenchmarkMetric {
  id: string;
  label: string;
  unit: string;
  /** Short line explaining how the client collects it. */
  how: string;
  decimals: number;
  /** Which direction counts as improvement, for delta colouring. */
  better: 'up' | 'down';
  value: (client: Client, m: Measurement) => number;
  band: (client: Client, value: number) => Band;
  source: Source;
}

/* ------------------------------------------------------------------ *
 * Body composition
 * ------------------------------------------------------------------ */

/**
 * US Navy circumference method (Hodgdon & Beckett, 1984), imperial form.
 * Standard error is roughly 3.5 percentage points, so it is a trend tool, not
 * a verdict — the UI says so next to the number.
 */
export function navyBodyFatPct(client: Client, m: Measurement): number {
  const h = client.heightIn;
  if (client.sex === 'm') {
    const gap = Math.max(1, m.waistIn - m.neckIn);
    return 86.01 * Math.log10(gap) - 70.041 * Math.log10(h) + 36.76;
  }
  const gap = Math.max(1, m.waistIn + (m.hipIn ?? 0) - m.neckIn);
  return 163.205 * Math.log10(gap) - 97.684 * Math.log10(h) - 78.387;
}

export function leanMassLb(client: Client, m: Measurement): number {
  return m.weightLb * (1 - navyBodyFatPct(client, m) / 100);
}

export function fatMassLb(client: Client, m: Measurement): number {
  return m.weightLb - leanMassLb(client, m);
}

/** ACSM descriptive ranges. Population descriptions, not health targets. */
export function bodyFatBand(client: Client, pct: number): Band {
  const male = client.sex === 'm';
  if (male) {
    if (pct < 6) return { label: 'Below athletic', tone: 'watch' };
    if (pct <= 13) return { label: 'Athletic', tone: 'good' };
    if (pct <= 17) return { label: 'Fitness', tone: 'good' };
    if (pct <= 24) return { label: 'Acceptable', tone: 'ok' };
    return { label: 'Above acceptable', tone: 'watch' };
  }
  if (pct < 14) return { label: 'Below athletic', tone: 'watch' };
  if (pct <= 20) return { label: 'Athletic', tone: 'good' };
  if (pct <= 24) return { label: 'Fitness', tone: 'good' };
  if (pct <= 31) return { label: 'Acceptable', tone: 'ok' };
  return { label: 'Above acceptable', tone: 'watch' };
}

/** Waist ÷ height. The 0.5 boundary is the one every clinician quotes. */
export function waistToHeight(client: Client, m: Measurement): number {
  return m.waistIn / client.heightIn;
}

export function whtrBand(_client: Client, ratio: number): Band {
  if (ratio < 0.43) return { label: 'Lean', tone: 'good' };
  if (ratio < 0.5) return { label: 'Healthy range', tone: 'good' };
  if (ratio < 0.6) return { label: 'Above 0.5 boundary', tone: 'watch' };
  return { label: 'Well above boundary', tone: 'flag' };
}

/* ------------------------------------------------------------------ *
 * Balance
 * ------------------------------------------------------------------ */

/** Age- and sex-banded single-leg stance, eyes open, best of three. */
const BALANCE_NORMS: { maxAge: number; m: number; f: number }[] = [
  { maxAge: 39, m: 50, f: 50 },
  { maxAge: 49, m: 40, f: 35 },
  { maxAge: 59, m: 30, f: 25 },
  { maxAge: 69, m: 20, f: 15 },
  { maxAge: 200, m: 10, f: 8 },
];

export function balanceNormSec(client: Client): number {
  const row = BALANCE_NORMS.find((r) => client.age <= r.maxAge) ?? BALANCE_NORMS[BALANCE_NORMS.length - 1];
  return client.sex === 'm' ? row.m : row.f;
}

export function balanceBand(client: Client, sec: number): Band {
  const norm = balanceNormSec(client);
  if (sec >= norm) return { label: 'At or above age norm', tone: 'good' };
  if (sec >= norm * 0.7) return { label: 'Just under age norm', tone: 'ok' };
  if (sec >= norm * 0.4) return { label: 'Below age norm', tone: 'watch' };
  return { label: 'Well below age norm', tone: 'flag' };
}

/**
 * Side-to-side difference as a percentage of the better leg. A gap above 15%
 * is the number the sports-medicine literature keeps landing on as worth
 * screening, so that is where the coach gets an alert.
 */
export function balanceAsymmetryPct(m: Measurement): number {
  const best = Math.max(m.balanceLSec, m.balanceRSec);
  if (best <= 0) return 0;
  return ((best - Math.min(m.balanceLSec, m.balanceRSec)) / best) * 100;
}

export const ASYMMETRY_FLAG_PCT = 15;

/* ------------------------------------------------------------------ *
 * Resting heart rate
 * ------------------------------------------------------------------ */

export function restingHrBand(_client: Client, bpm: number): Band {
  if (bpm <= 55) return { label: 'Trained range', tone: 'good' };
  if (bpm <= 65) return { label: 'Good', tone: 'good' };
  if (bpm <= 75) return { label: 'Average', tone: 'ok' };
  if (bpm <= 85) return { label: 'Above average', tone: 'watch' };
  return { label: 'High', tone: 'flag' };
}

/* ------------------------------------------------------------------ *
 * Registry
 * ------------------------------------------------------------------ */

const SRC = {
  navy: {
    name: 'US Navy circumference method (Hodgdon & Beckett, 1984)',
    url: 'https://bodyfat.microsaaslabs.com/en/body-fat-method',
  },
  acsm: {
    name: 'ACSM descriptive body-fat ranges, Guidelines 11th ed.',
    url: 'https://unitplanet.com/printables/files/unitplanet-body-fat-reference-letter.pdf',
  },
  whtr: {
    name: 'NICE NG246, waist-to-height ratio below 0.5',
    url: 'https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity',
  },
  balance: {
    name: 'Single-leg stance norms by age and sex',
    url: 'https://medicalcalculatorhub.com/physical-therapy/stork-balance-stand-test',
  },
  upst: {
    name: 'Springer et al., normative unipedal stance times',
    url: 'https://geriatrictoolkit.missouri.edu/balance/Normative_Values_for_the_Unipedal_Stance_Test_Springer-JGPT.pdf',
  },
} satisfies Record<string, Source>;

export const BENCHMARKS: BenchmarkMetric[] = [
  {
    id: 'body-fat',
    label: 'Body fat',
    unit: '%',
    how: 'Tape: neck and waist. Same time of day, before training.',
    decimals: 1,
    better: 'down',
    value: navyBodyFatPct,
    band: bodyFatBand,
    source: SRC.acsm,
  },
  {
    id: 'lean-mass',
    label: 'Lean mass',
    unit: 'lb',
    how: 'Derived: scale weight minus estimated fat mass.',
    decimals: 1,
    better: 'up',
    value: leanMassLb,
    band: () => ({ label: 'Hold or build during a cut', tone: 'ok' }),
    source: SRC.navy,
  },
  {
    id: 'weight',
    label: 'Weight',
    unit: 'lb',
    how: 'Scale, morning, after the bathroom, before food.',
    decimals: 1,
    better: 'down',
    value: (_c, m) => m.weightLb,
    band: () => ({ label: 'Judge the trend, not the day', tone: 'ok' }),
    source: SRC.navy,
  },
  {
    id: 'whtr',
    label: 'Waist÷height',
    unit: '',
    how: 'Tape at the navel, relaxed, end of a normal breath.',
    decimals: 3,
    better: 'down',
    value: waistToHeight,
    band: whtrBand,
    source: SRC.whtr,
  },
  {
    id: 'balance-weak',
    label: 'Balance',
    unit: 's',
    how: 'Single-leg stance, eyes open, hands on hips. Best of three.',
    decimals: 0,
    better: 'up',
    value: (_c, m) => Math.min(m.balanceLSec, m.balanceRSec),
    band: balanceBand,
    source: SRC.balance,
  },
  {
    id: 'balance-gap',
    label: 'L/R gap',
    unit: '%',
    how: 'Difference between legs, as a share of the better leg.',
    decimals: 0,
    better: 'down',
    value: (_c, m) => balanceAsymmetryPct(m),
    band: (_c, pct) =>
      pct >= 25
        ? { label: 'Large gap — screen it', tone: 'flag' }
        : pct >= ASYMMETRY_FLAG_PCT
          ? { label: 'Above the 15% flag', tone: 'watch' }
          : { label: 'Even', tone: 'good' },
    source: SRC.upst,
  },
  {
    id: 'resting-hr',
    label: 'Resting HR',
    unit: 'bpm',
    how: 'Sixty seconds, sitting, before you stand up in the morning.',
    decimals: 0,
    better: 'down',
    value: (_c, m) => m.restingHr,
    band: restingHrBand,
    source: SRC.balance,
  },
];

export function getBenchmark(id: string): BenchmarkMetric {
  return BENCHMARKS.find((b) => b.id === id) ?? BENCHMARKS[0];
}

export interface BenchmarkPoint {
  date: string;
  value: number;
}

export function benchmarkSeries(client: Client, metricId: string, measurements: Measurement[]): BenchmarkPoint[] {
  const metric = getBenchmark(metricId);
  return measurements.map((m) => ({
    date: m.date,
    value: Math.round(metric.value(client, m) * 10 ** metric.decimals) / 10 ** metric.decimals,
  }));
}

export function formatBenchmark(metric: BenchmarkMetric, value: number): string {
  return `${value.toFixed(metric.decimals)}${metric.unit ? (metric.unit === '%' ? '%' : ` ${metric.unit}`) : ''}`;
}

export const BAND_CLASS: Record<BandTone, string> = {
  good: 'text-chrome',
  ok: 'text-steel-400',
  watch: 'text-amber',
  flag: 'text-red',
};
