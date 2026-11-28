'use client';
/** Your running app in a phone or a desktop window, with the screens from the map one tap away. */
import { useState } from 'react';

export function Frame({ url, screens }: { url: string; screens: { id: string; title: string; path: string }[] }) {
  const [device, setDevice] = useState<'phone' | 'desktop'>('phone');
  const [path, setPath] = useState(screens[0]?.path ?? '/');
  return (
    <div className="stack">
      <div className="row-actions">
        <div className="seg" role="group" aria-label="Device">
          <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}>Phone</button>
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Desktop</button>
        </div>
        {screens.length > 1 ? (
          <div className="seg" role="group" aria-label="Screen">
            {screens.slice(0, 6).map((s) => <button key={s.id} type="button" aria-pressed={path === s.path} onClick={() => setPath(s.path)}>{s.title}</button>)}
          </div>
        ) : null}
        <a className="btn ghost small" href={`${url}${path}`} target="_blank" rel="noreferrer">Open in a tab ↗</a>
      </div>
      {device === 'phone' ? (
        <div className="phone" style={{ maxWidth: 340 }}>
          <div className="phone-notch" aria-hidden="true" />
          <iframe key={path} title="Your app in the sandbox" src={`${url}${path}`} className="phone-screen" style={{ top: 34, height: 'calc(100% - 34px)' }} allow="microphone" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
        </div>
      ) : (
        <div className="desk">
          <div className="desk-bar" aria-hidden="true"><i /><i /><i /><span className="mono">{path}</span></div>
          <iframe key={path} title="Your app in the sandbox" src={`${url}${path}`} allow="microphone" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
        </div>
      )}
    </div>
  );
}
