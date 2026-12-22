import { ImageResponse } from 'next/og';
import type { HazardEvent, SeverityLevel } from 'terrapulse';
import { getEvents } from '@/lib/events-cache';
import { describeEvent, formatShortDate, keyFigures, SEVERITY, SOURCE_NAME } from '@/lib/hazards';
import { globeDataUrl, OG_COLORS, OG_SIZE, OgBrand, ogFonts } from '@/lib/og';

export const alt = 'Événement naturel sur Terrapulse';
export const size = OG_SIZE;
export const contentType = 'image/png';
export const revalidate = 3600;

const SEVERITY_TEXT: Record<SeverityLevel, string> = {
  low: 'Gravité faible',
  moderate: 'Gravité modérée',
  high: 'Gravité élevée',
};

/** Where to put the marker: the point, the latest track position or the first corner of the area. */
function anchor(event: HazardEvent): { lon: number; lat: number } {
  const g = event.geometry;
  const point =
    g.type === 'Point'
      ? g.coordinates
      : g.type === 'LineString'
        ? g.coordinates[g.coordinates.length - 1]
        : g.coordinates[0]?.[0];
  return { lon: point?.[0] ?? 0, lat: point?.[1] ?? 0 };
}

function Chip({ children, dot }: { children: string; dot?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        height: 52,
        padding: '0 22px',
        borderRadius: 52,
        background: 'rgba(255, 255, 255, 0.8)',
        fontSize: 24,
        fontWeight: 500,
      }}
    >
      {dot && <div style={{ width: 14, height: 14, borderRadius: 14, background: dot }} />}
      {children}
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const result = await getEvents();
  const event = result.events.find((e) => e.id === id);
  const fonts = await ogFonts();

  if (!event) {
    const globe = globeDataUrl({ size: 620, center: { lon: 45, lat: 8 } });
    return new ImageResponse(
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: OG_COLORS.sky,
          fontFamily: 'Outfit',
          position: 'relative',
        }}
      >
        <OgBrand />
        <div style={{ fontSize: 76, fontWeight: 500, width: 560, letterSpacing: -2 }}>
          Événement naturel
        </div>
        {/* biome-ignore lint/performance/noImgElement: rendered by next/og, not in a browser */}
        <img
          src={globe}
          width={620}
          height={620}
          alt=""
          style={{ position: 'absolute', right: -40, top: 5 }}
        />
      </div>,
      { ...size, fonts },
    );
  }

  const { label, place } = describeEvent(event);
  const level = event.severity.level;
  const color = SEVERITY[level].color;
  const figures = keyFigures(event.metrics)
    .filter((fig) => !label.includes(fig.value))
    .slice(0, 3);
  const sources = event.sources.map((s) => SOURCE_NAME[s.source] ?? s.source).join(', ');
  // An earthquake is over as soon as it happens: its status says nothing useful.
  const status =
    event.hazard === 'earthquake'
      ? null
      : event.status === 'ended'
        ? 'Terminé'
        : event.status === 'ongoing'
          ? 'En cours'
          : null;
  const globe = globeDataUrl({
    size: 640,
    center: anchor(event),
    pings: [{ ...anchor(event), color, main: true }],
  });

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: OG_COLORS.sky,
        fontFamily: 'Outfit',
        color: OG_COLORS.black,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: rendered by next/og, not in a browser */}
      <img
        src={globe}
        width={640}
        height={640}
        alt=""
        style={{ position: 'absolute', right: -70, top: -5 }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 0 64px 72px',
          width: 660,
        }}
      >
        <OgBrand />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <Chip dot={color}>{SEVERITY_TEXT[level]}</Chip>
            {status && (
              <Chip dot={event.status === 'ongoing' ? '#3FA34D' : '#9AA3B5'}>{status}</Chip>
            )}
          </div>
          <div
            style={{
              fontSize: label.length > 13 ? 64 : 80,
              fontWeight: 500,
              lineHeight: 1.02,
              letterSpacing: -2,
            }}
          >
            {label}
          </div>
          {place && (
            <div style={{ fontSize: 34, lineHeight: 1.25, color: OG_COLORS.muted }}>
              {place.length > 60 ? `${place.slice(0, 58)}…` : place}
            </div>
          )}
          {figures.length > 0 && (
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              {figures.map((fig) => (
                <div
                  key={fig.label}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '12px 20px',
                    borderRadius: 20,
                    background: '#FFFFFF',
                  }}
                >
                  <div style={{ fontSize: 18, color: OG_COLORS.muted }}>{fig.label}</div>
                  <div style={{ fontSize: 28, fontWeight: 600 }}>{fig.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ fontSize: 22, color: OG_COLORS.muted }}>
          {`Début le ${formatShortDate(event.startedAt)} · Source : ${sources}`}
        </div>
      </div>
    </div>,
    { ...size, fonts },
  );
}
