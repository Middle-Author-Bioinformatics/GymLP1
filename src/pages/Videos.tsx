import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Card, Empty } from '../components/ui';
import { getExercise } from '../data/exercises';
import { useStore } from '../lib/store';
import type { VideoRating } from '../lib/types';

/** Tap-sized cues. Fixed vocabulary on purpose — free text does not become a label set. */
const CUES = [
  'Depth is good',
  'Go deeper',
  'Knees caving in',
  'Bar drifting forward',
  'Lower back rounding',
  'Brace harder',
  'Slow the way down',
  'Elbows too flared',
  'Hips shooting up early',
  'Lockout is short',
];

const RATINGS: { id: VideoRating; label: string; cls: string }[] = [
  { id: 'good', label: 'Good rep', cls: 'border-chrome bg-chrome text-ink' },
  { id: 'fix', label: 'Needs a fix', cls: 'border-amber bg-amber text-ink' },
  { id: 'stop', label: 'Stop this lift', cls: 'border-red bg-red text-ink' },
];

export function Videos() {
  const { videos, clients, reviewVideo } = useStore();
  const [draft, setDraft] = useState<Record<string, { note: string; cues: string[]; rating: VideoRating | null }>>({});
  const [sending, setSending] = useState<string | null>(null);

  const pending = videos.filter((v) => v.status === 'pending');
  const reviewed = videos.filter((v) => v.status === 'reviewed');

  function state(id: string) {
    // No verdict is preselected: a default rating biases the label data.
    return draft[id] ?? { note: '', cues: [], rating: null as VideoRating | null };
  }
  function update(id: string, patch: Partial<{ note: string; cues: string[]; rating: VideoRating | null }>) {
    setDraft((d) => ({ ...d, [id]: { ...state(id), ...patch } }));
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="kicker">Form review queue</p>
        <h1 className="display mt-1.5 text-[34px] leading-[0.92]">
          {pending.length} to review
        </h1>
      </header>

      {pending.length === 0 && reviewed.length === 0 && (
        <Empty icon="play" title="Nothing filmed yet" note="Clips appear here the moment a client records a set." />
      )}

      <ul className="space-y-4">
        {pending.map((v) => {
          const client = clients.find((c) => c.id === v.clientId);
          const s = state(v.id);
          return (
            <li key={v.id}>
              <Card>
                <div className="flex items-center gap-2.5">
                  <span className="num flex h-9 w-9 items-center justify-center rounded-xl bg-panel-hi text-[12.5px] font-extrabold text-red">
                    {client?.avatarInitials ?? '??'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-extrabold leading-tight">{getExercise(v.exerciseId).name}</p>
                    <p className="num text-[12px] font-semibold text-steel-500">
                      {client?.name.split(' ')[0]} · {v.setContext} · {v.sizeMb >= 1 ? `${v.sizeMb} MB` : '<1 MB'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 overflow-hidden rounded-xl bg-panel-hi">
                  {v.url ? (
                    <video src={v.url} controls playsInline className="aspect-video w-full bg-panel-hi" />
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center text-steel-500">
                      <Icon name="play" className="h-8 w-8" />
                    </div>
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  {RATINGS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => update(v.id, { rating: r.id })}
                      aria-pressed={s.rating === r.id}
                      className={`h-11 flex-1 rounded-xl border-2 text-[13px] font-extrabold transition ${
                        s.rating === r.id ? r.cls : 'border-hair bg-panel text-steel-500'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {CUES.map((c) => {
                    const on = s.cues.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          update(v.id, { cues: on ? s.cues.filter((x) => x !== c) : [...s.cues, c] })
                        }
                        aria-pressed={on}
                        className={`rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition ${
                          on ? 'border-steel-200 bg-panel-hi text-red' : 'border-hair text-steel-400'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={2}
                  className="field mt-3 text-[14px]"
                  placeholder="One thing to change"
                  aria-label="Note to client"
                  value={s.note}
                  onChange={(e) => update(v.id, { note: e.target.value })}
                />

                <button
                  type="button"
                  onClick={async () => {
                    setSending(v.id);
                    await reviewVideo(v.id, { coachNote: s.note, cues: s.cues, rating: s.rating ?? 'fix' });
                    setSending(null);
                  }}
                  disabled={sending === v.id || !s.rating || (!s.note.trim() && s.cues.length === 0)}
                  className="btn-red mt-3 w-full"
                >
                  {sending === v.id ? 'Sending…' : 'Send feedback'}
                </button>
              </Card>
            </li>
          );
        })}
      </ul>

      {reviewed.length > 0 && (
        <section>
          <p className="kicker">Reviewed · {reviewed.length} labelled clips</p>
          <ul className="mt-2 space-y-2">
            {reviewed.map((v) => {
              const client = clients.find((c) => c.id === v.clientId);
              return (
                <li key={v.id} className="rounded-xl border border-hair bg-panel px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-extrabold">{getExercise(v.exerciseId).name}</span>
                    <span className="num text-[12px] font-semibold text-steel-500">{client?.name.split(' ')[0]}</span>
                    <span
                      className={`chip ml-auto ${
                        v.rating === 'good'
                          ? 'bg-panel-hi text-chrome'
                          : v.rating === 'stop'
                            ? 'bg-red-soft text-red-300'
                            : 'bg-amber-soft text-amber'
                      }`}
                    >
                      {v.rating}
                    </span>
                  </div>
                  {v.cues && v.cues.length > 0 && (
                    <p className="mt-1 text-[12.5px] text-steel-500">{v.cues.join(' · ')}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
