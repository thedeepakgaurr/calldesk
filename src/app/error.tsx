'use client';

import Link from 'next/link';
import { AlertTriangle, RotateCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/** Segment error boundary — friendly, styled, with a real retry action. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-border bg-surface shadow-e1">
        <AlertTriangle className="size-5 text-warning" />
      </div>
      <h2 className="text-base font-semibold text-foreground">Something went wrong</h2>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
        The page failed to load its data. This is usually temporary — retrying normally fixes it.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-[10px] text-muted-foreground/70">ref: {error.digest}</p>
      )}
      <div className="mt-5 flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={reset}>
          <RotateCw className="size-3.5" />
          Try again
        </Button>
        <Link
          href="/"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <Home className="size-3.5" />
          Home
        </Link>
      </div>
    </div>
  );
}
