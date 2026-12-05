import type { ReactNode } from 'react';
import { PhoneCall, Wallet, Bot } from 'lucide-react';

const FEATURES = [
  {
    icon: PhoneCall,
    title: 'AI calling at scale',
    body: 'Launch CSV or API campaigns and let agents dial hundreds of prospects in parallel.',
  },
  {
    icon: Wallet,
    title: 'Pay per connected pulse',
    body: 'Transparent billing with per-call outcomes, retries, and a live wallet ledger.',
  },
  {
    icon: Bot,
    title: 'Your own voice agents',
    body: 'Link voice agents once and every call outcome flows back into this dashboard.',
  },
];

/**
 * Split-panel auth shell — brand story on the left (desktop only), the form
 * card on the right. On mobile it collapses to the centered card.
 */
export function AuthShell({
  brandName,
  title,
  subtitle,
  children,
  footer,
}: {
  brandName: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-background">
      {/* Brand panel — hidden below lg */}
      <div className="relative hidden w-[46%] max-w-xl shrink-0 flex-col justify-between overflow-hidden bg-foreground p-10 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.13]"
          style={{
            background:
              'radial-gradient(640px circle at 25% 0%, var(--primary), transparent 55%), radial-gradient(480px circle at 90% 100%, #6d2ee9, transparent 60%)',
          }}
        />
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt={brandName} className="size-8 rounded-lg bg-white/90 object-contain p-0.5" />
            <span className="text-sm font-semibold tracking-tight text-white">{brandName}</span>
          </div>
        </div>

        <div className="relative">
          <h2 className="max-w-md text-2xl font-semibold leading-snug tracking-tight text-white">
            Voice AI that books appointments, answers questions and follows back — priced only for talk time that connected.
          </h2>
          <ul className="mt-8 space-y-5">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <f.icon className="size-4 text-white/90" />
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-white">{f.title}</p>
                  <p className="mt-0.5 max-w-sm text-xs leading-relaxed text-white/55">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex min-w-0 flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-7 flex flex-col items-center text-center">
            <img
              src="/logo.svg"
              alt={brandName}
              className="mb-3 size-12 rounded-xl object-contain shadow-e2 lg:hidden"
            />
            <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>

          <div className="rounded-xl border border-border bg-surface p-6 shadow-e2">{children}</div>

          {footer && <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
