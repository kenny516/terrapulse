import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LAND_DOTS } from './land-dots';

/**
 * Shared pieces of the share images (Open Graph): fonts, colors and the dotted globe,
 * drawn the same way as the loading globe of the map (components/GlobeLoader.tsx).
 */

export const OG_SIZE = { width: 1200, height: 630 };

export const OG_COLORS = {
  sky: '#C0D5FF',
  black: '#000000',
  green: '#AFEC96',
  muted: '#33415C',
};

let fonts: Promise<
  { name: string; data: Buffer; weight: 400 | 500 | 600; style: 'normal' }[]
> | null = null;

export function ogFonts() {
  fonts ??= Promise.all(
    ([400, 500, 600] as const).map(async (weight) => ({
      name: 'Outfit',
      data: await readFile(join(process.cwd(), `assets/fonts/outfit-latin-${weight}-normal.woff`)),
      weight,
      style: 'normal' as const,
    })),
  );
  return fonts;
}

export interface GlobePing {
  lon: number;
  lat: number;
  color: string;
  /** Draws a larger marker with rings, for the event a page is about. */
  main?: boolean;
}

const RAD = Math.PI / 180;

let decoded: { lat: number; lon: number }[] | null = null;

function landDots() {
  if (decoded) return decoded;
  const bytes = Buffer.from(LAND_DOTS, 'base64');
  const values = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  decoded = [];
  for (let i = 0; i < values.length; i += 2) {
    decoded.push({ lat: ((values[i] ?? 0) / 100) * RAD, lon: ((values[i + 1] ?? 0) / 100) * RAD });
  }
  return decoded;
}

const f = (n: number) => n.toFixed(1);

/**
 * The dotted globe as an SVG data URL, turned so that `center` faces the viewer.
 * Satori (next/og) draws an <img> with an SVG source much faster than thousands of elements.
 */
export function globeDataUrl({
  size,
  center,
  pings = [],
}: {
  size: number;
  center: { lon: number; lat: number };
  pings?: GlobePing[];
}): string {
  const r = size * 0.47;
  const c = size / 2;
  const rotation = -center.lon * RAD;
  const tilt = Math.max(-60, Math.min(60, center.lat)) * RAD;
  const sinTilt = Math.sin(tilt);
  const cosTilt = Math.cos(tilt);

  const project = (lat: number, lon: number) => {
    const d = lon + rotation;
    const cosD = Math.cos(d);
    const depth = sinTilt * Math.sin(lat) + cosTilt * Math.cos(lat) * cosD;
    const x = c + r * Math.cos(lat) * Math.sin(d);
    const y = c - r * (cosTilt * Math.sin(lat) - sinTilt * Math.cos(lat) * cosD);
    return { x, y, depth };
  };

  const dot = Math.max(0.9, size * 0.0042);
  const parts: string[] = [];
  for (const p of landDots()) {
    const { x, y, depth } = project(p.lat, p.lon);
    if (depth <= 0.02) continue;
    parts.push(
      `<circle cx="${f(x)}" cy="${f(y)}" r="${(dot * (0.55 + 0.45 * Math.sqrt(depth))).toFixed(2)}" fill-opacity="${(0.25 + 0.75 * depth).toFixed(2)}"/>`,
    );
  }

  const markers = pings
    .map((ping) => {
      const { x, y, depth } = project(ping.lat * RAD, ping.lon * RAD);
      if (depth <= 0.1) return '';
      if (ping.main) {
        return [
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.13)}" fill="${ping.color}" fill-opacity="0.16"/>`,
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.085)}" fill="none" stroke="${ping.color}" stroke-opacity="0.55" stroke-width="${f(size * 0.006)}"/>`,
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.045)}" fill="none" stroke="${ping.color}" stroke-opacity="0.9" stroke-width="${f(size * 0.007)}"/>`,
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.024)}" fill="#FFFFFF"/>`,
          `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.016)}" fill="${ping.color}"/>`,
        ].join('');
      }
      return [
        `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.03)}" fill="none" stroke="${ping.color}" stroke-opacity="0.6" stroke-width="${f(size * 0.005)}"/>`,
        `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.014)}" fill="#FFFFFF"/>`,
        `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.009)}" fill="${ping.color}"/>`,
      ].join('');
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<defs>
<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="${((0.96 * 0.47) / 0.51).toFixed(3)}" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
<radialGradient id="ocean" gradientUnits="userSpaceOnUse" cx="${f(c)}" cy="${f(c)}" r="${f(r)}" fx="${f(c - r * 0.35)}" fy="${f(c - r * 0.4)}"><stop offset="0" stop-color="#7FA3F0"/><stop offset="0.6" stop-color="#4C72CC"/><stop offset="1" stop-color="#2C4FA3"/></radialGradient>
<radialGradient id="shade" gradientUnits="userSpaceOnUse" cx="${f(c)}" cy="${f(c)}" r="${f(r)}" fx="${f(c - r * 0.4)}" fy="${f(c - r * 0.45)}"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.28"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.85" stop-color="#0A1E50" stop-opacity="0.06"/><stop offset="1" stop-color="#0A1E50" stop-opacity="0.28"/></radialGradient>
</defs>
<circle cx="${f(c)}" cy="${f(c)}" r="${f(size * 0.51)}" fill="url(#glow)"/>
<circle cx="${f(c)}" cy="${f(c)}" r="${f(r)}" fill="url(#ocean)"/>
<g fill="#FFFFFF">${parts.join('')}</g>
${markers}
<circle cx="${f(c)}" cy="${f(c)}" r="${f(r)}" fill="url(#shade)"/>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

/** Brand mark and name, as in the site header. */
export function OgBrand({ size = 34 }: { size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.4 }}>
      <div
        style={{
          width: size,
          height: size,
          borderRadius: size,
          background: OG_COLORS.black,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: size * 0.36,
            height: size * 0.36,
            borderRadius: size,
            background: OG_COLORS.green,
          }}
        />
      </div>
      <div style={{ fontSize: size * 0.82, fontWeight: 600 }}>Terrapulse</div>
    </div>
  );
}
