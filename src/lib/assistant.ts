import { TRAINER } from '../data/clients';
import { getExercise } from '../data/exercises';
import type { BuiltSession } from './history';
import type { Client, ClientAnalytics, Readiness } from './types';

export interface AssistantContext {
  client: Client;
  analytics: ClientAnalytics;
  todaySession: BuiltSession | null;
  readiness: Readiness | null;
}

export interface AssistantReply {
  text: string;
  sources: string[];
  /** True when the assistant declines and hands off to the coach instead. */
  escalated: boolean;
}

/**
 * The assistant.
 *
 * Two rules make this safe enough to put in front of a paying client:
 *
 *  1. It only answers from that client's own stored data — their program, their
 *     readiness score, their targets. It has no opinion of its own to invent.
 *  2. Anything touching pain, injury, medication, or symptoms is refused and
 *     escalated to the coach. It never guesses at a medical question.
 *
 * Every reply is written to the same thread the coach reads, so a wrong answer
 * is visible and correctable rather than quietly delivered.
 */
const RED_FLAGS = [
  'pain', 'hurts', 'hurt', 'injur', 'sharp', 'pop', 'popped', 'numb', 'tingl',
  'dizzy', 'chest', 'faint', 'swollen', 'swelling', 'blood', 'medication', 'meds',
  'pregnan', 'surgery', 'doctor', 'physio', 'concussion', 'migraine',
];

