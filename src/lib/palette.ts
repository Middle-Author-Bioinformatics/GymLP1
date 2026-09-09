/**
 * Chart colours, in one place.
 *
 * SVG needs literal hex values, so these mirror the Tailwind tokens in
 * tailwind.config.js. If a token changes there, change it here too.
 */
export const CHART = {
  /** Raw daily readings — deliberately dim, because the trend is the signal. */
  raw: '#565E6A',
  /** Smoothed trend line. */
  trend: '#DCE3EC',
  /** The one hue that means "this is the number you came for". */
  accent: '#FF2A36',
  warn: '#FFB020',
  grid: '#23272F',
  axis: '#6F7784',
  page: '#07080A',
} as const;
