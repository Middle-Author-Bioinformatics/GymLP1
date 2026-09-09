import { useState } from 'react';
import { BenchmarkPanel } from '../components/BenchmarkPanel';
import { BarChart, Legend, LineChart, type Series } from '../components/Chart';
import { Icon } from '../components/Icon';
import { Card, Stat } from '../components/ui';
import { getExercise } from '../data/exercises';
import { CHART } from '../lib/palette';
import { useStore } from '../lib/store';

export function Progress() {
  const { me, analytics } = useStore();
  const a = analytics[me.id];
  const liftIds = Object.keys(a?.e1rm ?? {});
  const [lift, setLift] = useState(liftIds[0] ?? '');

  if (!a) return null;

  const weight: Series[] = [
    { name: 'Scale', color: CHART.raw, points: a.weightTrend.map((p) => ({ date: p.date, value: p.raw })), width: 1.8 },
    { name: 'Trend', color: CHART.trend, points: a.weightTrend.map((p) => ({ date: p.date, value: p.smoothed })) },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header>
        <p className="kicker">Last 4 weeks</p>
        <h1 className="display mt-1.5 text-[38px] leading-[0.92]">
          {a.weeklyRateLb > 0 ? '+' : ''}
          {a.weeklyRateLb} lb / wk
        </h1>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Adherence" value={`${Math.round(a.adherence4wk * 100)}%`} tone={a.adherence4wk >= 0.8 ? 'good' : 'warn'} />
        <Stat label="Maintenance" value={a.estimatedTdee ? String(a.estimatedTdee) : '—'} sub="kcal" />
        <Stat label="PRs" value={String(a.prs.length)} tone="good" />
      </div>

      <Card>
        <p className="kicker">Bodyweight</p>
        <div className="mt-2">
          <LineChart series={weight} format={(n) => n.toFixed(1)} />
          <Legend series={weight} />
        </div>
      </Card>

      <BenchmarkPanel />

      <Card>
        <p className="kicker">Estimated 1RM</p>
        <div className="scrollbar-none mt-2 flex gap-2 overflow-x-auto pb-1">
          {liftIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setLift(id)}
              aria-pressed={lift === id}
              className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-[12.5px] font-bold ${
                lift === id ? 'border-steel-200 bg-panel-hi text-steel-100' : 'border-hair text-steel-400'
              }`}
            >
              {getExercise(id).name}
            </button>
          ))}
        </div>
        <div className="mt-2">
          <LineChart
            series={lift ? [{ name: 'e1RM', color: CHART.accent, points: a.e1rm[lift] ?? [] }] : []}
            format={(n) => `${Math.round(n)}`}
          />
        </div>
        {a.plateaus.some((p) => p.exerciseId === lift) && (
          <p className="mt-1 text-[12.5px] font-bold text-amber">
            Flat {a.plateaus.find((p) => p.exerciseId === lift)?.weeks} weeks
          </p>
        )}
      </Card>

      <Card>
        <p className="kicker">Weekly tonnage</p>
        <div className="mt-3">
          <BarChart
            data={a.tonnageByWeek.map((t, i, arr) => ({ label: t.week, value: t.tonnage, highlight: i === arr.length - 1 }))}
            format={(n) => `${Math.round(n / 1000)}k`}
          />
        </div>
      </Card>

      {a.prs.length > 0 && (
        <Card>
          <p className="kicker">Records</p>
          <ul className="mt-2 divide-y divide-hair">
            {a.prs
              .sort((x, y) => y.value - x.value)
              .map((pr) => (
                <li key={pr.exerciseId} className="flex items-center gap-3 py-2.5">
                  <Icon name="trophy" className="h-4 w-4 shrink-0 text-red" />
                  <span className="min-w-0 flex-1 text-[14.5px] font-bold">{getExercise(pr.exerciseId).name}</span>
                  <span className="num text-[15px] font-extrabold">{pr.value}</span>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
