import type { Goal, MovementPattern } from '../lib/types';

export interface TemplateSlot {
  exerciseId: string;
  sets: number;
  reps: number;
  repRangeTop: number;
  rpe: number;
  restSeconds: number;
  /** Fraction of estimated 1RM used to seed the first prescription. */
  intensity: number;
  note?: string;
}

export interface TemplateDay {
  dayLabel: string;
  focus: string;
  slots: TemplateSlot[];
}

export interface BlockTemplate {
  id: string;
  name: string;
  weeks: number;
  daysPerWeek: number;
  goals: Goal[];
  /** Week index (1-based) that is a planned deload. */
  deloadWeek: number;
  days: TemplateDay[];
}

const s = (
  exerciseId: string,
  sets: number,
  reps: number,
  repRangeTop: number,
  rpe: number,
  restSeconds: number,
  intensity: number,
  note?: string,
): TemplateSlot => ({ exerciseId, sets, reps, repRangeTop, rpe, restSeconds, intensity, note });

/**
 * Block templates.
 *
 * Two shapes cover the overwhelming majority of general-population clients: a
 * four-day upper/lower split and a three-day full body. The generator picks by
 * days available, then filters and substitutes by equipment and pain flags —
 * which is why there is no "home gym" variant here.
 */
export const BLOCKS: BlockTemplate[] = [
  {
    id: 'upper-lower-4',
    name: 'Upper / Lower — 4 day',
    weeks: 6,
    daysPerWeek: 4,
    goals: ['muscle', 'strength', 'general', 'fat-loss'],
    deloadWeek: 6,
    days: [
      {
        dayLabel: 'Day 1',
        focus: 'Lower — squat emphasis',
        slots: [
          s('back-squat', 3, 5, 6, 8, 180, 0.82, 'Primary lift — this is the one that matters today'),
          s('romanian-deadlift', 3, 8, 10, 8, 120, 0.62),
          s('split-squat', 3, 10, 12, 8, 90, 0.35),
          s('calf-raise', 3, 12, 15, 9, 60, 0.4),
          s('plank', 3, 30, 45, 7, 45, 0),
        ],
      },
      {
        dayLabel: 'Day 2',
        focus: 'Upper — bench emphasis',
        slots: [
          s('bench-press', 3, 5, 6, 8, 180, 0.82, 'Primary lift'),
          s('barbell-row', 3, 8, 10, 8, 120, 0.68),
          s('db-shoulder-press', 3, 10, 12, 8, 90, 0.5),
          s('lat-pulldown', 3, 12, 15, 9, 75, 0.55),
          s('db-curl', 2, 12, 15, 9, 60, 0.4),
        ],
      },
      {
        dayLabel: 'Day 3',
        focus: 'Lower — hinge emphasis',
        slots: [
          s('deadlift', 3, 5, 5, 8, 210, 0.8, 'Primary lift — stop if form breaks, not when reps run out'),
          s('hip-thrust', 3, 10, 12, 8, 120, 0.6),
          s('leg-press', 3, 12, 15, 8, 90, 0.5),
          s('back-extension', 3, 12, 15, 8, 60, 0),
          s('pallof-press', 3, 10, 12, 7, 45, 0.25),
        ],
      },
      {
        dayLabel: 'Day 4',
        focus: 'Upper — overhead emphasis',
        slots: [
          s('overhead-press', 3, 6, 8, 8, 150, 0.75, 'Primary lift'),
          s('pullup', 3, 6, 10, 8, 120, 0),
          s('incline-db-press', 3, 10, 12, 8, 90, 0.5),
          s('seated-cable-row', 3, 12, 15, 8, 75, 0.55),
          s('cable-tricep-pushdown', 2, 12, 15, 9, 60, 0.4),
        ],
      },
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full Body — 3 day',
    weeks: 6,
    daysPerWeek: 3,
    goals: ['general', 'fat-loss', 'muscle'],
    deloadWeek: 6,
    days: [
      {
        dayLabel: 'Day 1',
        focus: 'Full body A',
        slots: [
          s('back-squat', 3, 5, 8, 8, 180, 0.78, 'Primary lift'),
          s('bench-press', 3, 5, 8, 8, 150, 0.78),
          s('seated-cable-row', 3, 10, 12, 8, 90, 0.55),
          s('plank', 3, 30, 45, 7, 45, 0),
        ],
      },
      {
        dayLabel: 'Day 2',
        focus: 'Full body B',
        slots: [
          s('romanian-deadlift', 3, 8, 10, 8, 150, 0.62, 'Primary lift'),
          s('db-shoulder-press', 3, 8, 10, 8, 120, 0.55),
          s('lat-pulldown', 3, 10, 12, 8, 90, 0.55),
          s('dead-bug', 3, 10, 12, 7, 45, 0),
        ],
      },
      {
        dayLabel: 'Day 3',
        focus: 'Full body C',
        slots: [
          s('leg-press', 3, 10, 12, 8, 120, 0.5, 'Primary lift'),
          s('db-bench', 3, 10, 12, 8, 90, 0.5),
          s('db-row', 3, 10, 12, 8, 90, 0.5),
          s('farmer-carry', 3, 40, 45, 7, 60, 0.3),
        ],
      },
    ],
  },
];

export function pickBlock(daysPerWeek: number, goal: Goal): BlockTemplate {
  const eligible = BLOCKS.filter((b) => b.goals.includes(goal));
  const byDays = eligible.filter((b) => b.daysPerWeek <= daysPerWeek);
  return (byDays.sort((a, b) => b.daysPerWeek - a.daysPerWeek)[0] ?? BLOCKS[1]);
}

/**
 * Strength standards used to seed a starting 1RM, expressed as a multiple of
 * bodyweight for an intermediate male lifter. Everything else scales off these.
 */
export const STRENGTH_RATIOS: Record<string, number> = {
  'back-squat': 1.4,
  'front-squat': 1.15,
  deadlift: 1.75,
  'romanian-deadlift': 1.25,
  'bench-press': 1.05,
  'db-bench': 0.42,
  'incline-db-press': 0.36,
  'overhead-press': 0.65,
  'db-shoulder-press': 0.28,
  'barbell-row': 0.95,
  'db-row': 0.4,
  'seated-cable-row': 0.9,
  'lat-pulldown': 0.85,
  'leg-press': 2.4,
  'hip-thrust': 1.6,
  'split-squat': 0.45,
  'db-curl': 0.22,
  'cable-tricep-pushdown': 0.5,
  'calf-raise': 1.1,
  'pallof-press': 0.3,
  'farmer-carry': 0.6,
  pullup: 0,
  plank: 0,
  'dead-bug': 0,
  'back-extension': 0,
};

export const EXPERIENCE_FACTOR = { beginner: 0.62, intermediate: 1, advanced: 1.28 } as const;

export const PATTERN_ORDER: MovementPattern[] = [
  'squat',
  'hinge',
  'push-horizontal',
  'pull-horizontal',
  'push-vertical',
  'pull-vertical',
  'lunge',
  'carry',
  'core',
  'conditioning',
];
