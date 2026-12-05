import { Skeleton } from '@/components/ui/Skeleton';

/** Instant skeleton shell shown while the server component queries MySQL. */
export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Skeleton className="h-6 w-44" />
          <Skeleton className="mt-2 h-4 w-64" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface p-4 shadow-e1">
            <div className="flex items-start justify-between">
              <div>
                <Skeleton className="h-3 w-16" />
                <Skeleton className="mt-2.5 h-7 w-20" />
              </div>
              <Skeleton className="size-9 rounded-lg" />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-surface shadow-e1">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-14" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-4 w-14" />
              <Skeleton className="ml-auto h-4 w-28" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