export function assistantReply(question: string, ctx: AssistantContext): AssistantReply {
  const q = question.toLowerCase();
  const { client, analytics, todaySession, readiness } = ctx;
  const first = client.name.split(' ')[0];
  const coach = TRAINER.name.split(' ')[0];

  const has = (...words: string[]) => words.some((w) => q.includes(w));

  // ---- Guardrail first, always.
  if (RED_FLAGS.some((w) => q.includes(w))) {
    return {
      escalated: true,
      sources: ['Escalation rule: symptom or medication keyword'],
      text: `That one goes to ${coach}, not me. I have flagged this thread and they will pick it up — do not train through it in the meantime.`,
    };
  }

  // ---- Why did my weights change
  if (has('lighter', 'heavier', 'why is the weight', 'load', 'readiness', 'adjust')) {
    if (!readiness) {
      return {
        escalated: false,
        sources: ['Readiness: not submitted today'],
        text: `No check-in yet today, so you are seeing prescribed loads. Once you check in I adjust them.`,
      };
    }
    const pct = Math.round(Math.abs(1 - readiness.loadFactor) * 100);
    return {
      escalated: false,
      sources: [`Readiness ${readiness.score}`, `Load factor ${readiness.loadFactor}`],
      text:
        readiness.loadFactor === 1
          ? `Nothing changed — your ${readiness.score} readiness sits in the normal band, so full loads.`
          : readiness.loadFactor < 1
            ? `You slept ${readiness.sleepHours} h and rated soreness ${readiness.soreness}/5, which scored ${readiness.score}. Top sets came down ${pct}%.`
            : `You scored ${readiness.score} — high end. Loads went up ${pct}% today.`,
    };
  }

  // ---- Today's session
  if (has('today', 'workout now', 'what am i doing', 'session')) {
    if (!todaySession) {
      return {
        escalated: false,
        sources: ['Program: no session scheduled today'],
        text: `Nothing scheduled today — it is a rest day. Next one is on the Program tab.`,
      };
    }
    const lifts = todaySession.exercises.slice(0, 3).map((e) => getExercise(e.exerciseId).name);
    return {
      escalated: false,
      sources: [`Session ${todaySession.date}`, `Block week ${todaySession.week}`],
      text: `${todaySession.focus}. Starts with ${lifts.join(', ')}. ${
        readiness ? `Loads are set off your ${readiness.score} readiness.` : `Check in first and I will set the loads.`
      }`,
    };
  }

  // ---- Swaps
  if (has('swap', 'substitut', 'instead of', 'no rack', 'busy', 'machine is taken', 'travel', 'hotel')) {
    return {
      escalated: false,
      sources: ['Exercise catalog: pattern + equipment filter', `Equipment on file: ${client.equipment.length} items`],
      text: `Hit Swap on the exercise in the Log tab. I will offer the same movement pattern filtered to your equipment, and re-prescribe the load for whatever you pick.`,
    };
  }

  // ---- Nutrition
  if (has('calorie', 'protein', 'eat', 'macro', 'diet', 'food', 'deficit')) {
    return {
      escalated: false,
      sources: [`Targets: ${client.calorieTarget} kcal / ${client.proteinTargetG} g`, `Trend ${analytics.weeklyRateLb} lb/wk`],
      text: `${client.calorieTarget} kcal and ${client.proteinTargetG} g protein. Your trend is ${
        analytics.weeklyRateLb > 0 ? '+' : ''
      }${analytics.weeklyRateLb} lb/wk against a target of ${client.targetRateLb}. ${
        Math.abs(analytics.weeklyRateLb - client.targetRateLb) > 0.4
          ? `${coach} has that on their list to adjust.`
          : `That is on track — nothing to change.`
      }`,
    };
  }

  // ---- Weight / scale anxiety
  if (has('weight went up', 'scale', 'gained', 'not losing', 'stuck', 'plateau')) {
    return {
      escalated: false,
      sources: ['Check-ins: 4-week rolling mean', `Slope ${analytics.weeklyRateLb} lb/wk`],
      text: `Look at the trend line, not the daily number — day to day it swings on water and food weight. Your 4-week trend is ${
        analytics.weeklyRateLb > 0 ? '+' : ''
      }${analytics.weeklyRateLb} lb/wk, which is what actually matters.`,
    };
  }

  // ---- RPE
  if (has('rpe', 'how hard', 'reps in reserve', 'rir')) {
    return {
      escalated: false,
      sources: ['Program: RPE targets'],
      text: `RPE is how many reps you had left. RPE 8 means two more were there. If you could have done five more, it was too light.`,
    };
  }

  // ---- Missed sessions
  if (has('missed', 'skip', 'behind', 'catch up', 'travel next week', 'busy week')) {
    return {
      escalated: false,
      sources: [`Adherence ${Math.round(analytics.adherence4wk * 100)}%`],
      text: `Do not double up. Pick the session back up where you left it — you are at ${Math.round(
        analytics.adherence4wk * 100,
      )}% over four weeks, and one miss does not move that.`,
    };
  }

  // ---- Deload
  if (has('deload', 'tired', 'burn', 'fatigue', 'rest week')) {
    return {
      escalated: false,
      sources: [`Avg RPE ${analytics.recentAvgRpe}`, `Deload flag: ${analytics.needsDeload}`],
      text: analytics.needsDeload
        ? `Your average RPE is ${analytics.recentAvgRpe} while loads have stalled — ${coach} already has a deload flagged for you.`
        : `Week ${client.blockWeeks} of this block is the planned deload. Nothing looks off in your logs before then.`,
    };
  }

  // ---- Form / video
  if (has('form', 'technique', 'video', 'record', 'check my', 'look right')) {
    return {
      escalated: false,
      sources: ['Form review queue'],
      text: `Record it. There is a camera button on every exercise in the Log tab — ${coach} reviews the clip and comes back with cues.`,
    };
  }

  // ---- Schedule
  if (has('when', 'schedule', 'next session', 'day')) {
    return {
      escalated: false,
      sources: ['Program calendar'],
      text: `Your week is on the Program tab — ${client.daysPerWeek} sessions, capped at ${client.sessionCeilingMinutes} minutes each.`,
    };
  }

  // ---- Fallback: do not invent.
  return {
    escalated: true,
    sources: ['No grounded answer available'],
    text: `I do not have a confident answer to that from your file, ${first}, so I am not going to guess. ${coach} will see this and reply.`,
  };
}

export const SUGGESTED_QUESTIONS = [
  'What am I doing today?',
  'Why are my weights lighter?',
  'The squat rack is busy',
  'Am I eating enough protein?',
  'My knee hurts',
];
