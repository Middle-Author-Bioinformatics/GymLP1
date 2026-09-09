/**
 * Iron Lion marks.
 *
 * `Logo` is a simplified inline SVG of the brand artwork — a flame silhouette
 * carrying a loaded bar. Drawn as flat shapes so it survives 20px in a nav bar,
 * where the full raster mark turns to mud.
 *
 * `LogoMark` is the real artwork, for anywhere it can run 48px or larger.
 */

export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      {/* Flame */}
      <path
        d="M20 2.4c1.9 4.6 4.3 6.6 5.9 9.5.7-1.3.9-2.6.8-4.2 2.6 2.4 4.3 5.4 4.6 8.6 1.2-.7 2-1.7 2.5-3 1.4 2.4 2 4.9 2 7.4 0 7.6-5.6 13.9-15.8 17.1C9.8 34.6 4.2 28.3 4.2 20.7c0-2.5.6-5 2-7.4.5 1.3 1.3 2.3 2.5 3 .3-3.2 2-6.2 4.6-8.6-.1 1.6.1 2.9.8 4.2 1.6-2.9 4-4.9 5.9-9.5Z"
        fill="#FF2A36"
      />
      {/* Loaded bar — two chunky plates only, so it survives 20px */}
      <g fill="#DCE3EC">
        <rect x="17.2" y="18.2" width="5.6" height="3.4" rx="1.1" />
        <rect x="11.9" y="13.9" width="4.4" height="12" rx="1.6" />
        <rect x="23.7" y="13.9" width="4.4" height="12" rx="1.6" />
      </g>
    </svg>
  );
}

export function LogoMark({ className = 'h-14 w-14' }: { className?: string }) {
  return (
    <img
      src="./iron-lion-mark.png"
      alt="Iron Lion Training"
      className={className}
      width={512}
      height={512}
      loading="lazy"
    />
  );
}
