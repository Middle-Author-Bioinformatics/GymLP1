import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Card, Meter } from '../components/ui';
import { MUSCLE_LABEL, VOLUME_TARGET } from '../lib/analytics';
import { getExercise } from '../data/exercises';
import { fmtDate, iso, TODAY } from '../lib/history';
import { useStore } from '../lib/store';

const STATUS_DOT = {
  complete: 'bg-volt',
  missed: 'bg-coral',
  upcoming: 'bg-slate-200',
  'in-progress': 'bg-ink',
} as const;

export function Program() {
  const { me, histories, analytics } = useStore();
  const history = histories[me.id];
  const a = analytics[me.id];
  const today = iso(TODAY);
  const [open, setOpen] = useState<number | null>(null);

  if (!history) return null;

  const weeks = [...new Set(history.sessions.map((s) => s.week))].sort((x, y) => x - y);
  const currentWeek = history.sessions.find((s) => s.date >= today)?.week ?? weeks[0];

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header>
        <p className="kicker">{history.block.name}</p>
        <h1 className="mt-1 text-[32px] font-extrabold leading-none tracking-[-0.035em]">
          Week {currentWeek} of {history.block.weeks}
        </h1>
      </header>

      <Card>
        <p className="kicker">Weekly volume</p>
        <ul className="mt-3 space-y-2.5">
          {a.volumeByMuscle.slice(0, 6).map((v) => {
            const t = VOLUME_TARGET[v.muscle];
            return (
              <li key={v.muscle}>
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="text-[13px] font-bold">{MUSCLE_LABEL[v.muscle]}</span>
                  <span className="num text-[12.5px] font-bold text-slate-500">
                    {v.sets} / {t.max}
                  </span>
                </div>
                <Meter value={v.sets} max={t.max} tone={v.sets > t.max ? 'coral' : v.sets < t.min ? 'teal' : 'volt'} />
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="space-y-2">
        {weeks.map((week) => {
          const sessions = history.sessions.filter((s) => s.week === week).sort((p, q) => p.date.localeCompare(q.date));
          const isOpen = open === week || (open === null && week === currentWeek);
          const isDeload = sessions[0]?.isDeload;
          return (
            <Card key={week} className={week === currentWeek ? '!border-2 !border-ink' : ''}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : week)}
                className="flex w-full items-center gap-3 text-left"
              >
                <span className="num w-10 shrink-0 text-[13px] font-extrabold text-slate-500">W{week}</span>
                <span className="flex flex-1 gap-1.5">
                  {sessions.map((s) => (
                    <span key={s.id} className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s.status]}`} />
                  ))}
                </span>
                {isDeload && <span className="chip bg-teal/15 text-teal-dark">Deload</span>}
                <Icon name="arrow" className={`h-4 w-4 shrink-0 text-slate-300 transition ${isOpen ? 'rotate-90' : ''}`} />
              </button>

              {isOpen && (
                <ul className="mt-3 space-y-2">
                  {sessions.map((s) => (
                    <li
                      key={s.id}
                      className={`rounded-xl border px-3.5 py-2.5 ${
                        s.date === today ? 'border-ink border-2' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="text-[14px] font-extrabold">{s.focus}</span>
                        <span className="num ml-auto text-[11.5px] font-bold uppercase text-slate-500">
                          {s.status === 'complete' ? `${s.durationMinutes} min` : s.status === 'missed' ? 'Missed' : fmtDate(s.date, { month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                        {s.exercises.map((ex) => getExercise(ex.exerciseId).name).join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
