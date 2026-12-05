import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  PhoneCall,
  CheckCircle2,
  Wallet,
  Clock,
  UserCheck,
  Bot,
  Activity,
  Calendar,
  Search,
  Download,
  Target,
} from 'lucide-react';
import { pool } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { CampaignStatusBadge } from '@/components/ui/Badge';
import { Pagination } from '@/components/ui/Pagination';
import { CampaignPauseResumeButton } from '@/components/dashboard/CampaignPauseResumeButton';
import { CampaignProgressBar } from '@/components/dashboard/CampaignProgressBar';
import { CallsInteractiveTable } from '@/components/dashboard/CallsInteractiveTable';
import { CampaignApiIntegrationBox } from '@/components/campaigns/CampaignApiIntegrationBox';
import { formatCurrency, formatDateTime, formatDuration } from '@/lib/format';
import { CALL_LIST_COLUMNS, CALL_PAGE_SIZE, clampPage, parseCallListParams, type CallListItem } from '@/lib/call-lists';
import { getCampaignGoalSummaries } from '@/lib/goals';
import type { CampaignRow, WebhookDeliveryLogRow } from '@/types';

const LIST_STATUSES = ['queued', 'initiated', 'completed', 'failed', 'busy', 'no-answer'];

function buildVariants(status?: string, q?: string) {
  return [
    ...(status ? ['c.status = ?'] : []),
    ...(q ? ['(c.phone LIKE ? OR c.name LIKE ?)'] : []),
  ];
}

async function getCampaign(
  id: string,
  userId: string,
  lp: { page: number; status?: string; q?: string }
) {
  const [rows] = await pool.query(
    `SELECT c.*, a.name as agent_name, a.vistara_agent_id, a.deliverables as agent_deliverables
     FROM campaigns c JOIN agents a ON a.id = c.agent_id
     WHERE c.id = ? AND c.user_id = ? LIMIT 1`,
    [id, userId]
  );
  const campaign = (rows as (CampaignRow & { agent_name: string; vistara_agent_id: string; agent_deliverables?: unknown })[])[0];
  if (!campaign) return null;

  // Aggregates computed in SQL — never ship the full call set over RSC.
  const [[agg]] = (await pool.query(
    `SELECT COALESCE(SUM(c.duration), 0) as total_duration,
            COALESCE(SUM(CASE WHEN c.status IN ('failed', 'no-answer', 'busy') THEN 1 ELSE 0 END), 0) as failed_count
     FROM calls c WHERE c.campaign_id = ?`,
    [id]
  )) as [{ total_duration: number; failed_count: number }[], unknown];

  const [statusRows] = await pool.query(
    'SELECT status, COUNT(*) as n FROM calls WHERE campaign_id = ? GROUP BY status',
    [id]
  );
  const statusCounts: Record<string, number> = {};
  for (const r of statusRows as { status: string; n: number }[]) statusCounts[r.status] = Number(r.n);

  const variants = buildVariants(lp.status, lp.q);
  const filterSql = variants.length ? ` AND ${variants.join(' AND ')}` : '';
  const filterValues: unknown[] = [
    ...(lp.status ? [lp.status] : []),
    ...(lp.q ? [`%${lp.q}%`, `%${lp.q}%`] : []),
  ];

  const [countRows] = await pool.query(
    `SELECT COUNT(*) as n FROM calls c WHERE c.campaign_id = ?${filterSql}`,
    [id, ...filterValues]
  );
  const filteredTotal = Number((countRows as { n: number }[])[0]?.n || 0);
  const page = clampPage(lp.page, filteredTotal);

  // Served by calls_campaign_status_idx (campaign_id, status) once filtered
  const [calls] = await pool.query(
    `SELECT ${CALL_LIST_COLUMNS}, a.name as agent_name
     FROM calls c JOIN agents a ON a.id = c.agent_id
     WHERE c.campaign_id = ?${filterSql}
     ORDER BY c.created_at DESC
     LIMIT ${CALL_PAGE_SIZE} OFFSET ${(page - 1) * CALL_PAGE_SIZE}`,
    [id, ...filterValues]
  );

  let deliveryLogs: WebhookDeliveryLogRow[] = [];
  try {
    const [logRows] = await pool.query(
      'SELECT * FROM webhook_delivery_logs WHERE campaign_id = ? ORDER BY attempted_at DESC LIMIT 10',
      [id]
    );
    deliveryLogs = logRows as WebhookDeliveryLogRow[];
  } catch {
    deliveryLogs = [];
  }

  const goalSummaries = await getCampaignGoalSummaries([
    { id: campaign.id, agent_deliverables: campaign.agent_deliverables },
  ]);
  const goalSummary = goalSummaries.get(campaign.id) ?? {
    hasGoal: false,
    goalLabel: null,
    goalTarget: null,
    achievedCount: 0,
    achievedCallIds: [],
  };

  return {
    campaign,
    calls: calls as CallListItem[],
    statusCounts,
    filteredTotal,
    page,
    totalDuration: Number(agg.total_duration || 0),
    failedCount: Number(agg.failed_count || 0),
    deliveryLogs,
    goalSummary,
  };
}

