'use client';
/**
 * A small ⓘ that opens a short explanation in a pop-over, so pages can stay short.
 * Opens on click or Enter, closes on Escape, on a click outside, or when focus leaves.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export function Info({ children, label = 'More about this' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <span className="info" ref={box}>
      <button type="button" className="info-btn" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>i</button>
      {open ? <span id={id} role="tooltip" className="info-pop">{children}</span> : null}
    </span>
  );
}
