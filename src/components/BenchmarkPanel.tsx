import { useMemo, useState } from 'react';
import {
  BAND_CLASS,
  BENCHMARKS,
  balanceNormSec,
  benchmarkSeries,
  formatBenchmark,
  getBenchmark,
} from '../lib/benchmarks';
import { iso, TODAY } from '../lib/history';
import { CHART } from '../lib/palette';
import { useStore } from '../lib/store';
import type { Measurement } from '../lib/types';
import { LineChart, type Series } from './Chart';
import { Card } from './ui';

/**
 * Benchmarks — everything that is not a lift.
 *
 * One measurement day produces every metric on this panel, and each metric
 * shows the reference line it is judged against instead of a bare number.
 */
export function BenchmarkPanel() {
  const { me, histories, addMeasurement } = useStore();
  const measurements = histories[me.id]?.measurements ?? [];
  const [metricId, setMetricId] = useState(BENCHMARKS[0].id);
  const [logging, setLogging] = useState(false);

  const metric = getBenchmark(metricId);
  const points = useMemo(() => benchmarkSeries(me, metricId, measurements), [me, metricId, measurements]);

  if (measurements.length === 0) {
    return (
      <Card>
        <p className="kicker">Benchmarks</p>
        <p className="mt-2 text-[14px] text-steel-400">
          Nothing measured yet. One tape measure and a stopwatch covers all of it.
        </p>
        <button type="button" onClick={() => setLogging(true)} className="btn-ghost mt-3 w-full">
          Log measurements
        </button>
        {logging && <MeasureForm onDone={() => setLogging(false)} onSave={addMeasurement} />}
      </Card>
    );
  }

  const latest = points[points.length - 1];
  const first = points[0];
  const delta = latest.value - first.value;
  const improving = metric.better === 'down' ? delta < 0 : delta > 0;
  const band = metric.band(me, latest.value);

  /* Reference lines: the number the metric is actually judged against. */
  const refValue =
    metric.id === 'whtr' ? 0.5 : metric.id === 'balance-weak' ? balanceNormSec(me) : metric.id === 'balance-gap' ? 15 : null;
  const refLabel =
    metric.id === 'whtr' ? '0.5 boundary' : metric.id === 'balance-weak' ? 'Age norm' : metric.id === 'balance-gap' ? '15% flag' : '';

  const series: Series[] = [{ name: metric.label, color: CHART.accent, points }];
  if (refValue !== null) {
    series.push({
      name: refLabel,
      color: CHART.raw,
      dashed: true,
      width: 1.6,
      points: points.map((p) => ({ date: p.date, value: refValue })),
    });
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <p className="kicker">Benchmarks</p>
        <button
          type="button"
          onClick={() => setLogging((v) => !v)}
          className="text-[12.5px] font-extrabold text-red underline decoration-red/40 underline-offset-2"
        >
          {logging ? 'Cancel' : 'Log measurements'}
        </button>
      </div>

      {logging && <MeasureForm onDone={() => setLogging(false)} onSave={addMeasurement} />}

      <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto pb-1">
        {BENCHMARKS.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setMetricId(b.id)}
            aria-pressed={metricId === b.id}
            className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-[12.5px] font-bold ${
              metricId === b.id ? 'border-steel-200 bg-panel-hi text-steel-100' : 'border-hair text-steel-400'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="display text-[34px] leading-none text-steel-100">{formatBenchmark(metric, latest.value)}</p>
          <p className={`mt-1 text-[12.5px] font-bold ${BAND_CLASS[band.tone]}`}>{band.label}</p>
        </div>
        <p className={`num text-[13px] font-extrabold ${improving ? 'text-chrome' : 'text-steel-500'}`}>
          {delta > 0 ? '+' : ''}
          {delta.toFixed(metric.decimals)} since {new Date(first.date).toLocaleDateString('en-US', { month: 'short' })}
        </p>
      </div>

      <div className="mt-2">
        <LineChart series={series} height={168} format={(n) => n.toFixed(metric.decimals === 3 ? 2 : 0)} />
      </div>

      <p className="mt-2 text-[12px] leading-relaxed text-steel-500">
        {metric.how}{' '}
        <a href={metric.source.url} target="_blank" rel="noreferrer" className="underline decoration-hair-hi">
          {metric.source.name}
        </a>
      </p>
    </Card>
  );
}

/** Compact measurement-day form. Numbers only, no prose. */
function MeasureForm({ onDone, onSave }: { onDone: () => void; onSave: (m: Measurement) => Promise<void> }) {
  const { me, histories } = useStore();
  const prev = histories[me.id]?.measurements.slice(-1)[0];
  const [form, setForm] = useState({
    weightLb: prev?.weightLb ?? 170,
    neckIn: prev?.neckIn ?? (me.sex === 'm' ? 15.4 : 12.9),
    waistIn: prev?.waistIn ?? 33,
    hipIn: prev?.hipIn ?? 40,
    balanceLSec: prev?.balanceLSec ?? 30,
    balanceRSec: prev?.balanceRSec ?? 30,
    restingHr: prev?.restingHr ?? 64,
  });
  const [saving, setSaving] = useState(false);

  const fields = [
    ['Weight', 'weightLb', 'lb', 0.5],
    ['Neck', 'neckIn', 'in', 0.1],
    ['Waist', 'waistIn', 'in', 0.1],
    ...(me.sex === 'f' ? ([['Hip', 'hipIn', 'in', 0.1]] as const) : []),
    ['Balance L', 'balanceLSec', 's', 1],
    ['Balance R', 'balanceRSec', 's', 1],
    ['Resting HR', 'restingHr', 'bpm', 1],
  ] as const;

  async function save() {
    setSaving(true);
    await onSave({ date: iso(TODAY), ...form, hipIn: me.sex === 'f' ? form.hipIn : undefined });
    setSaving(false);
    onDone();
  }

  return (
    <div className="mt-3 rounded-xl border border-hair-hi bg-panel-hi p-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        {fields.map(([label, key, unit, step]) => (
          <label key={key} className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-steel-500">
              {label} <span className="text-steel-600">{unit}</span>
            </span>
            <input
              type="number"
              step={step}
              inputMode="decimal"
              value={form[key as keyof typeof form]}
              onChange={(e) => setForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
              className="field mt-1 num py-2.5"
            />
          </label>
        ))}
      </div>
      <button type="button" onClick={save} disabled={saving} className="btn-red mt-3 w-full">
        {saving ? 'Saving…' : 'Save measurements'}
      </button>
    </div>
  );
}
