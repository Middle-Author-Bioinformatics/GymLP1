import { useEffect, useRef, useState } from 'react';
import { TRAINER } from '../data/clients';
import { SUGGESTED_QUESTIONS } from '../lib/assistant';
import { useStore } from '../lib/store';
import { Icon } from './Icon';

export function ChatButton({ onOpen, unread }: { onOpen: () => void; unread: number }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Ask your coach"
      className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-ink text-volt shadow-lift transition active:scale-95"
    >
      <Icon name="mail" className="h-6 w-6" />
      {unread > 0 && (
        <span className="num absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-volt px-1 text-[11px] font-extrabold text-ink">
          {unread}
        </span>
      )}
    </button>
  );
}

export function ChatSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me, chats, coachJoined, askAssistant } = useStore();
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const messages = chats[me.id] ?? [];

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [open, messages.length, thinking]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function send(value: string) {
    const q = value.trim();
    if (!q) return;
    setText('');
    setThinking(true);
    await askAssistant(q);
    setThinking(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 sm:items-center sm:p-6">
      <div className="flex h-[88vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-lift sm:h-[640px] sm:rounded-3xl">
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-volt">
            <Icon name="bolt" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-extrabold leading-tight">Ask</p>
            <p className="truncate text-[11.5px] font-semibold text-slate-500">
              {coachJoined[me.id] ? `${TRAINER.name} is in this chat` : `${TRAINER.name.split(' ')[0]} reads every message`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <Icon name="x" className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {messages.map((m) => {
            if (m.author === 'system') {
              return (
                <p key={m.id} className="py-1 text-center text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                  {m.text}
                </p>
              );
            }
            const mine = m.author === 'client';
            return (
              <div key={m.id} className={mine ? 'flex justify-end' : ''}>
                <div className="max-w-[85%]">
                  {m.author === 'coach' && (
                    <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-teal-dark">
                      {TRAINER.name.split(' ')[0]}
                    </p>
                  )}
                  <div
                    className={`animate-fade-up rounded-2xl px-4 py-2.5 text-[14.5px] leading-relaxed ${
                      mine
                        ? 'rounded-br-md bg-ink text-white'
                        : m.author === 'coach'
                          ? 'rounded-bl-md border-2 border-teal bg-white'
                          : 'rounded-bl-md bg-slate-100'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              </div>
            );
          })}

          {thinking && (
            <div className="flex gap-1.5 px-2 py-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-2 w-2 animate-bounce rounded-full bg-slate-300"
                  style={{ animationDelay: `${i * 120}ms` }}
                />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {messages.length < 4 && (
          <div className="scrollbar-none flex gap-2 overflow-x-auto px-5 pb-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-[12.5px] font-semibold text-slate-600"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
          className="flex gap-2 border-t border-slate-200 p-4"
        >
          <input
            className="field flex-1"
            placeholder="Ask anything"
            aria-label="Message"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" disabled={!text.trim()} className="btn-volt px-4">
            <Icon name="send" className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
