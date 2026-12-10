/** App mark: a quiet village road bending toward the houses. */
export default function BrandLogo() {
  return (
    <div className="brand" aria-label="Down the Road">
      <svg
        className="brand-mark"
        viewBox="0 0 64 64"
        width="64"
        height="64"
        aria-hidden="true"
        focusable="false"
      >
        <rect width="64" height="64" rx="16" fill="currentColor" className="brand-mark-bg" />
        <g fill="none" stroke="var(--accent-ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 46c8-2 12-10 20-10s12 8 20 10" opacity="0.35" />
          <path d="M18 48c6-1 10-7 14-7s8 6 14 7" />
          <path d="M32 41v-7" strokeDasharray="2.5 2.5" />
        </g>
        <g fill="var(--accent-ink)">
          <path d="M22 34h8v10h-8z" opacity="0.95" />
          <path d="M26 30l4 4h-8l4-4z" />
          <path d="M36 32h10v12H36z" opacity="0.95" />
          <path d="M41 27l5 5H36l5-5z" />
          <circle cx="46" cy="22" r="3.2" opacity="0.7" />
        </g>
      </svg>
      <div className="brand-text">
        <span className="brand-name">Down the Road</span>
        <span className="brand-tagline">Neighbourhood stories</span>
      </div>
    </div>
  );
}
