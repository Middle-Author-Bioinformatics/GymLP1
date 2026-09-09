import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Legend, LineChart, type Series } from '../components/Chart';
import { Icon } from '../components/Icon';
import { RiskBreakdown } from '../components/RiskExplainer';
import { Card, RiskBadge, Stat } from '../components/ui';
import { getExercise } from '../data/exercises';
import { CHART } from '../lib/palette';
import { useStore } from '../lib/store';

export function Roster() {
  const { clients, analytics, focusClientId, setFocusClientId, alerts, drafts } = useStore();
  const navigate = useNavigate();

  const rows = useMemo(
    () =>
      clients
        .map((c) => ({ client: c, a: analytics[c.id] }))
        .filter((r) => r.a)
        .sort((x, y) => y.a.churnRisk - x.a.churnRisk),
    [clients, analytics],
  );

  const totals = useMemo(() => {
    const withData = rows.filter((r) => r.a.sessionsPlanned > 0);
    const avgAdherence = withData.length
      ? withData.reduce((s, r) => s + r.a.adherence4wk, 0) / withData.length
      : 0;
    return {
      count: rows.length,
      avgAdherence,
      atRisk: rows.filter((r) => r.a.churnRisk >= 55).length,
      needAction: alerts.filter((x) => x.severity === 'high').length,
    };
  }, [rows, alerts]);

  return (
    <div className="space-y-5">
      <header>
        <p className="kicker">Sorted by who needs you</p>
        <h1 className="display mt-1.5 text-[34px] leading-[0.92]">
          {rows.length} clients
        </h1>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Active clients" value={String(totals.count)} />
        <Stat
          label="Avg adherence"
          value={`${Math.round(totals.avgAdherence * 100)}%`}
          sub="Last 4 weeks"
          tone={totals.avgAdherence >= 0.8 ? 'good' : 'warn'}
        />
        <Stat label="At risk" value={String(totals.atRisk)} sub="Churn risk 55%+" tone={totals.atRisk ? 'bad' : 'good'} />
        <Stat label="Need action today" value={String(totals.needAction)} sub="High-severity alerts" tone={totals.needAction ? 'bad' : 'good'} />
      </div>

      <ul className="space-y-3">
        {rows.map(({ client, a }) => {
          const open = focusClientId === client.id;
          const clientAlerts = alerts.filter((x) => x.clientId === client.id);
          const clientDrafts = drafts.filter((d) => d.clientId === client.id && d.status === 'draft');
          const weightSeries: Series[] = [
            { name: 'Scale', color: CHART.raw, points: a.weightTrend.map((p) => ({ date: p.date, value: p.raw })), width: 1.6 },
            { name: 'Trend', color: CHART.trend, points: a.weightTrend.map((p) => ({ date: p.date, value: p.smoothed })) },
          ];
          const topLift = Object.keys(a.e1rm)[0];

          return (
            <li key={client.id}>
              <Card className={open ? '!border-steel-200 !border-2' : ''}>
                <button
                  type="button"
                  onClick={() => setFocusClientId(open ? null : client.id)}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <span className="num flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-panel-hi text-[14px] font-extrabold text-red">
                    {client.avatarInitials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-extrabold tracking-[-0.01em]">{client.name}</span>
                      {a.churnRisk >= 45 && <RiskBadge risk={a.churnRisk} />}
                      {!client.screening.cleared && <span className="chip bg-red-soft text-red-300">Not cleared</span>}
                      {a.needsDeload && <span className="chip bg-amber-soft text-amber">Deload due</span>}
                      {a.blockWeeksRemaining <= 1 && client.screening.cleared && (
                        <span className="chip bg-ember/15 text-ember">Block ending</span>
                      )}
                    </span>
                    <span className="num mt-0.5 block text-[12.5px] text-steel-500">
                      {client.plan} · {client.blockName} ·{' '}
                      {a.sessionsPlanned > 0
                        ? `${Math.round(a.adherence4wk * 100)}% adherence`
                        : 'no sessions yet'}
                      {a.lastLoggedDaysAgo !== null
                        ? ` · last logged ${a.lastLoggedDaysAgo}d ago`
                        : ' · never logged'}
                    </span>
                  </span>
                  <Icon name="arrow" className={`h-4 w-4 shrink-0 text-steel-600 transition ${open ? 'rotate-90' : ''}`} />
                </button>

                {open && (
                  <div className="mt-4 animate-fade-up space-y-4 border-t border-hair pt-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Stat
                        label="Adherence"
                        value={`${Math.round(a.adherence4wk * 100)}%`}
                        sub={`${a.adherenceTrend >= 0 ? '+' : ''}${a.adherenceTrend} pts vs prior mo`}
                        tone={a.adherence4wk >= 0.8 ? 'good' : 'bad'}
                      />
                      <Stat
                        label="Weight trend"
                        value={`${a.weeklyRateLb > 0 ? '+' : ''}${a.weeklyRateLb}`}
                        sub={`lb/wk · target ${client.targetRateLb}`}
                      />
                      <Stat label="Block" value={`${a.blockWeeksRemaining} wk left`} sub={`of ${client.blockWeeks}`} />
                      <Stat
                        label="Est. maintenance"
                        value={a.estimatedTdee ? String(a.estimatedTdee) : '—'}
                        sub={a.estimatedTdee ? 'kcal, back-calculated' : 'needs intake logs'}
                      />
                    </div>

                    <RiskBreakdown risk={a.churnRisk} factors={a.churnFactors} />

                    {a.weightTrend.length > 2 && (
                      <div>
                        <p className="kicker">Bodyweight</p>
                        <LineChart series={weightSeries} height={150} />
                        <Legend series={weightSeries} />
                      </div>
                    )}

                    {topLift && (a.e1rm[topLift]?.length ?? 0) > 2 && (
                      <div>
                        <p className="kicker">{getExercise(topLift).name} — estimated 1RM</p>
                        <LineChart
                          series={[{ name: 'e1RM', color: CHART.accent, points: a.e1rm[topLift] }]}
                          height={150}
                        />
                      </div>
                    )}

                    {clientAlerts.length > 0 && (
                      <div>
                        <p className="kicker">Flags</p>
                        <ul className="mt-1.5 space-y-1.5">
                          {clientAlerts.map((al) => (
                            <li key={al.id} className="flex gap-2 text-[13px] leading-snug">
                              <Icon
                                name="alert"
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                  al.severity === 'high' ? 'text-red-300' : 'text-amber'
                                }`}
                              />
                              <span>
                                <strong>{al.title}.</strong> {al.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {clientDrafts.length > 0 && (
                        <button type="button" onClick={() => navigate('/messages')} className="btn-steel min-h-[42px] px-4 text-[13.5px]">
                          <Icon name="mail" className="h-4 w-4" />
                          {clientDrafts.length} message{clientDrafts.length > 1 ? 's' : ''} drafted
                        </button>
                      )}
                      <button type="button" onClick={() => navigate('/alerts')} className="btn-ghost min-h-[42px] px-4 text-[13.5px]">
                        <Icon name="alert" className="h-4 w-4" />
                        Open alerts
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

    </div>
  );
}
