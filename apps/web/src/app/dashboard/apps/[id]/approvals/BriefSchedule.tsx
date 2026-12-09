'use client';
import { useActionState } from 'react';
import { Submit } from '@/components/Submit';
import { briefScheduleAction } from '../../../actions';

export function BriefSchedule({ appId, url, hour }: { appId: string; url: string | null; hour: number | null }) {
  const [state, act] = useActionState(briefScheduleAction.bind(null, appId), null);
  return (
    <form action={act} className="stack" style={{ gap: 8 }}>
      <label>Address of your app&apos;s facts (https)
        <input name="url" type="url" defaultValue={url ?? ''} placeholder="https://yourapp.com/entoli/facts" /></label>
      <label>Hour (UTC)
        <select name="hour" defaultValue={String(hour ?? 8)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
      <div className="row-actions"><Submit className="btn small" pending="Saving…">Save</Submit></div>
      {state?.error ? <p className="error" role="alert">{state.error}</p> : state?.ok ? <p className="muted" role="status">Saved.</p> : null}
    </form>
  );
}
