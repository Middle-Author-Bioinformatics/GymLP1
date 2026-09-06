export type IconKey =
  | 'bolt'
  | 'dumbbell'
  | 'calendar'
  | 'chart'
  | 'clipboard'
  | 'users'
  | 'alert'
  | 'mail'
  | 'check'
  | 'arrow'
  | 'x'
  | 'clock'
  | 'moon'
  | 'flame'
  | 'swap'
  | 'trophy'
  | 'scale'
  | 'send'
  | 'shield'
  | 'plus'
  | 'minus'
  | 'play'
  | 'pause'
  | 'info';

const PATHS: Record<IconKey, JSX.Element> = {
  bolt: <path d="M13 3 5 14h5l-1 7 8-11h-5z" />,
  dumbbell: (
    <>
      <path d="M4 10v4M7 8v8M17 8v8M20 10v4M7 12h10" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="16" rx="2.5" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M6 16l4-5 3 3 5-7" />
    </>
  ),
  clipboard: (
    <>
      <rect x="6" y="4" width="12" height="17" rx="2.5" />
      <path d="M10 4V3h4v1M9.5 10h5M9.5 14h5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M3 20c0-3.4 2.8-5.2 6-5.2s6 1.8 6 5.2" />
      <path d="M16 5.5a3 3 0 0 1 0 6M17.5 20c0-2.4-.9-3.9-2.2-4.8" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17h.01" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  check: <path d="M5 13l4.5 4.5L19 7" />,
  arrow: <path d="M5 12h13m-5-6 6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
  flame: (
    <>
      <path d="M12 3c3 4 6 5.5 6 9a6 6 0 0 1-12 0c0-2 1-3.5 2.5-5 .5 1.5 1.5 2 2.5 2 0-2-1-4 1-6z" />
    </>
  ),
  swap: <path d="M4 8h13l-3-3m3 3-3 3M20 16H7l3-3m-3 3 3 3" />,
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5.5a2.5 2.5 0 0 0 2.5 3M16 6h2.5a2.5 2.5 0 0 1-2.5 3" />
      <path d="M12 13v3M9 20h6M10 20l.5-4h3l.5 4" />
    </>
  ),
  scale: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="3" />
      <path d="M9 9h6M12 13v3" />
    </>
  ),
  send: <path d="M4 12l16-8-6 16-3-6z" />,
  shield: (
    <>
      <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  play: <path d="M8 5l11 7-11 7z" />,
  pause: <path d="M9 5v14M15 5v14" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
};

export function Icon({
  name,
  className = 'h-5 w-5',
  strokeWidth = 1.9,
}: {
  name: IconKey;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
