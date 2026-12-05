import Link from 'next/link';
import { Wallet, PhoneCall, Megaphone, Plus } from 'lucide-react';
import { pool } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { cached } from '@/lib/stats-cache';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card';
import { CallStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SparkBars } from '@/components/ui/SparkBars';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { CallRow, SafeUser } from '@/types';
import { CALL_LIST_COLUMNS } from '@/lib/call-lists';

async function computeStats(userId: string) {
  // Sargable: uses calls_user_created_idx (user_id, created_at) for "today"
  const [[callStats]] = (await pool.query(
    `SELECT
        COUNT(*) as total,
        (SELECT COUNT(*) FROM calls cu WHERE cu.user_id = ? AND cu.created_at >= CURDATE()) as today
     FROM calls WHERE user_id = ?`,
    [userId, userId]
  )) as [{ total: number; today: number }[], unknown];

  const [[activeCampaigns]] = (await pool.query(
    "SELECT COUNT(*) as c FROM campaigns WHERE user_id = ? AND status = 'processing'",
    [userId]
  )) as [{ c: number }[], unknown];

  // 14-day daily call volume for the inline activity chart
  const [dailyRows] = await pool.query(
    `SELECT DATE(c.created_at) as day, COUNT(*) as n
     FROM calls c
     WHERE c.user_id = ? AND c.created_at >= CURDATE() - INTERVAL 13 DAY
     GROUP BY DATE(c.created_at)`,
    [userId]
  );

  const [recentCalls] = await pool.query(
    `SELECT ${CALL_LIST_COLUMNS} FROM calls c WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 8`,
    [userId]
  );

  // Fill a dense 14-day series (missing days = 0) for the chart
  const byDay = new Map<string, number>();
  for (const r of dailyRows as { day: string; n: number }[]) byDay.set(String(r.day).slice(0, 10), Number(r.n));
  const daily: number[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    daily.push(byDay.get(key) ?? 0);
  }

  return {
    totalCalls: Number(callStats.total),
    callsToday: Number(callStats.today),
    activeCampaigns: Number(activeCampaigns.c),
    daily,
    recentCalls: recentCalls as CallRow[],
  };
}

async function getStats(user: SafeUser) {
  // 15s TTL — overview numbers refresh within a beat but survive rapid nav
  return cached(`dash-stats:user:${user.id}:${user.wallet_balance}`, 15_000, () => computeStats(user.id));
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const stats = await getStats(user);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Welcome back, {user.name.split(' ')[0]}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Here&apos;s what&apos;s happening with your account.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/campaigns/new">
            <Button size="sm">
              <Plus className="size-3.5" />
              New campaign
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Wallet Balance" value={formatCurrency(Number(user.wallet_balance))} icon={Wallet} tone="success" className="rise-in rise-in-1" />
        <StatCard label="Calls Today" value={String(stats.callsToday)} icon={PhoneCall} tone="primary" className="rise-in rise-in-2" />
        <StatCard label="Total Calls" value={String(stats.totalCalls)} icon={PhoneCall} tone="primary" className="rise-in rise-in-2" />
        <StatCard label="Active Campaigns" value={String(stats.activeCampaigns)} icon={Megaphone} tone="warning" className="rise-in rise-in-3" />
      </div>

      <Card className="rise-in rise-in-2">
        <CardHeader>
          <CardTitle>Call activity</CardTitle>
          <span className="text-[11px] text-muted-foreground">Last 14 days · {stats.daily.reduce((a, b) => a + b, 0)} calls</span>
        </CardHeader>
        <CardBody className="pt-4">
          <SparkBars points={stats.daily} className="h-10" />
          <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground/70">
            <span>14 days ago</span>
            <span>Today</span>
          </div>
        </CardBody>
      </Card>

      <Card className="rise-in rise-in-3">
        <CardHeader>
          <CardTitle>Recent calls</CardTitle>
          <Link href="/dashboard/calls" className="text-xs font-medium text-primary hover:text-primary-hover">
            View all
          </Link>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Phone</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 text-right font-medium">Duration</th>
                  <th className="px-5 py-2.5 text-right font-medium">Cost</th>
                  <th className="px-5 py-2.5 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentCalls.map((call) => (
                  <tr key={call.id} className="border-b border-border last:border-0 hover:bg-surface-hover transition-colors">
                    <td className="px-5 py-2.5 font-mono text-xs font-medium text-foreground">{call.phone}</td>
                    <td className="px-5 py-2.5">
                      <CallStatusBadge status={call.status} />
                    </td>
                    <td className="px-5 py-2.5 text-right text-xs text-muted-foreground tabular-nums">{call.duration}s</td>
                    <td className="px-5 py-2.5 text-right text-xs text-muted-foreground tabular-nums">{formatCurrency(Number(call.cost))}</td>
                    <td className="px-5 py-2.5 text-xs text-muted-foreground">{formatDateTime(call.created_at)}</td>
                  </tr>
                ))}
                {stats.recentCalls.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      No calls yet — place your first call or launch a campaign.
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
