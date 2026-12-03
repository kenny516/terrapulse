'use client';

import { useEffect, useRef } from 'react';
import { LAND_DOTS } from '@/lib/land-dots';

export interface Ping {
  lon: number;
  lat: number;
  color: string;
}

/** Shown until real events are known: a few places, in the severity colors. */
const SAMPLE_PINGS: Ping[] = [
  { lon: 41, lat: -17, color: '#F2552C' },
  { lon: 101, lat: -3, color: '#F7A541' },
  { lon: 15, lat: 37.7, color: '#F7A541' },
  { lon: -72, lat: 19, color: '#AFEC96' },
  { lon: 140, lat: 36, color: '#F2552C' },
  { lon: -71, lat: -33, color: '#AFEC96' },
  { lon: 88, lat: 23, color: '#F7A541' },
];

const RAD = Math.PI / 180;
const TILT = 18 * RAD; // shows a bit more of the northern hemisphere
const SPEED = 10 * RAD; // radians per second
const PING_PERIOD = 2.6; // seconds

interface Dots {
  sinLat: Float32Array;
  cosLat: Float32Array;
  lon: Float32Array;
}

let dots: Dots | null = null;

/** Land points, decoded once: Int16 pairs (latitude × 100, longitude × 100). */
function landDots(): Dots {
  if (dots) return dots;
  const bytes = Uint8Array.from(atob(LAND_DOTS), (c) => c.charCodeAt(0));
  const values = new Int16Array(bytes.buffer);
  const n = values.length / 2;
  dots = { sinLat: new Float32Array(n), cosLat: new Float32Array(n), lon: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const lat = ((values[2 * i] ?? 0) / 100) * RAD;
    dots.sinLat[i] = Math.sin(lat);
    dots.cosLat[i] = Math.cos(lat);
    dots.lon[i] = ((values[2 * i + 1] ?? 0) / 100) * RAD;
  }
  return dots;
}

function draw(
  ctx: CanvasRenderingContext2D,
  size: number,
  rotation: number,
  time: number,
  pings: Ping[],
  tilt = TILT,
) {
  // Globe radius: 47 % of the canvas, the rest is room for the atmosphere.
  const r = size * 0.47;
  const cx = size / 2;
  const cy = size / 2;
  const sinTilt = Math.sin(tilt);
  const cosTilt = Math.cos(tilt);
  ctx.clearRect(0, 0, size, size);

  // Atmosphere: a soft light just outside the edge.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.085);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.085, 0, Math.PI * 2);
  ctx.fill();

  // Ocean.
  const ocean = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  ocean.addColorStop(0, '#7FA3F0');
  ocean.addColorStop(0.6, '#4C72CC');
  ocean.addColorStop(1, '#2C4FA3');
  ctx.fillStyle = ocean;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Land, as dots: brighter and bigger facing us, fading toward the edge.
  const { sinLat, cosLat, lon } = landDots();
  const dot = Math.max(0.9, size * 0.0042);
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < lon.length; i++) {
    const d = (lon[i] ?? 0) + rotation;
    const cl = cosLat[i] ?? 0;
    const sl = sinLat[i] ?? 0;
    const cosD = Math.cos(d);
    const depth = sinTilt * sl + cosTilt * cl * cosD; // > 0: visible side
    if (depth <= 0.02) continue;
    const x = cx + r * cl * Math.sin(d);
    const y = cy - r * (cosTilt * sl - sinTilt * cl * cosD);
    ctx.globalAlpha = 0.25 + 0.75 * depth;
    ctx.beginPath();
    ctx.arc(x, y, dot * (0.55 + 0.45 * Math.sqrt(depth)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Events: a dot with a ring spreading out, each one at its own time.
  pings.forEach((ping, index) => {
    const lat = ping.lat * RAD;
    const d = ping.lon * RAD + rotation;
    const cosD = Math.cos(d);
    const depth = sinTilt * Math.sin(lat) + cosTilt * Math.cos(lat) * cosD;
    if (depth <= 0.1) return;
    const x = cx + r * Math.cos(lat) * Math.sin(d);
    const y = cy - r * (cosTilt * Math.sin(lat) - sinTilt * Math.cos(lat) * cosD);
    const phase = (time / PING_PERIOD + index * 0.37) % 1;
    const fade = Math.min(1, (depth - 0.1) * 4);

    ctx.globalAlpha = (1 - phase) * 0.9 * fade;
    ctx.strokeStyle = ping.color;
    ctx.lineWidth = Math.max(1, size * 0.005);
    ctx.beginPath();
    ctx.arc(x, y, size * (0.012 + phase * 0.05), 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = fade;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.014, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ping.color;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.009, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // Light from the top left and a darker rim, for volume.
  const shade = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 0, cx, cy, r);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  shade.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(0.85, 'rgba(10, 30, 80, 0.06)');
  shade.addColorStop(1, 'rgba(10, 30, 80, 0.28)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Turning globe made of land dots, with events pulsing on it.
 * Shown while the map library and the satellite imagery load.
 */
export function GlobeLoader({
  size,
  done = false,
  className = '',
  pings,
  center,
}: {
  /** Fixed view centered on [longitude, latitude] (mini-globe); turning globe otherwise. */
  center?: [number, number];
  /** Diameter in pixels; leave out to size it with CSS. */
  size?: number;
  done?: boolean;
  className?: string;
  /** Events to show; sample places until real ones are known. */
  pings?: Ping[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ pings: pings?.length ? pings : SAMPLE_PINGS, done, center });
  state.current = { pings: pings?.length ? pings : SAMPLE_PINGS, done, center };

  useEffect(() => {
    const element = canvas.current;
    const container = box.current;
    const ctx = element?.getContext('2d');
    if (!element || !container || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let frame = 0;
    let doneAt = 0;
    const start = performance.now();
    // Africa and the Indian Ocean face us first, as on the map.
    const first = -30 * RAD;

    const render = (now: number) => {
      const t = (now - start) / 1000;
      const fixed = state.current.center;
      const rotation = fixed ? -fixed[0] * RAD : first - (still ? 0 : t * SPEED);
      const tilt = fixed ? Math.max(-60, Math.min(60, fixed[1])) * RAD : TILT;
      if (width > 0) draw(ctx, width, rotation, still ? 0.4 : t, state.current.pings, tilt);
    };
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.round(container.clientWidth * dpr);
      element.width = width;
      element.height = width;
      render(performance.now());
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const tick = (now: number) => {
      render(now);
      // Keep drawing during the fade-out, then stop.
      if (state.current.done) {
        doneAt ||= now;
        if (now - doneAt > 900) return;
      }
      frame = requestAnimationFrame(tick);
    };
    if (!still) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={box}
      className={`globe-loader ${className}`}
      data-done={done}
      style={size ? { width: size, height: size } : undefined}
      aria-hidden="true"
    >
      <canvas ref={canvas} />
    </div>
  );
}
