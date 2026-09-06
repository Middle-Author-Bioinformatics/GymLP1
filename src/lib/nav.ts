import type { IconKey } from '../components/Icon';

export interface Tab {
  to: string;
  short: string;
  icon: IconKey;
}

export const CLIENT_TABS: Tab[] = [
  { to: '/', short: 'Today', icon: 'bolt' },
  { to: '/log', short: 'Log', icon: 'dumbbell' },
  { to: '/program', short: 'Program', icon: 'calendar' },
  { to: '/progress', short: 'Progress', icon: 'chart' },
  { to: '/intake', short: 'Intake', icon: 'clipboard' },
];

export const TRAINER_TABS: Tab[] = [
  { to: '/roster', short: 'Roster', icon: 'users' },
  { to: '/chats', short: 'Chats', icon: 'mail' },
  { to: '/videos', short: 'Videos', icon: 'play' },
  { to: '/alerts', short: 'Alerts', icon: 'alert' },
  { to: '/messages', short: 'Outreach', icon: 'send' },
];
