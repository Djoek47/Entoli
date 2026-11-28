'use client';
/**
 * A select that saves itself: choosing an option submits its form. Without
 * JavaScript it falls back to a visible "Set" button, so it always works.
 */
import { useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Submit } from './Submit';

type Option = { value: string; label: string; disabled?: boolean };

function Saving() {
  const { pending } = useFormStatus();
  return <span role="status" aria-live="polite" className="muted" style={{ fontSize: 12, minWidth: 52 }}>{pending ? <><span className="spin" aria-hidden="true" /> Saving…</> : null}</span>;
}

export function AutoSelect({ name, defaultValue, options, label, button = 'Set' }: { name: string; defaultValue: string; options: Option[]; label: string; button?: string }) {
  const [js, setJs] = useState(false);
  useEffect(() => setJs(true), []);
  return (
    <>
      <select
        name={name} defaultValue={defaultValue} aria-label={label}
        style={{ minHeight: 32, padding: '4px 8px', width: 'auto' }}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
      {js ? <Saving /> : <Submit className="btn small">{button}</Submit>}
    </>
  );
}
