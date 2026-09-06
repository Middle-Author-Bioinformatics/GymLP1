import { useRef, useState } from 'react';
import { TRAINER } from '../data/clients';
import { useStore } from '../lib/store';
import { Icon } from './Icon';

/**
 * Per-exercise form capture.
 *
 * One tap opens the phone camera (`capture="environment"`), the clip goes
 * straight to S3 via a presigned PUT, and the coach's queue picks it up. Every
 * reviewed clip is a labelled example — clip plus cues plus verdict — which is
 * the training set a form-critique model would need later.
 */
export function VideoCapture({
  exerciseId,
  setContext,
  compact = false,
}: {
  exerciseId: string;
  setContext: string;
  compact?: boolean;
}) {
  const { videos, addVideo, me } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const mine = videos
    .filter((v) => v.clientId === me.id && v.exerciseId === exerciseId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const latest = mine[0];

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    await addVideo(file, exerciseId, setContext);
    setBusy(false);
  }

  return (
    <div className={compact ? '' : 'mt-3'}>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />

      {latest?.status === 'reviewed' ? (
        <div className="rounded-xl border-2 border-teal bg-teal/[0.06] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-teal-dark">
            <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} />
            {TRAINER.name.split(' ')[0]} reviewed your set
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed">{latest.coachNote}</p>
          {latest.cues && latest.cues.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {latest.cues.map((c) => (
                <li key={c} className="chip bg-white text-ink">
                  {c}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-3 text-[13px] font-extrabold text-teal-dark underline"
          >
            Send another
          </button>
        </div>
      ) : latest?.status === 'pending' ? (
        <div className="flex items-center gap-2.5 rounded-xl bg-slate-100 px-3.5 py-3">
          <Icon name="clock" className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="text-[13.5px] font-bold text-slate-700">
            With {TRAINER.name.split(' ')[0]} for review
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="btn-ghost w-full"
        >
          <Icon name="play" className="h-4 w-4" />
          {busy ? 'Uploading…' : 'Film this set'}
        </button>
      )}
    </div>
  );
}
