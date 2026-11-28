'use client';
/**
 * A button that opens a dialog (the native <dialog>: focus trapped, Escape closes, the page behind is inert).
 * Used for forms and details that do not need to be on the page all the time.
 */
import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({ trigger, title, children, className = 'btn', open: startOpen = false }: { trigger: ReactNode; title: string; children: ReactNode; className?: string; open?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (startOpen) ref.current?.showModal(); }, [startOpen]);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>{trigger}</button>
      <dialog ref={ref} className="dialog" aria-label={title} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="dialog-head">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button type="button" className="btn ghost small" aria-label="Close" onClick={() => ref.current?.close()}>✕</button>
        </div>
        <div className="dialog-body">{children}</div>
      </dialog>
    </>
  );
}
