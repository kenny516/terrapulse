/**
 * Drawn globe with turning meridians, shown until the satellite imagery is there.
 * Pure SVG + CSS: visible from the very first paint, before MapLibre is downloaded.
 */
export function GlobeLoader({
  size,
  done = false,
  className = '',
}: {
  /** Diameter in pixels; leave out to size it with CSS. */
  size?: number;
  done?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`globe-loader ${className}`}
      data-done={done}
      style={size ? { width: size, height: size } : undefined}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
        <defs>
          <radialGradient id="globe-fill" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#E4EDFF" />
            <stop offset="55%" stopColor="#9FB9F2" />
            <stop offset="100%" stopColor="#5F82D2" />
          </radialGradient>
          <radialGradient id="globe-shine" cx="32%" cy="26%" r="40%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <clipPath id="globe-clip">
            <circle cx="50" cy="50" r="49" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="49" fill="url(#globe-fill)" />
        <g clipPath="url(#globe-clip)" fill="none" stroke="#FFFFFF" strokeWidth="0.5">
          <g className="globe-parallels" strokeOpacity="0.45">
            <line x1="0" y1="50" x2="100" y2="50" />
            <ellipse cx="50" cy="30" rx="40" ry="3" />
            <ellipse cx="50" cy="70" rx="40" ry="3" />
            <ellipse cx="50" cy="13" rx="24" ry="1.6" />
            <ellipse cx="50" cy="87" rx="24" ry="1.6" />
          </g>
          <g className="globe-meridians" strokeOpacity="0.6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <ellipse
                key={i}
                className="globe-meridian"
                cx="50"
                cy="50"
                rx="49"
                ry="49"
                style={{ animationDelay: `${-i}s` }}
              />
            ))}
          </g>
          <g className="globe-blips">
            <circle cx="38" cy="58" r="1.6" fill="#F2552C" />
            <circle cx="66" cy="36" r="1.3" fill="#F7A541" />
            <circle cx="56" cy="72" r="1.1" fill="#AFEC96" />
          </g>
        </g>
        <circle cx="50" cy="50" r="49" fill="url(#globe-shine)" />
        <circle
          cx="50"
          cy="50"
          r="49"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.6"
          strokeWidth="0.6"
        />
      </svg>
    </div>
  );
}
