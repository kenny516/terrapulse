import { ImageResponse } from 'next/og';
import { globeDataUrl, OG_COLORS, OG_SIZE, OgBrand, ogFonts } from '@/lib/og';

export const alt = 'Terrapulse : carte mondiale des événements naturels en cours';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** A few places in the severity colors, as on the loading globe. */
const PINGS = [
  { lon: 41, lat: -17, color: '#F2552C' },
  { lon: 101, lat: -3, color: '#F7A541' },
  { lon: 15, lat: 37.7, color: '#F7A541' },
  { lon: 88, lat: 23, color: '#F7A541' },
  { lon: 30, lat: -2, color: '#AFEC96' },
  { lon: 57, lat: -20, color: '#AFEC96' },
];

export default async function Image() {
  const globe = globeDataUrl({ size: 620, center: { lon: 45, lat: 8 }, pings: PINGS });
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
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 0 64px 72px',
          width: 640,
        }}
      >
        <OgBrand />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 500, lineHeight: 1.02, letterSpacing: -2 }}>
            Événements naturels en cours
          </div>
          <div style={{ fontSize: 30, lineHeight: 1.35, color: OG_COLORS.muted }}>
            Séismes, cyclones, volcans, inondations et feux, en direct des sources officielles.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {['USGS', 'GDACS'].map((source) => (
            <div
              key={source}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: 44,
                padding: '0 18px',
                borderRadius: 44,
                background: 'rgba(255, 255, 255, 0.75)',
                fontSize: 20,
                fontWeight: 500,
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 10, background: '#3FA34D' }} />
              {source}
            </div>
          ))}
        </div>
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
    { ...size, fonts: await ogFonts() },
  );
}
