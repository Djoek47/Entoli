'use client';
/** The apps, as cards: how far each one is and what comes next. A search field appears once there are many. */
import { useState } from 'react';

export type AppCard = { id: string; name: string; source: string; level: string; percent: number; next: string | null; category: string | null };

export function AppGrid({ apps }: { apps: AppCard[] }) {
  const [q, setQ] = useState('');
  const shown = q.trim() ? apps.filter((a) => `${a.name} ${a.source} ${a.category ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())) : apps;
  return (
    <div className="stack">
      {apps.length > 6 ? (
        <label className="app-search"><span className="sr-only">Find an app</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find among ${apps.length} apps`} />
        </label>
      ) : null}
      <div className="grid apps">
        {shown.map((a) => (
          <a key={a.id} className="card app-card" href={`/dashboard/apps/${a.id}/studio`}>
            <span className="app-top"><strong className="app-name">{a.name}</strong><span className="mono app-pct">{a.percent}%</span></span>
            <span className="muted mono app-meta">{a.source}</span>
            <span className="meter" aria-hidden="true"><i style={{ width: `${a.percent}%` }} /></span>
            <span className="app-foot">
              <span className="app-next">{a.next ? <>Next: {a.next}</> : 'Done: every menu works'}</span>
              <span className="app-tags">{a.category ? <span className="pill">{a.category.split(' (')[0]}</span> : null}<span className="pill">{a.level === 'L3' ? 'Layer 3' : a.level === 'L2' ? 'Layer 2' : 'Layer 1'}</span></span>
            </span>
          </a>
        ))}
      </div>
      {!shown.length ? <p className="muted">No app matches “{q}”.</p> : null}
    </div>
  );
}
