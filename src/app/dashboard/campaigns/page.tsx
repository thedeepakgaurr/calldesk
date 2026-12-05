import Link from 'next/link';
import { Plus, Megaphone, Target } from 'lucide-react';
import { pool } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { Card, CardBody } from '@/components/ui/Card';
import { CampaignStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { getCampaignGoalSummaries } from '@/lib/goals';
import type { CampaignRow } from '@/types';
import { normalizeBillingPulse } from '@/types';

export default async function CampaignsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const [rows] = await pool.query(
    `SELECT c.*, a.name as agent_name, a.deliverables as agent_deliverables
     FROM campaigns c JOIN agents a ON a.id = c.agent_id
     WHERE c.user_id = ? ORDER BY c.created_at DESC`,
    [user.id]
  );
  const campaigns = rows as (CampaignRow & { agent_name: string; agent_deliverables?: unknown })[];
  const goalSummaries = await getCampaignGoalSummaries(campaigns);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Campaigns</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {campaigns.length ? `${campaigns.length} campaign${campaigns.length === 1 ? '' : 's'} · bulk-dial through your agents` : 'Bulk-dial a list of contacts through one of your agents.'}
          </p>
        </div>
        <Link href="/dashboard/campaigns/new">
          <Button size="sm">
            <Plus className="size-3.5" />
            New campaign
          </Button>
        </Link>
      </div>

      <Card>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Campaign</th>
                  <th className="px-5 py-2.5 font-medium">Agent</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium">Progress</th>
                  <th className="px-5 py-2.5 font-medium">Goals</th>
                  <th className="px-5 py-2.5 text-right font-medium">Cost</th>
                  <th className="px-5 py-2.5 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const pct = c.total_contacts > 0 ? Math.min(100, Math.round((c.completed_calls / c.total_contacts) * 100)) : 0;
                  return (
                  <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-hover transition-colors">
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2">
                        <Link href={`/dashboard/campaigns/${c.id}`} className="font-medium text-foreground hover:text-primary">
                          {c.name}
                        </Link>
                        {c.type === 'api' ? (
                          <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                            API
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground border border-border">
                            CSV
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-2.5 text-muted-foreground">{c.agent_name}</td>
                    <td className="px-5 py-2.5">
                      <CampaignStatusBadge status={c.status} />
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-black/[0.06]">
                          <div
                            className="h-full rounded-full bg-primary/70"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {c.completed_calls}/{c.total_contacts} · {c.connected_calls} connected
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-2.5 text-xs tabular-nums">
                      {(() => {
                        const gs = goalSummaries.get(c.id);
                        if (!gs || !gs.hasGoal) {
                          return <span className="text-muted-foreground" title="No primary goal tagged on agent">—</span>;
                        }
                        const denom = c.connected_calls > 0 ? c.connected_calls : c.total_contacts;
                        const pct = denom > 0 ? Math.round((gs.achievedCount / denom) * 100) : 0;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              gs.achievedCount > 0
                                ? 'bg-success-soft text-success'
                                : 'bg-muted text-muted-foreground'
                            }`}
                            title={`${gs.goalLabel}${gs.goalTarget ? ` = ${gs.goalTarget}` : ''}`}
                          >
                            <Target className="size-3" />
                            {gs.achievedCount} ({pct}%)
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-2.5 text-right text-xs text-muted-foreground tabular-nums">{formatCurrency(Number(c.total_cost))}</td>
                    <td className="px-5 py-2.5 text-xs text-muted-foreground">{formatDateTime(c.created_at)}</td>
                  </tr>
                  );
                })}
                {campaigns.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-0">
                      <EmptyState
                        icon={Megaphone}
                        title="No campaigns yet"
                        description={`Upload a contact list, pick an agent, and start dialing. Campaign calls are billed per ${normalizeBillingPulse(user.billing_pulse_seconds)}s connected pulse.`}
                        action={
                          <Link href="/dashboard/campaigns/new">
                            <Button size="sm">Create your first campaign</Button>
                          </Link>
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
