'use client';

import { useState } from 'react';
import { Eye, Volume2, FileText, Phone } from 'lucide-react';
import { Badge, CallStatusBadge } from '@/components/ui/Badge';
import { CallDetailModal } from '@/components/dashboard/CallDetailModal';
import { formatCurrency, formatDateTime, formatDuration } from '@/lib/format';
import type { CallListItem } from '@/lib/call-lists';

interface Props {
  calls: CallListItem[];
  showUserColumn?: boolean;
  emptyMessage?: string;
  campaignId?: string;
  allowCallAction?: boolean;
  achievedCallIds?: string[];
}

function toTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/**
 * Milestone table for Issues #06 & #07 — slim rows + polished details side panel.
 * Client component only for the selection state; data/search/pagination are server-driven.
 */
export function CallsInteractiveTable({
  calls,
  showUserColumn = false,
  emptyMessage,
  allowCallAction = false,
  achievedCallIds,
}: Props) {
  const [selected, setSelected] = useState<CallListItem | null>(null);
  const empty = emptyMessage ?? 'No calls found.';
  const achievedSet = achievedCallIds && achievedCallIds.length > 0 ? new Set(achievedCallIds) : null;
  const showCallButton = Boolean(allowCallAction);

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground bg-surface-hover/50">
              <th className="px-5 py-2.5 font-medium">Contact</th>
              {showUserColumn && <th className="px-5 py-2.5 font-medium">User</th>}
              <th className="px-5 py-2.5 font-medium">Agent</th>
              <th className="px-5 py-2.5 font-medium">Status</th>
              <th className="px-5 py-2.5 text-right font-medium">Duration</th>
              <th className="px-5 py-2.5 text-right font-medium">Cost</th>
              <th className="px-5 py-2.5 font-medium">When</th>
              <th className="px-5 py-2.5 text-right font-medium">{showCallButton ? 'Actions' : 'Details'}</th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c) => (
              <tr
                key={c.id}
                onClick={() => setSelected(c)}
                className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover/70 transition-colors"
              >
                <td className="px-5 py-2.5 font-medium text-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs">{c.phone}</span>
                    {Boolean(c.has_recording) && (
                      <span title="Audio recording available">
                        <Volume2 className="size-3 text-primary shrink-0" />
                      </span>
                    )}
                    {Boolean(c.has_transcript) && (
                      <span title="Transcript available">
                        <FileText className="size-3 shrink-0 text-muted-foreground/60" />
                      </span>
                    )}
                  </div>
                  {c.name && <p className="text-xs text-muted-foreground">{c.name}</p>}
                </td>

                {showUserColumn && (
                  <td className="px-5 py-2.5 text-muted-foreground text-xs font-medium">
                    {c.user_name || '—'}
                  </td>
                )}

                <td className="px-5 py-2.5 text-muted-foreground text-xs">{c.agent_name || 'Agent'}</td>

                <td className="px-5 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <CallStatusBadge status={c.status} />
                    {achievedSet?.has(c.id) && <Badge tone="success">Goal</Badge>}
                  </div>
                </td>

                <td className="px-5 py-2.5 text-right text-muted-foreground text-xs tabular-nums">
                  {formatDuration(c.duration)}
                </td>

                <td className="px-5 py-2.5 text-right text-muted-foreground text-xs tabular-nums">
                  {formatCurrency(Number(c.cost))}
                </td>

                <td className="px-5 py-2.5 text-muted-foreground text-xs">{formatDateTime(c.created_at)}</td>

                <td className="px-5 py-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    {showCallButton && (
                      <a
                        href={toTelHref(c.phone)}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-primary hover:bg-primary-soft transition-colors"
                        title={`Call ${c.phone}`}
                        aria-label={`Call ${c.phone}`}
                      >
                        <Phone className="size-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(c);
                      }}
                      className="inline-flex items-center gap-1 rounded-md p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                      title="View details & transcript"
                      aria-label={`View details for ${c.phone}`}
                    >
                      <Eye className="size-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {calls.length === 0 && (
              <tr>
                <td colSpan={showUserColumn ? 8 : 7} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <CallDetailModal call={selected} open={Boolean(selected)} onClose={() => setSelected(null)} />
    </>
  );
}
