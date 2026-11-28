import { actLayer } from '@entoli/sdk/skill';
import { desc, eq } from 'drizzle-orm';
import { integrations } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { getUsage } from '@/lib/apps';
import { checklist } from '@/lib/checklist';
import { PLANS } from '@/lib/plans';
import { latestSandbox } from '@/lib/sandbox-boot';
import { GettingStarted } from './GettingStarted';
import { StudioBar } from './StudioBar';
import { Tabs } from './Tabs';

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { app, db, skill } = await loadApp(params);
  const plan = PLANS[app.plan];
  const [latest] = await db.select().from(integrations).where(eq(integrations.appId, app.id)).orderBy(desc(integrations.createdAt)).limit(1);
  const usage = await getUsage(db, app.id);
  const [sbx] = await latestSandbox(db, app.id);
  const progress = await checklist(db, app);
  const voiceTool = plan.voiceToolTurns > 0 && (process.env.NODE_ENV !== 'production' || app.subscriptionStatus === 'active' || app.subscriptionStatus === 'trialing' || app.subscriptionStatus === 'past_due');
  return (
    <div>
      <div className="kicker"><a href="/dashboard">Apps</a> / {plan.name}</div>
      <h1>{app.name}</h1>
      <div className="muted mono">{app.origin?.kind === 'blank' ? 'a project started from empty' : app.origin?.kind === 'rebuild' ? `rebuilding ${app.repo}` : app.repo ? `${app.repo}${app.subdir ? `#${app.subdir}` : ''}` : 'no repository yet'} {app.installationId ? '· connected (read-only)' : ''}</div>
      <GettingStarted appId={app.id} steps={progress.steps} />
      <Tabs id={app.id} project={app.origin?.kind === 'blank' || app.origin?.kind === 'rebuild'} />
      {children}
      <StudioBar
        appId={app.id}
        appName={app.name}
        repo={app.repo}
        voiceTool={voiceTool}
        voiceInput={plan.voiceInput}
        liveMinutes={plan.liveMinutes}
        liveUsedSeconds={usage.liveSeconds}
        quota={plan.voiceToolTurns}
        used={usage.toolTurns}
        acts={(skill?.acts ?? []).map((a) => ({ name: a.name, title: a.title ?? a.name, layer: actLayer(skill!, a) }))}
        sandboxId={sbx?.status === 'ready' ? sbx.id : null}
        integration={latest && latest.status !== 'pr_opened' ? { id: latest.id, changes: latest.changes.map((c) => ({ id: c.id, title: c.title, file: c.file, status: c.status })) } : null}
      />
    </div>
  );
}
