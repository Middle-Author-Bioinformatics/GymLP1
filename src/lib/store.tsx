import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CLIENTS, DEMO_CLIENT_ID, TRAINER } from '../data/clients';
import { getExercise } from '../data/exercises';
import { api } from './api';
import { computeAnalytics } from './analytics';
import {
  buildAllHistories,
  buildSession,
  daysBetween,
  iso,
  TODAY,
  type BuiltSession,
  type ClientHistory,
} from './history';
import { buildAlerts, buildDrafts } from './coaching';
import { assistantReply } from './assistant';
import { seedChats, seedVideos } from './seedChat';
import { loadFor, roundToIncrement } from './training';
import type {
  Measurement,
  Alert,
  ChatMessage,
  ClientAnalytics,
  Client,
  DraftMessage,
  FormVideo,
  LoggedSet,
  Readiness,
  VideoRating,
} from './types';

export type ViewMode = 'client' | 'trainer';

interface Toast {
  id: string;
  text: string;
}

interface Ctx {
  view: ViewMode;
  setView: (v: ViewMode) => void;
  clients: Client[];
  /** The account the client-side tabs render. */
  me: Client;
  histories: Record<string, ClientHistory>;
  analytics: Record<string, ClientAnalytics>;
  /** Trainer drill-down target. */
  focusClientId: string | null;
  setFocusClientId: (id: string | null) => void;
  todayReadiness: Readiness | null;
  submitReadiness: (input: {
    sleepHours: number;
    sleepQuality: number;
    soreness: number;
    energy: number;
    stress: number;
  }) => Promise<Readiness>;
  todaySession: BuiltSession | null;
  logSet: (exerciseIndex: number, setIndex: number, set: LoggedSet) => void;
  swapExercise: (exerciseIndex: number, newExerciseId: string) => void;
  finishSession: () => Promise<void>;
  sessionFinished: boolean;
  alerts: Alert[];
  drafts: DraftMessage[];
  sendDraft: (id: string) => Promise<void>;
  dismissDraft: (id: string) => void;
  addClient: (client: Client) => Promise<void>;
  /** Log a measurement day for the demo client. */
  addMeasurement: (m: Measurement) => Promise<void>;
  chats: Record<string, ChatMessage[]>;
  coachJoined: Record<string, boolean>;
  askAssistant: (text: string) => Promise<void>;
  coachReply: (clientId: string, text: string, correctsId?: string) => Promise<void>;
  joinChat: (clientId: string) => Promise<void>;
  flagMessage: (clientId: string, messageId: string) => void;
  videos: FormVideo[];
  addVideo: (file: File, exerciseId: string, setContext: string) => Promise<void>;
  reviewVideo: (id: string, review: { coachNote: string; cues: string[]; rating: VideoRating }) => Promise<void>;
  toasts: Toast[];
  pushToast: (text: string) => void;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<ViewMode>('client');
  const [clients, setClients] = useState<Client[]>(CLIENTS);
  const [histories, setHistories] = useState<Record<string, ClientHistory>>(() => buildAllHistories());
  const [focusClientId, setFocusClientId] = useState<string | null>(null);
  const [todayReadiness, setTodayReadiness] = useState<Readiness | null>(null);
  const [sessionOverride, setSessionOverride] = useState<BuiltSession | null>(null);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [sentDrafts, setSentDrafts] = useState<Record<string, 'sent' | 'dismissed'>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>(() => seedChats());
  const [coachJoined, setCoachJoined] = useState<Record<string, boolean>>({});
  const [videos, setVideos] = useState<FormVideo[]>(() => seedVideos());

  const me = clients.find((c) => c.id === DEMO_CLIENT_ID) ?? clients[0];