export default async function CampaignDetailPage({
  params,
  searchParams,
}: PageProps<'/dashboard/campaigns/[id]'>) {
  const user = await getCurrentUser();
  if (!user) return null;

  const { id } = await params;
  const sp = await searchParams;
  const lp = parseCallListParams(sp);
  const result = await getCampaign(id, user.id, lp);
  if (!result) notFound();

  const { campaign, calls, statusCounts, filteredTotal, page, totalDuration, failedCount, deliveryLogs, goalSummary } = result;

  // Compute calculated metrics
  const totalCalls = campaign.total_contacts;
  const completedCalls = campaign.completed_calls;
  const connectedCalls = campaign.connected_calls;
  const totalCost = Number(campaign.total_cost);

  const connectionRate =
    completedCalls > 0 ? ((connectedCalls / completedCalls) * 100).toFixed(1) : '0';
  const goalDenominator = connectedCalls > 0 ? connectedCalls : completedCalls;
  const goalConversionRate =
    goalDenominator > 0 ? ((goalSummary.achievedCount / goalDenominator) * 100).toFixed(1) : '0';

  const avgDuration =
    connectedCalls > 0 ? Math.round(totalDuration / connectedCalls) : 0;
  const avgCostPerCall =
    completedCalls > 0 ? (totalCost / completedCalls).toFixed(2) : '0.00';

  const makeHref = (newPage: number) => {
    const params = new URLSearchParams();
    params.set('page', String(newPage));
    if (lp.status) params.set('status', lp.status);
    if (lp.q) params.set('q', lp.q);
    return `/dashboard/campaigns/${campaign.id}?${params.toString()}`;
  };
  const filterHref = (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (lp.q) params.set('q', lp.q);
    const qs = params.toString();
    return `/dashboard/campaigns/${campaign.id}${qs ? `?${qs}` : ''}`;
  };
  const combinedCount = (status: string) => statusCounts[status] ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div>
        <Link
          href="/dashboard/campaigns"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to all campaigns
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {campaign.name}
              </h1>
              <CampaignStatusBadge status={campaign.status} />
              {campaign.type === 'api' ? (
                <span className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  API Campaign
                </span>
              ) : (
                <span className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium bg-muted text-muted-foreground border border-border">
                  CSV Campaign
                </span>
              )}
              <span className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground">
                ID #{campaign.id}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Bot className="size-3.5 text-primary" />
                Agent: <strong className="font-medium text-foreground">{campaign.agent_name}</strong>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar className="size-3.5" />
                Created {formatDateTime(campaign.created_at)}
              </span>
            </div>
          </div>
          <CampaignPauseResumeButton campaignId={campaign.id} status={campaign.status} />
        </div>
      </div>

      {/* API Campaign Integration Box */}
      {campaign.type === 'api' && (
        <CampaignApiIntegrationBox
          campaignId={campaign.id}
          webhookUrl={campaign.webhook_url}
          deliveryLogs={deliveryLogs}
          apiKeyPlaceholder={user.api_key}
        />
      )}

      {/* Progress Bar Component */}
      <CampaignProgressBar
        completed={completedCalls}
        total={totalCalls}
        connected={connectedCalls}
        status={campaign.status}
      />

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          label="Total Contacts"
          value={String(totalCalls)}
          icon={PhoneCall}
          tone="primary"
        />
        <StatCard
          label="Completed"
          value={String(completedCalls)}
          icon={CheckCircle2}
          tone="primary"
        />
        <StatCard
          label="Connected"
          value={`${connectedCalls} (${connectionRate}%)`}
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          label="Goals Achieved"
          value={goalSummary.hasGoal ? `${goalSummary.achievedCount} (${goalConversionRate}%)` : '—'}
          hint={
            goalSummary.hasGoal
              ? `${goalSummary.goalLabel}${goalSummary.goalTarget ? ` = ${goalSummary.goalTarget}` : ''}`
              : 'No primary goal tagged on agent'
          }
          icon={Target}
          tone="success"
        />
        <StatCard
          label="Total Spend"
          value={formatCurrency(totalCost)}
          icon={Wallet}
          tone="warning"
        />
        <StatCard
          label="Avg Duration"
          value={formatDuration(avgDuration)}
          icon={Clock}
          tone="primary"
        />
        <StatCard
          label="Unanswered / Failed"
          value={String(failedCount)}
          icon={Activity}
          tone="danger"
        />
      </div>

      {/* Campaign Details & Agent Information Card */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Campaign Overview</CardTitle>
          </CardHeader>
          <CardBody className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-muted-foreground">Assigned Agent</span>
              <p className="mt-1 font-semibold text-foreground">{campaign.agent_name}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Voice Agent ID</span>
              <p className="mt-1 font-mono text-muted-foreground truncate" title={campaign.vistara_agent_id}>
                {campaign.vistara_agent_id}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Avg Cost per Dial</span>
              <p className="mt-1 font-semibold text-foreground">₹{avgCostPerCall}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Total Talk Time</span>
              <p className="mt-1 font-semibold text-foreground">{formatDuration(totalDuration)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Last Updated</span>
              <p className="mt-1 font-medium text-foreground">{formatDateTime(campaign.updated_at || campaign.created_at)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Total Dials Target</span>
              <p className="mt-1 font-semibold text-foreground">{totalCalls} contacts</p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Dialing Status</CardTitle>
          </CardHeader>
          <CardBody className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-muted-foreground">Status</span>
              <CampaignStatusBadge status={campaign.status} />
            </div>
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-muted-foreground">Remaining Queue</span>
              <span className="font-semibold text-foreground">
                {Math.max(0, totalCalls - completedCalls)} contacts
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-muted-foreground">Success Rate</span>
              <span className="font-semibold text-success">{connectionRate}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Goals Achieved</span>
              <span className="font-semibold text-success">
                {goalSummary.hasGoal ? `${goalSummary.achievedCount} (${goalConversionRate}%)` : 'Not configured'}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Calls Table — server-side search, filter & pagination */}
      <Card>
        <CardHeader className="flex-wrap gap-3">
          <CardTitle>Calls ({filteredTotal})</CardTitle>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <form action={`/dashboard/campaigns/${campaign.id}`} className="relative">
              {lp.status && <input type="hidden" name="status" value={lp.status} />}
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                name="q"
                defaultValue={lp.q}
                placeholder="Search phone or name"
                className="h-8 w-48 rounded-lg border border-border bg-surface pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </form>
            <a
              href={`/api/campaigns/${campaign.id}/export`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Download className="size-3.5" />
              Export CSV
            </a>
          </div>
        </CardHeader>
        <div className="flex flex-wrap gap-2 border-b border-border px-5 py-2.5">
          <FilterPill href={filterHref(undefined)} active={!lp.status} label="All" count={filteredTotal} />
          {LIST_STATUSES.map((s) => (
            <FilterPill key={s} href={filterHref(s)} active={lp.status === s} label={s} count={combinedCount(s)} />
          ))}
        </div>
        <CallsInteractiveTable
          calls={calls}
          campaignId={campaign.id}
          allowCallAction={true}
          achievedCallIds={goalSummary.achievedCallIds}
          emptyMessage="No calls match this filter yet."
        />
        <Pagination page={page} total={filteredTotal} pageSize={CALL_PAGE_SIZE} makeHref={makeHref} />
      </Card>
    </div>
  );
}

function FilterPill({ href, active, label, count }: { href: string; active: boolean; label: string; count: number }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ' +
        (active
          ? 'border-primary/30 bg-primary-soft text-primary-hover'
          : 'border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground')
      }
    >
      {label.replace(/-/g, ' ')}
      <span
        className={
          'rounded-full px-1.5 py-px text-[10px] tabular-nums ' +
          (active ? 'bg-primary/15 text-primary-hover' : 'bg-black/5 text-muted-foreground')
        }
      >
        {count}
      </span>
    </Link>
  );
}
