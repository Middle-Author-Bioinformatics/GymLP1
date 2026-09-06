import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { Card, Empty } from '../components/ui';
import { useStore } from '../lib/store';

export function Messages() {
  const { drafts, clients, sendDraft, dismissDraft } = useStore();
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);

  // Keep local edits, but pick up newly generated drafts.
  useEffect(() => {
    setBodies((prev) => {
      const next = { ...prev };
      for (const d of drafts) if (next[d.id] === undefined) next[d.id] = d.body;
      return next;
    });
  }, [drafts]);

  const open = drafts.filter((d) => d.status === 'draft');
  const sent = drafts.filter((d) => d.status === 'sent');

  return (
    <div className="space-y-5">
      <header>
        <p className="kicker">Written from their numbers · waiting on you</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.035em]">
          {open.length} drafts
        </h1>
      </header>

      {open.length === 0 ? (
        <Empty icon="mail" title="No drafts waiting" note="Drafts are generated when a client drifts, stalls, finishes a block, or their trend leaves target." />
      ) : (
        <ul className="space-y-4">
          {open.map((d) => {
            const client = clients.find((c) => c.id === d.clientId);
            return (
              <li key={d.id}>
                <Card>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-[12.5px] font-extrabold text-volt">
                      {client?.avatarInitials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-extrabold leading-tight">{client?.name}</p>
                      <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">{d.reason}</p>
                    </div>
                    <span className="chip bg-slate-100 text-slate-600">Draft</span>
                  </div>

                  <p className="mt-3 text-[14px] font-extrabold">{d.subject}</p>

                  <div className="mt-2">
                    <label className="sr-only" htmlFor={`body-${d.id}`}>
                      Message
                    </label>
                    <textarea
                      id={`body-${d.id}`}
                      rows={9}
                      className="field text-[13.5px] leading-relaxed"
                      value={bodies[d.id] ?? d.body}
                      onChange={(e) => setBodies((b) => ({ ...b, [d.id]: e.target.value }))}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setSending(d.id);
                        await sendDraft(d.id);
                        setSending(null);
                      }}
                      disabled={sending === d.id}
                      className="btn-volt min-h-[44px] px-4 text-[14px]"
                    >
                      {sending === d.id ? 'Sending…' : 'Send it'}
                      {sending !== d.id && <Icon name="send" className="h-4 w-4" />}
                    </button>
                    <button type="button" onClick={() => dismissDraft(d.id)} className="btn-ghost min-h-[44px] px-4 text-[14px]">
                      Not now
                    </button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {sent.length > 0 && (
        <section>
          <h2 className="kicker">Sent this session</h2>
          <ul className="mt-2 space-y-2">
            {sent.map((d) => {
              const client = clients.find((c) => c.id === d.clientId);
              return (
                <li key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <Icon name="check" className="h-4 w-4 shrink-0 text-volt-dark" strokeWidth={2.8} />
                  <span className="min-w-0 flex-1 truncate text-[13.5px]">
                    <strong>{client?.name}</strong> — {d.subject}
                  </span>
                  <span className="chip bg-volt-soft text-[#4B6A00]">Sent</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

    </div>
  );
}
