import { Search } from 'lucide-react';
import { pool } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { CallsInteractiveTable } from '@/components/dashboard/CallsInteractiveTable';
import { formatCurrency } from '@/lib/format';
import { CALL_LIST_COLUMNS, CALL_PAGE_SIZE, clampPage, parseCallListParams, type CallListItem } from '@/lib/call-lists';

const STATUSES = ['queued', 'initiated', 'completed', 'failed', 'busy', 'no-answer'];

async function getData(userId: string, lp: { page: number; status?: string; q?: string }) {
  const conditions = ['c.user_id = ?'];
  const values: unknown[] = [userId];
  if (lp.status) {
    conditions.push('c.status = ?');
    values.push(lp.status);
  }
  if (lp.q) {
    conditions.push('(c.phone LIKE ? OR c.name LIKE ?)');
    values.push(`%${lp.q}%`, `%${lp.q}%`);
  }

  // Served by calls_user_created_idx (user_id, created_at) for the unfiltered case
  const [countRows] = await pool.query(
    `SELECT COUNT(*) as n FROM calls c WHERE ${conditions.join(' AND ')}`,
    values
  );
  const total = Number((countRows as { n: number }[])[0]?.n || 0);
  const page = clampPage(lp.page, total);

  const [calls] = await pool.query(
    `SELECT ${CALL_LIST_COLUMNS}, a.name as agent_name FROM calls c JOIN agents a ON a.id = c.agent_id
     WHERE ${conditions.join(' AND ')} ORDER BY c.created_at DESC LIMIT ${CALL_PAGE_SIZE} OFFSET ${(page - 1) * CALL_PAGE_SIZE}`,
    values
  );

  // Spent today, computed in SQL (sargable, uses calls_user_created_idx)
  const [spentRows] = await pool.query(
    `SELECT COALESCE(SUM(c.cost), 0) as spent FROM calls c WHERE c.user_id = ? AND c.created_at >= CURDATE()`,
    [userId]
  );

  return {
    calls: calls as CallListItem[],
    total,
    page,
    spentToday: Number((spentRows as { spent: number }[])[0]?.spent || 0),
  };
}

export default async function CallsPage({
  searchParams,
}: PageProps<'/dashboard/calls'>) {
  const user = await getCurrentUser();
  if (!user) return null;

  const sp = await searchParams;
  const lp = parseCallListParams(sp);
  const { calls, total, page, spentToday } = await getData(user.id, lp);

  const filterHref = (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (lp.q) params.set('q', lp.q);
    const qs = params.toString();
    return `/dashboard/calls${qs ? `?${qs}` : ''}`;
  };
  const makeHref = (newPage: number) => {
    const params = new URLSearchParams();
    params.set('page', String(newPage));
    if (lp.status) params.set('status', lp.status);
    if (lp.q) params.set('q', lp.q);
    return `/dashboard/calls?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Calls</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {total} call{total === 1 ? '' : 's'} so far · {formatCurrency(spentToday)} spent today
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <FilterPill href={filterHref(undefined)} active={!lp.status} label="All" />
          {STATUSES.map((s) => (
            <FilterPill key={s} href={filterHref(s)} active={lp.status === s} label={s} />
          ))}
        </div>
        <form action="/dashboard/calls" className="relative">
          {lp.status && <input type="hidden" name="status" value={lp.status} />}
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            name="q"
            defaultValue={lp.q}
            placeholder="Search phone or name"
            className="h-8 w-52 rounded-lg border border-border bg-surface pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
          />
        </form>
      </div>

      <Card>
        <CallsInteractiveTable calls={calls} emptyMessage="No calls match this filter yet." />
        <Pagination page={page} total={total} pageSize={CALL_PAGE_SIZE} makeHref={makeHref} />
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
      {label.replace(/-/g, ' ')}
    </a>
  );
}
