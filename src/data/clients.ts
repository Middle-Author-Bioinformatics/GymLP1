import type { Client } from '../lib/types';

/**
 * Seeded roster.
 *
 * Each client exists to make one behaviour visible in the trainer view, because
 * a roster of six identical adherent clients demonstrates nothing:
 *
 *   Marisa   — the healthy case. Good adherence, fat loss on track.
 *   Dev      — bench has stalled three weeks. Plateau detection.
 *   Toby     — logged nothing in 11 days. Churn risk.
 *   Priya    — week 6 of 6. Block-end handoff.
 *   Corey    — screening flag, not cleared. Program generation is gated.
 *   Angela   — RPE climbing while loads stall. Fatigue, needs a deload.
 */
export const CLIENTS: Client[] = [
  {
    id: 'clt_marisa',
    name: 'Marisa Vetrone',
    email: 'marisa.v@example.com',
    avatarInitials: 'MV',
    goal: 'fat-loss',
    age: 34,
    sex: 'f',
    experience: 'intermediate',
    daysPerWeek: 4,
    sessionCeilingMinutes: 60,
    equipment: ['barbell', 'dumbbell', 'machine', 'cable', 'bench', 'pullup-bar', 'bodyweight'],
    painFlags: [],
    heightIn: 66,
    startWeightLb: 168,
    targetWeightLb: 148,
    targetRateLb: -0.9,
    calorieTarget: 1780,
    proteinTargetG: 135,
    blockName: 'Upper / Lower — 4 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 96,
    plan: 'Coached',
    screening: {
      cardiacHistory: false,
      chestPain: false,
      dizziness: false,
      boneJointIssue: false,
      bloodPressureMeds: false,
      pregnancy: false,
      otherReason: false,
      cleared: true,
    },
  },
  {
    id: 'clt_dev',
    name: 'Dev Ramanathan',
    email: 'dev.r@example.com',
    avatarInitials: 'DR',
    goal: 'strength',
    age: 29,
    sex: 'm',
    experience: 'advanced',
    daysPerWeek: 4,
    sessionCeilingMinutes: 75,
    equipment: ['barbell', 'dumbbell', 'machine', 'cable', 'bench', 'pullup-bar', 'bodyweight'],
    painFlags: [],
    heightIn: 70,
    startWeightLb: 186,
    targetWeightLb: 190,
    targetRateLb: 0.2,
    calorieTarget: 3150,
    proteinTargetG: 175,
    blockName: 'Upper / Lower — 4 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 412,
    plan: 'Coached',
    screening: {
      cardiacHistory: false,
      chestPain: false,
      dizziness: false,
      boneJointIssue: false,
      bloodPressureMeds: false,
      pregnancy: false,
      otherReason: false,
      cleared: true,
    },
  },
  {
    id: 'clt_toby',
    name: 'Toby Ellwood',
    email: 't.ellwood@example.com',
    avatarInitials: 'TE',
    goal: 'general',
    age: 46,
    sex: 'm',
    experience: 'beginner',
    daysPerWeek: 3,
    sessionCeilingMinutes: 45,
    equipment: ['dumbbell', 'bands', 'bodyweight', 'bench'],
    painFlags: ['lowback'],
    heightIn: 71,
    startWeightLb: 224,
    targetWeightLb: 205,
    targetRateLb: -0.8,
    calorieTarget: 2250,
    proteinTargetG: 165,
    blockName: 'Full Body — 3 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 58,
    plan: 'Hybrid',
    screening: {
      cardiacHistory: false,
      chestPain: false,
      dizziness: false,
      boneJointIssue: true,
      bloodPressureMeds: true,
      pregnancy: false,
      otherReason: false,
      cleared: true,
      clearedBy: 'Dr. Nakamura, 12 Jun 2026',
    },
  },
  {
    id: 'clt_priya',
    name: 'Priya Chandra',
    email: 'priya.c@example.com',
    avatarInitials: 'PC',
    goal: 'muscle',
    age: 27,
    sex: 'f',
    experience: 'intermediate',
    daysPerWeek: 4,
    sessionCeilingMinutes: 70,
    equipment: ['barbell', 'dumbbell', 'machine', 'cable', 'bench', 'pullup-bar', 'bodyweight'],
    painFlags: [],
    heightIn: 64,
    startWeightLb: 139,
    targetWeightLb: 145,
    targetRateLb: 0.25,
    calorieTarget: 2260,
    proteinTargetG: 125,
    blockName: 'Upper / Lower — 4 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 233,
    plan: 'Coached',
    screening: {
      cardiacHistory: false,
      chestPain: false,
      dizziness: false,
      boneJointIssue: false,
      bloodPressureMeds: false,
      pregnancy: false,
      otherReason: false,
      cleared: true,
    },
  },
  {
    id: 'clt_corey',
    name: 'Corey Whitfield',
    email: 'cwhitfield@example.com',
    avatarInitials: 'CW',
    goal: 'fat-loss',
    age: 52,
    sex: 'm',
    experience: 'beginner',
    daysPerWeek: 3,
    sessionCeilingMinutes: 45,
    equipment: ['dumbbell', 'machine', 'cable', 'bodyweight', 'bench'],
    painFlags: ['knee'],
    heightIn: 69,
    startWeightLb: 241,
    targetWeightLb: 210,
    targetRateLb: -1,
    calorieTarget: 2300,
    proteinTargetG: 180,
    blockName: 'Full Body — 3 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 4,
    plan: 'Coached',
    screening: {
      cardiacHistory: false,
      chestPain: true,
      dizziness: false,
      boneJointIssue: true,
      bloodPressureMeds: true,
      pregnancy: false,
      otherReason: false,
      cleared: false,
    },
  },
  {
    id: 'clt_angela',
    name: 'Angela Boyd',
    email: 'angela.boyd@example.com',
    avatarInitials: 'AB',
    goal: 'muscle',
    age: 31,
    sex: 'f',
    experience: 'advanced',
    daysPerWeek: 4,
    sessionCeilingMinutes: 75,
    equipment: ['barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'bench', 'pullup-bar', 'bodyweight'],
    painFlags: ['shoulder'],
    heightIn: 67,
    startWeightLb: 151,
    targetWeightLb: 156,
    targetRateLb: 0.2,
    calorieTarget: 2480,
    proteinTargetG: 140,
    blockName: 'Upper / Lower — 4 day',
    blockWeeks: 6,
    blockStart: '',
    joinedDaysAgo: 640,
    plan: 'Coached',
    screening: {
      cardiacHistory: false,
      chestPain: false,
      dizziness: false,
      boneJointIssue: true,
      bloodPressureMeds: false,
      pregnancy: false,
      otherReason: false,
      cleared: true,
      clearedBy: 'Self-reported shoulder impingement, cleared for modified pressing',
    },
  },
];

/** Behaviour knobs the history generator reads. Not shown to the user. */
export const CLIENT_SIM: Record<
  string,
  {
    weeksElapsed: number;
    adherence: number;
    /** Change in adherence per week — negative means they are drifting. */
    adherenceDrift: number;
    /** Exercises whose loads stop moving, to trigger plateau detection. */
    stalled: string[];
    /** Added to logged RPE, to simulate accumulated fatigue. */
    rpeDrift: number;
    /** Days since their last logged session, forced. */
    lastLoggedDaysAgo?: number;
    intakeAvg?: number;
  }
> = {
  clt_marisa: { weeksElapsed: 4, adherence: 0.93, adherenceDrift: 0, stalled: [], rpeDrift: 0, intakeAvg: 1810 },
  clt_dev: { weeksElapsed: 5, adherence: 0.88, adherenceDrift: 0, stalled: ['bench-press', 'incline-db-press'], rpeDrift: 0.4 },
  clt_toby: { weeksElapsed: 4, adherence: 0.72, adherenceDrift: -0.16, stalled: [], rpeDrift: 0, lastLoggedDaysAgo: 11, intakeAvg: 2540 },
  clt_priya: { weeksElapsed: 6, adherence: 0.97, adherenceDrift: 0, stalled: [], rpeDrift: 0 },
  clt_corey: { weeksElapsed: 0, adherence: 0, adherenceDrift: 0, stalled: [], rpeDrift: 0 },
  clt_angela: { weeksElapsed: 5, adherence: 0.95, adherenceDrift: 0, stalled: ['back-squat', 'deadlift', 'overhead-press', 'bench-press'], rpeDrift: 1.3 },
};

/** The client whose account the "Client view" tabs render. */
export const DEMO_CLIENT_ID = 'clt_marisa';
export const TRAINER = { name: 'Jordan Reese', businessName: 'Iron & Ember Coaching' };
