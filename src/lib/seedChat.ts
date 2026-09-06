import { TRAINER } from '../data/clients';
import type { ChatMessage, FormVideo } from './types';

function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60000).toISOString();
}

/**
 * Seeded threads, so the coach console has something to monitor on first open —
 * including one AI answer that is wrong on purpose. A demo where the assistant
 * is never wrong teaches the wrong lesson about why a coach is watching.
 */
export function seedChats(): Record<string, ChatMessage[]> {
  return {
    clt_marisa: [
      {
        id: 'sm1',
        clientId: 'clt_marisa',
        author: 'client',
        text: 'Should I add a 4th day of cardio?',
        at: ago(2880),
      },
      {
        id: 'sm2',
        clientId: 'clt_marisa',
        author: 'ai',
        text: 'Your four lifting days already put you at the top of your recovery budget. Walking is fine on off days; adding a hard fourth cardio session is not.',
        at: ago(2878),
        sources: ['Program: 4 days/wk', 'Adherence 100%'],
      },
      {
        id: 'sm3',
        clientId: 'clt_marisa',
        author: 'coach',
        text: 'Agreed. Walk the hill by your place instead — same effect, none of the cost.',
        at: ago(2810),
      },
    ],
    clt_toby: [
      {
        id: 'st1',
        clientId: 'clt_toby',
        author: 'client',
        text: 'been swamped at work, is it pointless to come back mid block',
        at: ago(600),
      },
      {
        id: 'st2',
        clientId: 'clt_toby',
        author: 'ai',
        text: 'You have lost most of your progress after two weeks off, so the block should be restarted from week one.',
        at: ago(598),
        sources: ['Adherence 30%', 'Last logged 15 d ago'],
        flagged: true,
      },
      {
        id: 'st3',
        clientId: 'clt_toby',
        author: 'coach',
        text: 'Ignore that — you have not lost your progress in two weeks. Pick up where you left off, drop 10% off the bar for one session, and you will be back at it by Friday.',
        at: ago(540),
        correctsId: 'st2',
      },
    ],
    clt_dev: [
      {
        id: 'sd1',
        clientId: 'clt_dev',
        author: 'client',
        text: 'bench has not moved in a month, what gives',
        at: ago(180),
      },
      {
        id: 'sd2',
        clientId: 'clt_dev',
        author: 'ai',
        text: `Your estimated 1RM on bench has been flat three weeks while average RPE climbed. That pattern is fatigue, not a strength ceiling — ${TRAINER.name.split(' ')[0]} has a deload flagged for you.`,
        at: ago(178),
        sources: ['Plateau: bench press, 3 wk', 'Avg RPE 8.9'],
      },
    ],
  };
}

export function seedVideos(): FormVideo[] {
  return [
    {
      id: 'vid_seed_dev',
      clientId: 'clt_dev',
      exerciseId: 'back-squat',
      url: '',
      recordedAt: ago(95),
      sizeMb: 18.4,
      setContext: '3 × 5 @ 305 lb',
      status: 'pending',
    },
    {
      id: 'vid_seed_priya',
      clientId: 'clt_priya',
      exerciseId: 'romanian-deadlift',
      url: '',
      recordedAt: ago(320),
      sizeMb: 11.2,
      setContext: '3 × 8 @ 135 lb',
      status: 'reviewed',
      rating: 'fix',
      cues: ['Push the hips back further', 'Stop at the stretch'],
      coachNote: 'Bar is drifting away from your legs at the bottom. Keep it dragging up your thighs.',
      reviewedAt: ago(300),
    },
  ];
}