  const pushToast = useCallback((text: string) => {
    const id = `t${Date.now()}${Math.random()}`;
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const analytics = useMemo(() => {
    const out: Record<string, ClientAnalytics> = {};
    for (const [id, h] of Object.entries(histories)) out[id] = computeAnalytics(h);
    return out;
  }, [histories]);

  /** Today's scheduled session, with the readiness factor applied once submitted. */
  const todaySession = useMemo(() => {
    if (sessionOverride) return sessionOverride;
    const h = histories[me.id];
    if (!h) return null;
    const today = iso(TODAY);
    const scheduled = h.sessions.find((s) => s.date === today);
    if (!scheduled) return null;
    if (!todayReadiness) return scheduled;
    const dayIndex = h.block.days.findIndex((d) => d.dayLabel === scheduled.dayLabel);
    return buildSession(
      me,
      h.block,
      scheduled.week,
      Math.max(0, dayIndex),
      today,
      todayReadiness.loadFactor,
    );
  }, [histories, me, todayReadiness, sessionOverride]);

  const submitReadiness = useCallback(
    async (input: Parameters<Ctx['submitReadiness']>[0]) => {
      const r = await api.submitReadiness(me.id, iso(TODAY), input);
      setTodayReadiness(r);
      setSessionOverride(null);
      return r;
    },
    [me.id],
  );

  const logSet = useCallback(
    (exerciseIndex: number, setIndex: number, set: LoggedSet) => {
      setSessionOverride((prev) => {
        const base = prev ?? todaySession;
        if (!base) return prev;
        const exercises = base.exercises.map((ex, i) => {
          if (i !== exerciseIndex) return ex;
          const logged = [...ex.logged];
          logged[setIndex] = set;
          return { ...ex, logged };
        });
        return { ...base, exercises, status: 'in-progress' };
      });
    },
    [todaySession],
  );

  /**
   * Swapping an exercise re-prescribes the load for the new movement rather than
   * carrying the old number over — a 225 lb barbell row is not a 225 lb machine row.
   */
  const swapExercise = useCallback(
    (exerciseIndex: number, newExerciseId: string) => {
      setSessionOverride((prev) => {
        const base = prev ?? todaySession;
        if (!base) return prev;
        const h = histories[me.id];
        const exercises = base.exercises.map((ex, i) => {
          if (i !== exerciseIndex) return ex;
          const oldMeta = getExercise(ex.exerciseId);
          const newMeta = getExercise(newExerciseId);
          const est = h ? projected(h, newExerciseId, base.week) : 0;
          const working = ex.sets.filter((s) => !s.isWarmup);
          const target = working[0];
          const newLoad =
            est > 0
              ? loadFor(est, target?.targetReps ?? 8, target?.targetRpe ?? 8, newMeta.increment)
              : roundToIncrement((target?.load ?? 0) * 0.6, newMeta.increment);
          return {
            ...ex,
            exerciseId: newExerciseId,
            originalExerciseId: ex.originalExerciseId ?? ex.exerciseId,
            note: `Swapped from ${oldMeta.name} — load re-prescribed for ${newMeta.name}`,
            sets: ex.sets.map((s) => ({
              ...s,
              load: s.isWarmup ? roundToIncrement(newLoad * 0.6, newMeta.increment) : newLoad,
            })),
            logged: [],
          };
        });
        return { ...base, exercises };
      });
      pushToast('Swapped — loads re-prescribed for the new movement');
    },
    [todaySession, histories, me.id, pushToast],
  );

  const finishSession = useCallback(async () => {
    const session = sessionOverride ?? todaySession;
    if (!session) return;
    const completed: BuiltSession = {
      ...session,
      status: 'complete',
      durationMinutes: 52,
    };
    await api.saveSession(completed);
    setHistories((prev) => {
      const h = prev[me.id];
      if (!h) return prev;
      return {
        ...prev,
        [me.id]: {
          ...h,
          sessions: h.sessions.map((s) => (s.date === completed.date ? completed : s)),
        },
      };
    });
    setSessionOverride(completed);
    setSessionFinished(true);
    pushToast('Session logged — progression recalculated for next week');
  }, [sessionOverride, todaySession, me.id, pushToast]);

  const alerts = useMemo(
    () => buildAlerts(clients, histories, analytics),
    [clients, histories, analytics],
  );

  const drafts = useMemo(
    () =>
      buildDrafts(clients, histories, analytics).map((d) => ({
        ...d,
        status: sentDrafts[d.id] ?? 'draft',
      })),
    [clients, histories, analytics, sentDrafts],
  );

  const sendDraft = useCallback(
    async (id: string) => {
      const draft = drafts.find((d) => d.id === id);
      if (!draft) return;
      await api.sendMessage(draft.clientId, draft.subject, draft.body);
      setSentDrafts((prev) => ({ ...prev, [id]: 'sent' }));
      const name = clients.find((c) => c.id === draft.clientId)?.name.split(' ')[0] ?? 'client';
      pushToast(`Sent to ${name}`);
    },
    [drafts, clients, pushToast],
  );

  const dismissDraft = useCallback((id: string) => {
    setSentDrafts((prev) => ({ ...prev, [id]: 'dismissed' }));
  }, []);

  const appendChat = useCallback((msg: ChatMessage) => {
    setChats((prev) => ({ ...prev, [msg.clientId]: [...(prev[msg.clientId] ?? []), msg] }));
    void api.postChat(msg);
  }, []);

  /**
   * The client asks; the assistant answers from their own data; the coach reads
   * the same thread. If the coach has joined, the assistant stays quiet.
   */
  const askAssistant = useCallback(
    async (text: string) => {
      const clientId = me.id;
      const now = Date.now();
      appendChat({
        id: `m_${now}`,
        clientId,
        author: 'client',
        text,
        at: new Date().toISOString(),
      });
      if (coachJoined[clientId]) return;

      await new Promise((r) => setTimeout(r, 620));
      const reply = assistantReply(text, {
        client: me,
        analytics: analytics[me.id],
        todaySession,
        readiness: todayReadiness,
      });
      appendChat({
        id: `m_${now + 1}`,
        clientId,
        author: 'ai',
        text: reply.text,
        at: new Date().toISOString(),
        sources: reply.sources,
        escalated: reply.escalated,
      });
      if (reply.escalated) {
        appendChat({
          id: `m_${now + 2}`,
          clientId,
          author: 'system',
          text: `Flagged for ${TRAINER.name.split(' ')[0]}.`,
          at: new Date().toISOString(),
        });
      }
    },
    [me, analytics, todaySession, todayReadiness, coachJoined, appendChat],
  );

  const coachReply = useCallback(
    async (clientId: string, text: string, correctsId?: string) => {
      appendChat({
        id: `m_${Date.now()}`,
        clientId,
        author: 'coach',
        text,
        at: new Date().toISOString(),
        correctsId,
      });
    },
    [appendChat],
  );

  const joinChat = useCallback(
    async (clientId: string) => {
      setCoachJoined((prev) => ({ ...prev, [clientId]: true }));
      appendChat({
        id: `m_${Date.now()}`,
        clientId,
        author: 'system',
        text: `${TRAINER.name} joined. The assistant has stepped back.`,
        at: new Date().toISOString(),
      });
      await api.joinChat(clientId, TRAINER.name);
      pushToast('You are in the thread');
    },
    [appendChat, pushToast],
  );

  const flagMessage = useCallback(
    (clientId: string, messageId: string) => {
      setChats((prev) => ({
        ...prev,
        [clientId]: (prev[clientId] ?? []).map((m) => (m.id === messageId ? { ...m, flagged: true } : m)),
      }));
      void api.flagChat(clientId, messageId);
      pushToast('Marked inaccurate — write the correction');
    },
    [pushToast],
  );

  const addVideo = useCallback(
    async (file: File, exerciseId: string, setContext: string) => {
      const draft: FormVideo = {
        id: `vid_${Date.now().toString(36)}`,
        clientId: me.id,
        exerciseId,
        url: URL.createObjectURL(file),
        recordedAt: new Date().toISOString(),
        sizeMb: Math.round((file.size / 1048576) * 10) / 10,
        setContext,
        status: 'pending',
      };
      const saved = await api.uploadVideo(file, draft);
      setVideos((prev) => [saved, ...prev]);
      pushToast(`Sent to ${TRAINER.name.split(' ')[0]}`);
    },
    [me.id, pushToast],
  );

  const reviewVideo = useCallback(
    async (id: string, review: { coachNote: string; cues: string[]; rating: VideoRating }) => {
      const video = videos.find((v) => v.id === id);
      if (!video) return;
      setVideos((prev) =>
        prev.map((v) =>
          v.id === id ? { ...v, ...review, status: 'reviewed', reviewedAt: new Date().toISOString() } : v,
        ),
      );
      await api.reviewVideo(video, review);
      pushToast('Feedback sent');
    },
    [videos, pushToast],
  );

  const addMeasurement = useCallback(
    async (m: Measurement) => {
      const saved = await api.saveMeasurement(me.id, m);
      setHistories((prev) => {
        const h = prev[me.id];
        if (!h) return prev;
        const measurements = [...h.measurements.filter((x) => x.date !== saved.date), saved].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        return { ...prev, [me.id]: { ...h, measurements } };
      });
      pushToast('Measurements logged');
    },
    [me.id, pushToast],
  );

  const addClient = useCallback(
    async (client: Client) => {
      const saved = await api.createClient(client);
      setClients((prev) => [saved, ...prev]);
      setHistories((prev) => ({
        ...prev,
        [saved.id]: buildEmptyHistory(saved),
      }));
      pushToast(`${saved.name.split(' ')[0]} added to the roster`);
    },
    [pushToast],
  );

  const value: Ctx = {
    view,
    setView,
    clients,
    me,
    histories,
    analytics,
    focusClientId,
    setFocusClientId,
    todayReadiness,
    submitReadiness,
    todaySession,
    logSet,
    swapExercise,
    finishSession,
    sessionFinished,
    alerts,
    drafts,
    sendDraft,
    dismissDraft,
    addClient,
    addMeasurement,
    chats,
    coachJoined,
    askAssistant,
    coachReply,
    joinChat,
    flagMessage,
    videos,
    addVideo,
    reviewVideo,
    toasts,
    pushToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Projected 1RM lookup that tolerates an exercise with no history. */
function projected(h: ClientHistory, exerciseId: string, week: number): number {
  const past = h.sessions
    .filter((s) => s.status === 'complete')
    .flatMap((s) => s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.logged));
  if (past.length === 0) return 0;
  const best = past.reduce((a, b) => (b.load * b.reps > a.load * a.reps ? b : a));
  return Math.round(best.load * (1 + (best.reps + Math.max(0, 10 - best.rpe)) / 30) * (1 + 0.01 * (week - 1)));
}

function buildEmptyHistory(client: Client): ClientHistory {
  const h = buildAllHistories()[client.id];
  if (h) return h;
  return {
    client,
    block: {
      id: 'pending',
      name: client.blockName,
      weeks: client.blockWeeks,
      daysPerWeek: client.daysPerWeek,
      goals: [client.goal],
      deloadWeek: client.blockWeeks,
      days: [],
    },
    sessions: [],
    readiness: [],
    checkIns: [],
    measurements: [],
  };
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export { daysBetween };
