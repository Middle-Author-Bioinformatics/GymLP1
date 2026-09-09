/**
 * Shared data model. This file is the contract between the React app and the
 * Lambda handlers in infrastructure/ — change it here first.
 */

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'push-horizontal'
  | 'push-vertical'
  | 'pull-horizontal'
  | 'pull-vertical'
  | 'lunge'
  | 'carry'
  | 'core'
  | 'conditioning';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'kettlebell'
  | 'machine'
  | 'cable'
  | 'bands'
  | 'bodyweight'
  | 'pullup-bar'
  | 'bench';

export type Muscle =
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'calves';

export interface Exercise {
  id: string;
  name: string;
  pattern: MovementPattern;
  equipment: Equipment[];
  primary: Muscle;
  secondary: Muscle[];
  /** Load added by one increment of the smallest available plate pair, in lb. */
  increment: number;
  unilateral: boolean;
  /** Contraindicated when the client flags one of these joints. */
  stressOn: ('knee' | 'shoulder' | 'lowback' | 'elbow' | 'hip')[];
  coachingCue: string;
}

export interface PlannedSet {
  targetReps: number;
  /** Top of the rep range — hitting it under the target RPE earns more load. */
  repRangeTop: number;
  targetRpe: number;
  /** Prescribed load in lb, after readiness adjustment. */
  load: number;
  isWarmup?: boolean;
}

export interface LoggedSet {
  reps: number;
  load: number;
  rpe: number;
  completedAt: string;
}

export interface PlannedExercise {
  exerciseId: string;
  /** What the block asked for before any substitution. */
  originalExerciseId?: string;
  sets: PlannedSet[];
  restSeconds: number;
  note?: string;
}

export interface SessionExercise extends PlannedExercise {
  logged: LoggedSet[];
}

export type SessionStatus = 'upcoming' | 'in-progress' | 'complete' | 'missed';

export interface Session {
  id: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  /** Week within the block, 1-indexed. */
  week: number;
  dayLabel: string;
  focus: string;
  status: SessionStatus;
  exercises: SessionExercise[];
  /** Load multiplier applied from that morning's readiness check. */
  loadFactor: number;
  durationMinutes?: number;
  isDeload?: boolean;
}

export interface Readiness {
  date: string;
  sleepHours: number;
  /** 1 (awful) – 5 (great) */
  sleepQuality: number;
  soreness: number;
  energy: number;
  stress: number;
  score: number;
  loadFactor: number;
}

export interface CheckIn {
  date: string;
  weightLb: number;
  waistIn?: number;
  notes?: string;
  photoCount?: number;
}

/**
 * One quarterly measurement day. Tape, scale, stopwatch, pulse — nothing that
 * needs hardware the client does not already own.
 */
export interface Measurement {
  date: string;
  weightLb: number;
  /** Circumference in inches, for the Navy body-fat estimate. */
  neckIn: number;
  waistIn: number;
  /** Required for the female equation only. */
  hipIn?: number;
  /** Single-leg stance, eyes open, best of three, in seconds. */
  balanceLSec: number;
  balanceRSec: number;
  restingHr: number;
}

export type Goal = 'fat-loss' | 'muscle' | 'strength' | 'general';

export interface Screening {
  /** PAR-Q+ style flags. Any true value gates program generation. */
  cardiacHistory: boolean;
  chestPain: boolean;
  dizziness: boolean;
  boneJointIssue: boolean;
  bloodPressureMeds: boolean;
  pregnancy: boolean;
  otherReason: boolean;
  cleared: boolean;
  clearedBy?: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  goal: Goal;
  age: number;
  sex: 'm' | 'f';
  experience: 'beginner' | 'intermediate' | 'advanced';
  daysPerWeek: number;
  sessionCeilingMinutes: number;
  equipment: Equipment[];
  painFlags: ('knee' | 'shoulder' | 'lowback' | 'elbow' | 'hip')[];
  heightIn: number;
  startWeightLb: number;
  targetWeightLb: number;
  /** Intended weekly rate of change in lb; negative for fat loss. */
  targetRateLb: number;
  calorieTarget: number;
  proteinTargetG: number;
  blockName: string;
  blockWeeks: number;
  blockStart: string;
  joinedDaysAgo: number;
  screening: Screening;
  plan: 'Self-guided' | 'Coached' | 'Hybrid';
}

/** One scored input to the at-risk number, so the coach can audit the total. */
export interface RiskFactor {
  label: string;
  points: number;
  detail: string;
}

export interface ClientAnalytics {
  adherence4wk: number;
  adherenceTrend: number;
  sessionsLogged: number;
  sessionsPlanned: number;
  lastLoggedDaysAgo: number | null;
  weightTrend: { date: string; raw: number; smoothed: number }[];
  weeklyRateLb: number;
  estimatedTdee: number | null;
  tonnageByWeek: { week: string; tonnage: number }[];
  volumeByMuscle: { muscle: Muscle; sets: number }[];
  e1rm: Record<string, { date: string; value: number }[]>;
  prs: { exerciseId: string; value: number; date: string }[];
  recentAvgRpe: number;
  churnRisk: number;
  churnReasons: string[];
  churnFactors: RiskFactor[];
  /** Consecutive completed weeks at or above the session target. Feeds the flame. */
  weekStreak: number;
  plateaus: { exerciseId: string; weeks: number }[];
  needsDeload: boolean;
  blockWeeksRemaining: number;
}

export interface DraftMessage {
  id: string;
  clientId: string;
  reason: string;
  subject: string;
  body: string;
  status: 'draft' | 'sent' | 'dismissed';
}

export interface Alert {
  id: string;
  clientId: string;
  kind: 'churn' | 'deload' | 'block-end' | 'plateau' | 'screening' | 'nutrition' | 'benchmark';
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  action: string;
}

/* ------------------------------------------------------------------ *
 * Coach-mirrored assistant
 * ------------------------------------------------------------------ */

export type ChatAuthor = 'client' | 'ai' | 'coach' | 'system';

export interface ChatMessage {
  id: string;
  clientId: string;
  author: ChatAuthor;
  text: string;
  at: string;
  /** What client data the answer was grounded in. Shown to the coach, not the client. */
  sources?: string[];
  /** Coach marked this AI answer wrong. */
  flagged?: boolean;
  /** Set on a coach message that replaces a flagged AI answer. */
  correctsId?: string;
  /** True when the assistant refused and escalated instead of answering. */
  escalated?: boolean;
}

/* ------------------------------------------------------------------ *
 * Form-check video
 * ------------------------------------------------------------------ */

export type VideoRating = 'good' | 'fix' | 'stop';

export interface FormVideo {
  id: string;
  clientId: string;
  exerciseId: string;
  /** Object URL in demo mode, S3 key when live. */
  url: string;
  recordedAt: string;
  sizeMb: number;
  setContext?: string;
  status: 'pending' | 'reviewed';
  coachNote?: string;
  cues?: string[];
  rating?: VideoRating;
  reviewedAt?: string;
}
