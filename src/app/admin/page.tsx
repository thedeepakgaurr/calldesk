import Link from 'next/link';
import { Users, Wallet, PhoneCall, Megaphone } from 'lucide-react';
import { pool } from '@/lib/db';
import { cached } from '@/lib/stats-cache';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card';
import { CallStatusBadge } from '@/components/ui/Badge';
import { SparkBars } from '@/components/ui/SparkBars';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { CALL_LIST_COLUMNS } from '@/lib/call-lists';
import type { CallRow } from '@/types';

async function computeStats() {
  const [[userCount]] = (await pool.query(
    "SELECT COUNT(*) as c FROM users WHERE role = 'user'"
  )) as [{ c: number }[], unknown];

  const [[walletTotal]] = (await pool.query(
    "SELECT COALESCE(SUM(wallet_balance),0) as total FROM users WHERE role = 'user'"
  )) as [{ total: string }[], unknown];

  // Sargable
  const [[callsToday]] = (await pool.query(
    'SELECT COUNT(*) as c FROM calls WHERE created_at >= CURDATE()'
  )) as [{ c: number }[], unknown];

  const [[activeCampaigns]] = (await pool.query(
    "SELECT COUNT(*) as c FROM campaigns WHERE status = 'processing'"
  )) as [{ c: number }[], unknown];

  const [dailyRows] = await pool.query(
    `SELECT DATE(c.created_at) as day, COUNT(*) as n
     FROM calls c
     WHERE c.created_at >= CURDATE() - INTERVAL 13 DAY
     GROUP BY DATE(c.created_at)`
  );

  const [recentCalls] = await pool.query(
    `SELECT ${CALL_LIST_COLUMNS}, u.name as user_name FROM calls c JOIN users u ON u.id = c.user_id ORDER BY c.id DESC LIMIT 8`
  );

  const byDay = new Map<string, number>();
  for (const r of dailyRows as { day: string; n: number }[]) byDay.set(String(r.day).slice(0, 10), Number(r.n));
  const daily: number[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    daily.push(byDay.get(d.toISOString().slice(0, 10)) ?? 0);
  }

  return {
    userCount: Number(userCount.c),
    walletTotal: Number(walletTotal.total),
    callsToday: Number(callsToday.c),
    activeCampaigns: Number(activeCampaigns.c),
    daily,
    recentCalls: recentCalls as (CallRow & { user_name: string })[],
  };
}

async function getStats() {
  return cached('admin-stats:overview', 15_000, computeStats);
}

export default async function AdminOverviewPage() {
  const stats = await getStats();

  return (
    <div className="page-enter space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Overview</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Platform-wide activity across all your users.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Users" value={String(stats.userCount)} icon={Users} tone="primary" className="rise-in rise-in-1" />
        <StatCard
          label="Combined Wallet Balance"
          value={formatCurrency(stats.walletTotal)}
          icon={Wallet}
          tone="success"
          className="rise-in rise-in-2"
        />
        <StatCard label="Calls Today" value={String(stats.callsToday)} icon={PhoneCall} tone="primary" className="rise-in rise-in-2" />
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
          <Link href="/admin/calls" className="text-xs font-medium text-primary hover:text-primary-hover">
            View all
          </Link>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">User</th>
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
                    <td className="px-5 py-2.5 font-medium text-foreground">{call.user_name}</td>
                    <td className="px-5 py-2.5 font-mono text-xs text-muted-foreground">{call.phone}</td>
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
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      No calls yet.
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
