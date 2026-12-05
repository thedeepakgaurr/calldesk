import Link from 'next/link';
import { Download, Plus, Target } from 'lucide-react';
import { pool } from '@/lib/db';
import { Card, CardBody } from '@/components/ui/Card';
import { CampaignStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { getCampaignGoalSummaries } from '@/lib/goals';
import type { CampaignRow } from '@/types';

interface Row extends CampaignRow {
  user_name: string;
  agent_name: string;
  agent_deliverables?: unknown;
}

async function getCampaigns(status?: string) {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (status) {
    conditions.push('c.status = ?');
    values.push(status);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT c.*, u.name as user_name, a.name as agent_name, a.deliverables as agent_deliverables
     FROM campaigns c JOIN users u ON u.id = c.user_id JOIN agents a ON a.id = c.agent_id
     ${where} ORDER BY c.created_at DESC LIMIT 100`,
    values
  );
  return rows as Row[];
}

const STATUSES = ['processing', 'paused', 'completed', 'failed'];

export default async function AdminCampaignsPage({ searchParams }: PageProps<'/admin/campaigns'>) {
  const { status } = await searchParams;
  const activeStatus = typeof status === 'string' ? status : undefined;
  const campaigns = await getCampaigns(activeStatus);
  const goalSummaries = await getCampaignGoalSummaries(campaigns);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Campaigns</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Every bulk-calling campaign run by your users.</p>
        </div>
        <Link href="/admin/campaigns/new">
          <Button size="sm">
            <Plus className="size-3.5" />
            New campaign
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterPill href="/admin/campaigns" active={!activeStatus} label="All" />
        {STATUSES.map((s) => (
          <FilterPill key={s} href={`/admin/campaigns?status=${s}`} active={activeStatus === s} label={s} />
        ))}
      </div>

      <Card>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-hover/40 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-2 whitespace-nowrap">Campaign</th>
                  <th className="px-4 py-2 whitespace-nowrap">User</th>
                  <th className="px-4 py-2 whitespace-nowrap">Agent</th>
                  <th className="px-4 py-2 whitespace-nowrap">Status</th>
                  <th className="px-4 py-2 whitespace-nowrap">Progress</th>
                  <th className="px-4 py-2 whitespace-nowrap">Goals</th>
                  <th className="px-4 py-2 whitespace-nowrap">Cost</th>
                  <th className="px-4 py-2 whitespace-nowrap">Created</th>
                  <th className="px-4 py-2 whitespace-nowrap">Export</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-hover/60 transition-colors">
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/admin/campaigns/${c.id}`}
                          className="font-medium text-foreground hover:text-primary transition-colors text-xs"
                        >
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
                    <td className="px-4 py-2 whitespace-nowrap text-xs">
                      <Link
                        href={`/admin/users/${c.user_id}`}
                        className="text-muted-foreground hover:text-primary transition-colors"
                      >
                        {c.user_name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{c.agent_name}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <CampaignStatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">
                      {c.completed_calls}/{c.total_contacts} ({c.connected_calls} connected)
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs tabular-nums">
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
                    <td className="px-4 py-2 whitespace-nowrap text-right text-xs text-muted-foreground tabular-nums">{formatCurrency(Number(c.total_cost))}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(c.created_at)}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <a
                        href={`/api/campaigns/${c.id}/export`}
                        title={`Download CSV data for "${c.name}"`}
                        aria-label={`Export campaign ${c.name}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary"
                      >
                        <Download className="size-3.5" />
                        CSV
                      </a>
                    </td>
                  </tr>
                ))}
                {campaigns.length === 0 && (
                  <tr>
                      <td colSpan={9} className="px-5 py-8 text-center text-sm text-muted-foreground">
                        No campaigns found.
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

function FilterPill({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <a
      href={href}
      className={
        'rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ' +
        (active
          ? 'border-primary/30 bg-primary-soft text-primary-hover'
          : 'border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground')
      }
    >
      {label}
    </a>
  );
}
