import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'primary',
  className,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  const toneClasses = {
    primary: 'bg-primary-soft text-primary-hover',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
    danger: 'bg-danger-soft text-danger',
  }[tone];

  return (
    <div
      className={cn(
        'group rounded-xl border border-border bg-surface p-4 shadow-e1 transition-all duration-200',
        'hover:shadow-e2 hover:border-border-strong',
        className
      )}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105',
            toneClasses
          )}
        >
          <Icon className="size-4" />
        </div>
      </div>
    </div>
  );
}
