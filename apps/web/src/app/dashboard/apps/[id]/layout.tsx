import { actLayer } from '@entoli/sdk/skill';
import { desc, eq } from 'drizzle-orm';
import { integrations } from '@/db/schema';
import { loadApp } from '@/lib/app-page';
import { getUsage } from '@/lib/apps';
import { PLANS } from '@/lib/plans';
import { isAdmin, subscribed, tokensEnforced } from '@/lib/credits';
import { latestSandbox } from '@/lib/sandbox-boot';
import { StudioBar } from './StudioBar';
import { Tabs } from './Tabs';

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { app, db, skill, user } = await loadApp(params);
  const plan = PLANS[app.plan];
  const [latest] = await db.select().from(integrations).where(eq(integrations.appId, app.id)).orderBy(desc(integrations.createdAt)).limit(1);
  const usage = await getUsage(db, app.id);
  const [sbx] = await latestSandbox(db, app.id);
  // Voice belongs to the account: members (and admins) can run the whole dashboard by voice.
  const voiceTool = isAdmin(user) || subscribed(user) || !tokensEnforced();
  return (
    <div>
      <div className="kicker"><a href="/dashboard">Apps</a></div>
      <h1>{app.name}</h1>
      <div className="muted mono">{app.origin?.kind === 'blank' ? 'a project started from empty' : app.origin?.kind === 'rebuild' ? `rebuilding ${app.repo}` : app.repo ? `${app.repo}${app.subdir ? `#${app.subdir}` : ''}` : 'no repository yet'} {app.installationId ? '· connected (read-only)' : ''}</div>
      <Tabs id={app.id} project={app.origin?.kind === 'blank' || app.origin?.kind === 'rebuild'} />
      {children}
      <StudioBar
        appId={app.id}
        appName={app.name}
        repo={app.repo}
        voiceTool={voiceTool}
        voiceInput={plan.voiceInput}
        liveMinutes={voiceTool ? Math.max(plan.liveMinutes, PLANS.l2.liveMinutes) : 0}
        liveUsedSeconds={usage.liveSeconds}
        quota={plan.voiceToolTurns}
        used={usage.toolTurns}
        acts={(skill?.acts ?? []).map((a) => ({ name: a.name, title: a.title ?? a.name, layer: actLayer(skill!, a) }))}
        sandboxId={sbx?.status === 'ready' ? sbx.id : null}
        mergeable={latest && latest.status === 'pr_opened' ? latest.id : null}
        integration={latest && latest.status !== 'pr_opened' && latest.status !== 'merged' ? { id: latest.id, changes: latest.changes.map((c) => ({ id: c.id, title: c.title, file: c.file, status: c.status })) } : null}
      />
    </div>
  );
}
