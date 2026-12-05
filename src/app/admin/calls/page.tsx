import { Search } from 'lucide-react';
import { pool } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { CallsInteractiveTable } from '@/components/dashboard/CallsInteractiveTable';
import { CALL_LIST_COLUMNS, CALL_PAGE_SIZE, clampPage, parseCallListParams, type CallListItem } from '@/lib/call-lists';

const STATUSES = ['queued', 'initiated', 'completed', 'failed', 'busy', 'no-answer'];

async function getCalls(lp: { page: number; status?: string; q?: string }) {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (lp.status) {
    conditions.push('c.status = ?');
    values.push(lp.status);
  }
  if (lp.q) {
    conditions.push('(c.phone LIKE ? OR c.name LIKE ?)');
    values.push(`%${lp.q}%`, `%${lp.q}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(`SELECT COUNT(*) as n FROM calls c ${where}`, values);
  const total = Number((countRows as { n: number }[])[0]?.n || 0);
  const page = clampPage(lp.page, total);

  const [rows] = await pool.query(
    `SELECT ${CALL_LIST_COLUMNS}, u.name as user_name, a.name as agent_name
     FROM calls c JOIN users u ON u.id = c.user_id JOIN agents a ON a.id = c.agent_id
     ${where} ORDER BY c.created_at DESC LIMIT ${CALL_PAGE_SIZE} OFFSET ${(page - 1) * CALL_PAGE_SIZE}`,
    values
  );
  return { rows: rows as CallListItem[], total, page };
}

export default async function AdminCallsPage({ searchParams }: PageProps<'/admin/calls'>) {
  const sp = await searchParams;
  const lp = parseCallListParams(sp);
  const { rows: calls, total, page } = await getCalls(lp);

  const qs = (extra?: { page?: number; status?: string }) => {
    const params = new URLSearchParams();
    const status = extra?.status ?? lp.status;
    if (status) params.set('status', status);
    if (lp.q) params.set('q', encodeURIComponent(lp.q));
    if (extra?.page) params.set('page', String(extra.page));
    return `/admin/calls${params.toString() ? `?${params.toString()}` : ''}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Calls</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{total} calls across all users.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <FilterPill href={qs({ status: '' })} active={!lp.status} label="All" />
          {STATUSES.map((s) => (
            <FilterPill key={s} href={qs({ status: s })} active={lp.status === s} label={s} />
          ))}
        </div>
        <form action="/admin/calls" className="flex items-center gap-2">
          {lp.status && <input type="hidden" name="status" value={lp.status} />}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              name="q"
              defaultValue={lp.q}
              placeholder="Search phone or name"
              className="h-8 w-52 rounded-lg border border-border bg-surface pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>
        </form>
      </div>

      <Card>
        <CallsInteractiveTable calls={calls} showUserColumn={true} emptyMessage="No calls found." />
        <Pagination page={page} total={total} pageSize={CALL_PAGE_SIZE} makeHref={(p) => qs({ page: p })} />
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
