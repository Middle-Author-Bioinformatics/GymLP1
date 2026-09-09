import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { LogoMark } from './components/Logo';
import { IS_LIVE } from './lib/api';
import { TRAINER_TABS } from './lib/nav';
import { useStore } from './lib/store';
import { ChatButton, ChatSheet } from './components/ChatSheet';
import { Alerts } from './pages/Alerts';
import { Chats } from './pages/Chats';
import { Videos } from './pages/Videos';
import { Intake } from './pages/Intake';
import { Log } from './pages/Log';
import { Messages } from './pages/Messages';
import { Program } from './pages/Program';
import { Progress } from './pages/Progress';
import { Roster } from './pages/Roster';
import { Today } from './pages/Today';

function Toasts() {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex animate-fade-up items-center gap-2 rounded-full bg-panel-hi px-4 py-2.5 text-[13px] font-bold text-steel-100 shadow-lift"
        >
          <Icon name="check" className="h-4 w-4 text-red" strokeWidth={2.8} />
          {t.text}
        </div>
      ))}
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-10 border-t border-hair bg-panel">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-8">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-hair bg-ink">
          <LogoMark className="h-14 w-14" />
        </span>
        <div className="min-w-0">
          <p className="display text-[15px] leading-none text-steel-200">Iron Lion Training</p>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-steel-500">
            Demonstration build. Fictional clients, no medical advice, nothing delivered.{' '}
            {IS_LIVE ? 'Connected to AWS.' : 'Local demo mode.'}
          </p>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  const { view, setView, me, chats } = useStore();
  const [chatOpen, setChatOpen] = useState(false);
  const location = useLocation();

  // Keep the header toggle honest on deep links and back-button navigation.
  useEffect(() => {
    const isTrainerRoute = TRAINER_TABS.some((t) => t.to === location.pathname);
    if (isTrainerRoute && view !== 'trainer') setView('trainer');
    if (!isTrainerRoute && view !== 'client') setView('client');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/log" element={<Log />} />
          <Route path="/program" element={<Program />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/intake" element={<Intake />} />
          <Route path="/roster" element={<Roster />} />
          <Route path="/chats" element={<Chats />} />
          <Route path="/videos" element={<Videos />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      {view === 'client' && (
        <>
          <ChatButton
            onOpen={() => setChatOpen(true)}
            unread={(chats[me.id] ?? []).filter((m) => m.author === 'coach').length}
          />
          <ChatSheet open={chatOpen} onClose={() => setChatOpen(false)} />
        </>
      )}
      <Toasts />
    </div>
  );
}
