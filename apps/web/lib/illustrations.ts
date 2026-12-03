import type { HazardType } from 'terrapulse';

/**
 * Animated illustrations placed on the zoomed map at the event's position.
 * Static SVG markup (no user data inside), animated with CSS (see .illu-* in globals.css).
 */

const n = (value: number) => Math.round(value * 10) / 10;

/**
 * One spiral arm of a cyclone, from the eye outward, in pieces that get
 * thinner and fainter toward the tail.
 */
function spiralArm(rotation: number) {
  const pieces: string[] = [];
  const steps = 48;
  const perPiece = 8;
  for (let start = 0; start < steps; start += perPiece) {
    const points: string[] = [];
    for (let step = start; step <= start + perPiece; step++) {
      const theta = (step / steps) * 1.9 * Math.PI;
      const radius = 9 + (theta / Math.PI) * 20;
      const angle = theta + rotation;
      points.push(`${n(Math.cos(angle) * radius)},${n(Math.sin(angle) * radius)}`);
    }
    const fade = 1 - start / steps;
    const width = n(2 + 5 * fade);
    const opacity = n(0.15 + 0.8 * fade);
    pieces.push(
      `<polyline points="${points.join(' ')}" class="arm-glow" stroke-width="${n(width * 3)}" stroke-opacity="${n(opacity * 0.3)}"/>` +
        `<polyline points="${points.join(' ')}" class="arm" stroke-width="${width}" stroke-opacity="${opacity}"/>`,
    );
  }
  return pieces.join('');
}

function cyclone(southern: boolean) {
  const arms = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map(spiralArm).join('');
  // Arms open outward against the turning direction; mirrored in the southern hemisphere.
  return `
<svg viewBox="-55 -55 110 110" class="illu-svg">
  <g class="illu-spin ${southern ? 'cw' : 'ccw'}">
    <g transform="${southern ? 'scale(1,-1)' : ''}">${arms}</g>
  </g>
  <circle r="10" class="eye-wall"/>
  <circle r="5.5" class="eye"/>
</svg>`;
}

const earthquake = `
<svg viewBox="-60 -60 120 120" class="illu-svg">
  <circle r="56" class="wave"/>
  <circle r="56" class="wave"/>
  <circle r="56" class="wave"/>
  <path d="M-26 0h10l5-12 8 24 6-16 4 8h19" class="trace"/>
</svg>`;

const volcano = `
<svg viewBox="-40 -80 80 90" class="illu-svg">
  <g class="plume">
    <circle cx="0" cy="-34" r="9" class="puff"/>
    <circle cx="3" cy="-34" r="9" class="puff"/>
    <circle cx="-3" cy="-34" r="9" class="puff"/>
    <circle cx="1" cy="-34" r="9" class="puff"/>
  </g>
  <path d="M-34 8 L-9 -30 Q0 -34 9 -30 L34 8 Z" class="cone"/>
  <path d="M-9 -30 Q0 -34 9 -30 L6 -24 Q0 -27 -6 -24 Z" class="lava"/>
  <path d="M-3 -26 L-6 -8 L-2 -12 L-4 2" class="lava-flow"/>
</svg>`;

const flood = `
<svg viewBox="-50 -50 100 100" class="illu-svg">
  <ellipse rx="44" ry="16" cy="14" class="ripple"/>
  <ellipse rx="44" ry="16" cy="14" class="ripple"/>
  <clipPath id="illu-flood-clip"><circle r="26"/></clipPath>
  <circle r="26" class="flood-disc"/>
  <g clip-path="url(#illu-flood-clip)">
    <path d="M-80 2 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V40 H-80 Z" class="water back"/>
    <path d="M-80 10 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V40 H-80 Z" class="water front"/>
  </g>
  <circle r="26" class="flood-rim"/>
</svg>`;

const wildfire = `
<svg viewBox="-40 -70 80 80" class="illu-svg">
  <circle cx="-6" cy="-40" r="1.8" class="ember"/>
  <circle cx="7" cy="-44" r="1.5" class="ember"/>
  <circle cx="0" cy="-48" r="1.3" class="ember"/>
  <path d="M-22 6 C-30 -10 -18 -22 -14 -34 C-8 -22 -2 -18 0 -8 C2 -26 10 -36 8 -52 C22 -36 30 -20 24 6 Z" class="flame outer"/>
  <path d="M-12 6 C-18 -6 -8 -16 -6 -24 C-2 -14 2 -12 4 -4 C6 -16 12 -22 12 -32 C20 -20 22 -8 16 6 Z" class="flame middle"/>
  <path d="M-4 6 C-8 -2 -2 -8 0 -14 C4 -6 8 -2 6 6 Z" class="flame inner"/>
</svg>`;

const drought = `
<svg viewBox="-60 -60 120 120" class="illu-svg">
  <g class="rays">
    ${Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      return `<line x1="${n(Math.cos(a) * 24)}" y1="${n(Math.sin(a) * 24)}" x2="${n(Math.cos(a) * 34)}" y2="${n(Math.sin(a) * 34)}"/>`;
    }).join('')}
  </g>
  <circle r="18" class="sun"/>
  <path d="M-46 30 q6 -5 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" class="heat"/>
  <path d="M-46 40 q6 -5 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" class="heat"/>
  <path d="M-30 52 l8 -4 l4 5 l10 -6 M8 50 l6 -5 l6 4 l8 -3" class="crack"/>
</svg>`;

/** Marker anchor for each illustration: tall shapes stand on the point. */
export const ILLUSTRATION_ANCHOR: Record<HazardType, 'center' | 'bottom'> = {
  'tropical-cyclone': 'center',
  earthquake: 'center',
  volcano: 'bottom',
  flood: 'center',
  wildfire: 'bottom',
  drought: 'center',
  other: 'center',
};

export function illustrationMarkup(hazard: HazardType, lat: number): string {
  switch (hazard) {
    case 'tropical-cyclone':
      return cyclone(lat < 0);
    case 'earthquake':
      return earthquake;
    case 'volcano':
      return volcano;
    case 'flood':
      return flood;
    case 'wildfire':
      return wildfire;
    case 'drought':
      return drought;
    default:
      return earthquake;
  }
}
