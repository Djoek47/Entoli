'use client';
/**
 * Where the Entoli bar lives: a small "Ask Entoli" button in the corner that opens into the bar.
 * Opens on click or "/", closes on Escape or the ✕. It stays open while something is on its stage
 * (a card waiting for a yes) so nothing is hidden mid-way.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Dock({ children, label = 'Ask Entoli' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
      if (e.key === '/' && !typing && !open) { e.preventDefault(); setOpen(true); }
      if (e.key === 'Escape' && open && !panel.current?.querySelector('.entoli-stage:not(:empty)')) setOpen(false);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLInputElement>('input')?.focus();
    document.body.classList.toggle('dock-open', open);
  }, [open]);
  // Live voice or a card on stage keeps it open.
  useEffect(() => {
    const opener = () => setOpen(true);
    const state = (e: Event) => setLive(!!(e as CustomEvent<{ on: boolean }>).detail?.on);
    window.addEventListener('entoli:dock-open', opener);
    window.addEventListener('entoli:live-state', state);
    return () => { window.removeEventListener('entoli:dock-open', opener); window.removeEventListener('entoli:live-state', state); };
  }, []);
  return (
    <>
      <div ref={panel} className={`studio-dock${open ? '' : ' closed'}`} aria-label={label} aria-hidden={!open}>
        <button type="button" className="dock-close" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
        {children}
      </div>
      {!open ? (
        <button type="button" className={`dock-fab${live ? ' live' : ''}`} onClick={() => setOpen(true)} aria-label={live ? 'Listening, microphone on. Open Entoli' : `${label} (press /)`}>
          <span className="mk" aria-hidden="true"><i /><i /><i /></span><span>{live ? 'Listening' : label}</span>
        </button>
      ) : null}
    </>
  );
}
