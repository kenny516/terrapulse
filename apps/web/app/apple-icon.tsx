import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Home screen icon: the brand mark on the site's sky blue. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#C0D5FF',
      }}
    >
      <div
        style={{
          width: 116,
          height: 116,
          borderRadius: 116,
          background: '#000000',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{ width: 42, height: 42, borderRadius: 42, background: '#AFEC96' }} />
      </div>
    </div>,
    size,
  );
}
