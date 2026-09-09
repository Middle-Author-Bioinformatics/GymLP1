import { NavLink, useNavigate } from 'react-router-dom';
import { TRAINER } from '../data/clients';
import { CLIENT_TABS, TRAINER_TABS } from '../lib/nav';
import { useStore } from '../lib/store';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { StreakFlame } from './StreakFlame';

export function Header() {
  const { view, setView, me, analytics } = useStore();
  const streak = analytics[me.id]?.weekStreak ?? 0;
  const navigate = useNavigate();
  const tabs = view === 'client' ? CLIENT_TABS : TRAINER_TABS;

  function switchView(next: 'client' | 'trainer') {
    setView(next);
    navigate(next === 'client' ? '/' : '/roster');
  }

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-panel-hi text-steel-100">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Logo className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-extrabold leading-tight tracking-[-0.01em]">
              {TRAINER.businessName}
            </p>
            <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.14em] text-steel-500">
              {view === 'client' ? `${me.name} · client account` : `${TRAINER.name} · coach console`}
            </p>
          </div>

          {view === 'client' && streak > 0 && (
            <span className="mr-1 hidden shrink-0 items-center gap-1 rounded-full border border-hair-hi bg-panel px-2 py-1 sm:inline-flex">
              <StreakFlame weeks={streak} className="h-5 w-5" />
              <span className="num text-[12px] font-extrabold text-steel-200">{streak}w</span>
            </span>
          )}

          <div className="flex shrink-0 items-center rounded-full bg-steel-100/[0.06] p-0.5" role="group" aria-label="Switch point of view">
            {(['client', 'trainer'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => switchView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-3 py-1.5 text-[12px] font-extrabold transition ${
                  view === v ? 'bg-red text-ink' : 'text-steel-400 hover:text-steel-100'
                }`}
              >
                {v === 'client' ? 'Client' : 'Coach'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <nav className="border-b border-hair bg-panel">
        <ul className="scrollbar-none mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2">
          {tabs.map((t) => (
            <li key={t.to} className="shrink-0">
              <NavLink
                to={t.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 border-b-[3px] px-3.5 py-3 text-[13.5px] font-bold transition ${
                    isActive ? 'border-red text-steel-100' : 'border-transparent text-steel-500 hover:text-steel-100'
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
