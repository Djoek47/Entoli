'use client';
/** A "More" menu: secondary links in a pop-over instead of a long row of tabs. */
import { useEffect, useRef, useState } from 'react';

export function Menu({ label, items, current }: { label: string; items: { href: string; label: string; hint?: string }[]; current?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const active = items.find((i) => current?.startsWith(i.href));
  return (
    <div className="menu" ref={box}>
      <button type="button" className={`menu-btn${active ? ' active' : ''}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{active ? active.label : label} ▾</button>
      {open ? (
        <ul className="menu-pop">
          {items.map((i) => <li key={i.href}><a href={i.href} aria-current={current?.startsWith(i.href) ? 'page' : undefined}><strong>{i.label}</strong>{i.hint ? <span className="muted">{i.hint}</span> : null}</a></li>)}
        </ul>
      ) : null}
    </div>
  );
}
