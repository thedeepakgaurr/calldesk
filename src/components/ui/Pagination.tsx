import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { paginationRange } from '@/lib/call-lists';

/** Build an href like `?key1=val1&page=N` for server-side pagination. */
export function Pagination({
  page,
  total,
  pageSize,
  makeHref,
}: {
  page: number;
  total: number;
  pageSize: number;
  makeHref: (page: number) => string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  const pages = paginationRange(page, totalPages);
  const label =
    total === 0 ? 'No results' : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`;

  const linkCls = (enabled: boolean) =>
    cn(
      'inline-flex h-7 items-center gap-0.5 rounded-md border px-2 text-xs font-medium transition-colors',
      enabled
        ? 'border-border bg-surface text-muted-foreground hover:bg-surface-hover hover:text-foreground'
        : 'pointer-events-none border-transparent bg-transparent text-muted-foreground/40'
    );

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <div className="flex items-center gap-1">
        <Link href={makeHref(page - 1)} className={linkCls(page > 1)} scroll={false}>
          <ChevronLeft className="size-3" />
        </Link>
        {pages.map((p) => (
          <Link
            key={p}
            href={makeHref(p)}
            scroll={false}
            className={cn(
              'inline-flex h-7 min-w-7 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors',
              p === page
                ? 'bg-primary-soft text-primary-hover'
                : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
            )}
          >
            {p}
          </Link>
        ))}
        <Link href={makeHref(page + 1)} className={linkCls(page < totalPages)} scroll={false}>
          <ChevronRight className="size-3" />
        </Link>
      </div>
    </div>
  );
}
