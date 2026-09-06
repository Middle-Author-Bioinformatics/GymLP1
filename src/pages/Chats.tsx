import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Card, Empty } from '../components/ui';
import { TRAINER } from '../data/clients';
import { useStore } from '../lib/store';

const last = (msgs: { at: string }[]) => (msgs.length ? msgs[msgs.length - 1].at : '');

export function Chats() {
  const { clients, chats, coachJoined, coachReply, joinChat, flagMessage } = useStore();
  const threads = clients
    .map((c) => ({ client: c, messages: chats[c.id] ?? [] }))
    .filter((t) => t.messages.length > 0)
    .sort((a, b) => last(b.messages).localeCompare(last(a.messages)));

  const [openId, setOpenId] = useState<string | null>(threads[0]?.client.id ?? null);
  const [text, setText] = useState('');
  const [correcting, setCorrecting] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const active = threads.find((t) => t.client.id === openId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [active?.messages.length]);

  if (threads.length === 0) {
    return <Empty icon="mail" title="No conversations" note="Client questions appear here as they come in." />;
  }

  async function send() {
    if (!active || !text.trim()) return;
    const body = text;
    setText('');
    await coachReply(active.client.id, body, correcting ?? undefined);
    setCorrecting(null);
  }

  const flaggedCount = threads.reduce(
    (n, t) => n + t.messages.filter((m) => m.flagged && !t.messages.some((x) => x.correctsId === m.id)).length,
    0,
  );

  return (
    <div className="space-y-4">
      <header>
        <p className="kicker">Every client message, mirrored</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.035em]">
          {threads.length} threads
          {flaggedCount > 0 && <span className="ml-2 text-coral-dark">· {flaggedCount} to correct</span>}
        </h1>
      </header>

      <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1">
        {threads.map(({ client, messages }) => {
          const needsFix = messages.some((m) => m.flagged && !messages.some((x) => x.correctsId === m.id));
          const escalated = messages.some((m) => m.escalated);
          return (
            <button
              key={client.id}
              type="button"
              onClick={() => setOpenId(client.id)}
              aria-pressed={openId === client.id}
              className={`shrink-0 rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                openId === client.id ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white'
              }`}
            >
              <span className="flex items-center gap-2 text-[13.5px] font-extrabold">
                {client.name.split(' ')[0]}
                {needsFix && <span className="h-2 w-2 rounded-full bg-coral" />}
                {escalated && !needsFix && <span className="h-2 w-2 rounded-full bg-amber" />}
              </span>
              <span className={`num block text-[11.5px] ${openId === client.id ? 'text-slate-300' : 'text-slate-500'}`}>
                {messages.length} messages
              </span>
            </button>
          );
        })}
      </div>

      {active && (
        <Card>
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="num flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-[12.5px] font-extrabold text-volt">
              {active.client.avatarInitials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-extrabold leading-tight">{active.client.name}</p>
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                {coachJoined[active.client.id] ? 'You are in this thread' : 'Assistant is answering'}
              </p>
            </div>
            {!coachJoined[active.client.id] && (
              <button
                type="button"
                onClick={() => void joinChat(active.client.id)}
                className="btn-volt h-10 min-h-0 px-3.5 text-[13px]"
              >
                Join chat
              </button>
            )}
          </div>

          <div className="max-h-[420px] space-y-3 overflow-y-auto py-3">
            {active.messages.map((m) => {
              if (m.author === 'system') {
                return (
                  <p key={m.id} className="text-center text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                    {m.text}
                  </p>
                );
              }
              const corrected = active.messages.some((x) => x.correctsId === m.id);
              return (
                <div key={m.id} className={m.author === 'client' ? '' : 'pl-6'}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`chip ${
                        m.author === 'client'
                          ? 'bg-slate-100 text-slate-700'
                          : m.author === 'coach'
                            ? 'bg-teal/15 text-teal-dark'
                            : m.flagged
                              ? 'bg-coral text-white'
                              : 'bg-ink text-volt'
                      }`}
                    >
                      {m.author === 'client' ? active.client.name.split(' ')[0] : m.author === 'coach' ? 'You' : 'AI'}
                    </span>
                    {m.escalated && <span className="chip bg-amber-soft text-[#8A5D00]">Escalated</span>}
                    {m.flagged && !corrected && <span className="chip bg-coral-soft text-coral-dark">Needs correction</span>}
                    {m.correctsId && <span className="chip bg-volt-soft text-[#4B6A00]">Correction</span>}
                  </div>
                  <p className="mt-1 text-[14.5px] leading-relaxed">{m.text}</p>
                  {m.sources && (
                    <p className="num mt-1 text-[11.5px] text-slate-500">Grounded in: {m.sources.join(' · ')}</p>
                  )}
                  {m.author === 'ai' && !m.flagged && (
                    <button
                      type="button"
                      onClick={() => {
                        flagMessage(active.client.id, m.id);
                        setCorrecting(m.id);
                      }}
                      className="mt-1 text-[12.5px] font-bold text-coral-dark underline"
                    >
                      Mark inaccurate
                    </button>
                  )}
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          <div className="border-t border-slate-100 pt-3">
            {correcting && (
              <p className="mb-2 text-[12.5px] font-bold text-coral-dark">
                Writing a correction — the client sees this instead of the flagged answer.
              </p>
            )}
            <div className="flex gap-2">
              <input
                className="field flex-1"
                placeholder={`Reply as ${TRAINER.name.split(' ')[0]}`}
                aria-label="Reply"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void send();
                }}
              />
              <button type="button" onClick={() => void send()} disabled={!text.trim()} className="btn-ink px-4">
                <Icon name="send" className="h-4 w-4" />
                <span className="sr-only">Send</span>
              </button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
