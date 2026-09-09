import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RiskRules } from '../components/RiskExplainer';
import { Card, Empty } from '../components/ui';
import { useStore } from '../lib/store';
import type { Alert } from '../lib/types';

const KIND_ICON = {
  churn: 'users',
  deload: 'flame',
  'block-end': 'calendar',
  plateau: 'chart',
  screening: 'shield',
  nutrition: 'scale',
  benchmark: 'chart',
} as const;

const SEVERITY = {
  high: { chip: 'bg-red text-ink', label: 'Act today', ring: 'border-red' },
  medium: { chip: 'bg-amber text-ink', label: 'This week', ring: 'border-amber/50' },
  low: { chip: 'bg-hair text-steel-300', label: 'Keep an eye on it', ring: 'border-hair' },
} as const;

export function Alerts() {
  const { alerts, clients, drafts, setFocusClientId } = useStore();
  const navigate = useNavigate();

  function openClient(a: Alert) {
    setFocusClientId(a.clientId);
    navigate('/roster');
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="kicker">Flagged from logged data</p>
        <h1 className="display mt-1.5 text-[34px] leading-[0.92]">
          {alerts.length} alerts
        </h1>
      </header>

      {alerts.length === 0 ? (
        <Empty icon="check" title="Nothing needs you right now" note="Alerts appear as adherence, fatigue, and trend data move." />
      ) : (
        <ul className="space-y-3">
          {alerts.map((a) => {
            const client = clients.find((c) => c.id === a.clientId);
            const sev = SEVERITY[a.severity];
            const hasDraft = drafts.some((d) => d.clientId === a.clientId && d.status === 'draft');
            return (
              <li key={a.id}>
                <Card className={`!border-l-4 ${sev.ring}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel-hi text-steel-300">
                      <Icon name={KIND_ICON[a.kind]} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`chip ${sev.chip}`}>{sev.label}</span>
                        <button
                          type="button"
                          onClick={() => openClient(a)}
                          className="text-[13px] font-extrabold underline decoration-hair-hi"
                        >
                          {client?.name ?? 'Client'}
                        </button>
                      </div>
                      <h2 className="mt-1.5 text-[16px] font-extrabold leading-snug tracking-[-0.01em]">{a.title}</h2>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-steel-300">{a.detail}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {hasDraft && (
                          <button type="button" onClick={() => navigate('/messages')} className="btn-steel min-h-[40px] px-3.5 text-[13px]">
                            <Icon name="mail" className="h-4 w-4" />
                            Review the drafted message
                          </button>
                        )}
                        <button type="button" onClick={() => openClient(a)} className="btn-ghost min-h-[40px] px-3.5 text-[13px]">
                          {a.action}
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <RiskRules />
    </div>
  );
}
