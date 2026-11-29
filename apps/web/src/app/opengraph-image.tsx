import { ImageResponse } from 'next/og';

export const alt = 'Entoli: your app, by voice.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The card people see when the site is shared: the mark, the promise, nothing else. */
export default function Image() {
  const bar = (h: number) => <div style={{ width: 18, height: h, borderRadius: 9, background: '#A6E01C' }} />;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 96px', background: '#0E0F0C', color: '#FAFAF7', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ fontSize: 96, fontWeight: 700, lineHeight: 1, marginRight: 10 }}>{'>'}</div>
          {bar(44)}{bar(84)}{bar(60)}
          <div style={{ fontSize: 64, fontWeight: 700, marginLeft: 24, letterSpacing: -2 }}>Entoli</div>
        </div>
        <div style={{ fontSize: 88, fontWeight: 800, letterSpacing: -4, marginTop: 56, lineHeight: 1 }}>Your app, by voice.</div>
        <div style={{ fontSize: 34, marginTop: 28, color: 'rgba(250,250,247,.7)' }}>Entoli learns your app, asks you about it, and ships voice menus into your code.</div>
      </div>
    ),
    size,
  );
}
