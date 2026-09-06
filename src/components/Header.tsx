import { NavLink, useNavigate } from 'react-router-dom';
import { TRAINER } from '../data/clients';
import { CLIENT_TABS, TRAINER_TABS } from '../lib/nav';
import { useStore } from '../lib/store';
import { Icon } from './Icon';
import { Logo } from './ui';

export function Header() {
  const { view, setView, me } = useStore();
  const navigate = useNavigate();
  const tabs = view === 'client' ? CLIENT_TABS : TRAINER_TABS;

  function switchView(next: 'client' | 'trainer') {
    setView(next);
    navigate(next === 'client' ? '/' : '/roster');
  }

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-ink text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <span className="text-white/10">
            <Logo className="h-9 w-9 shrink-0" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-extrabold leading-tight tracking-[-0.01em]">
              {TRAINER.businessName}
            </p>
            <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-500">
              {view === 'client' ? `${me.name} · client account` : `${TRAINER.name} · coach console`}
            </p>
          </div>

          <div className="flex shrink-0 items-center rounded-full bg-white/10 p-0.5" role="group" aria-label="Switch point of view">
            {(['client', 'trainer'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => switchView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-3 py-1.5 text-[12px] font-extrabold transition ${
                  view === v ? 'bg-volt text-ink' : 'text-slate-300 hover:text-white'
                }`}
              >
                {v === 'client' ? 'Client' : 'Coach'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <nav className="border-b border-slate-200 bg-white">
        <ul className="scrollbar-none mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2">
          {tabs.map((t) => (
            <li key={t.to} className="shrink-0">
              <NavLink
                to={t.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 border-b-[3px] px-3.5 py-3 text-[13.5px] font-bold transition ${
                    isActive ? 'border-volt text-ink' : 'border-transparent text-slate-500 hover:text-ink'
                  }`
                }
              >
                <Icon name={t.icon} className="h-4 w-4" />
                {t.short}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
