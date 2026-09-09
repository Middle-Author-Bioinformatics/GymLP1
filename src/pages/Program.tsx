import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Card, Meter } from '../components/ui';
import { MUSCLE_LABEL, VOLUME_TARGET } from '../lib/analytics';
import { getExercise } from '../data/exercises';
import { fmtDate, iso, TODAY } from '../lib/history';
import { useStore } from '../lib/store';

const STATUS_DOT = {
  complete: 'bg-red',
  missed: 'bg-red',
  upcoming: 'bg-hair',
  'in-progress': 'bg-panel-hi',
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
        <h1 className="display mt-1.5 text-[34px] leading-[0.92]">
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
                  <span className="num text-[12.5px] font-bold text-steel-500">
                    {v.sets} / {t.max}
                  </span>
                </div>
                <Meter value={v.sets} max={t.max} tone={v.sets > t.max ? 'amber' : v.sets < t.min ? 'ember' : 'red'} />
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
            <Card key={week} className={week === currentWeek ? '!border-2 !border-steel-200' : ''}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : week)}
                className="flex w-full items-center gap-3 text-left"
              >
                <span className="num w-10 shrink-0 text-[13px] font-extrabold text-steel-500">W{week}</span>
                <span className="flex flex-1 gap-1.5">
                  {sessions.map((s) => (
                    <span key={s.id} className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s.status]}`} />
                  ))}
                </span>
                {isDeload && <span className="chip bg-ember/15 text-ember">Deload</span>}
                <Icon name="arrow" className={`h-4 w-4 shrink-0 text-steel-700 transition ${isOpen ? 'rotate-90' : ''}`} />
              </button>

              {isOpen && (
                <ul className="mt-3 space-y-2">
                  {sessions.map((s) => (
                    <li
                      key={s.id}
                      className={`rounded-xl border px-3.5 py-2.5 ${
                        s.date === today ? 'border-steel-200 border-2' : 'border-hair'
                      }`}
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="text-[14px] font-extrabold">{s.focus}</span>
                        <span className="num ml-auto text-[11.5px] font-bold uppercase text-steel-500">
                          {s.status === 'complete' ? `${s.durationMinutes} min` : s.status === 'missed' ? 'Missed' : fmtDate(s.date, { month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-steel-500">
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
