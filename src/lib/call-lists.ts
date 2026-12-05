import type { CallRow } from '@/types';

/**
 * Slim column list for call LIST queries.
 *
 * Deliberately omits the heavy blobs — `transcript` (LONGTEXT), `answers` /
 * `metadata` (JSON), `recording_url`, `error_message`, `vistara_call_id`,
 * `idempotency_key` — so list pages never pull megabytes of transcript text
 * out of MySQL per navigation. Full detail is fetched on demand from
 * GET /api/calls/{id}/detail when the user opens a call.
 */
export const CALL_LIST_COLUMNS = `
  c.id, c.campaign_id, c.user_id, c.phone, c.name, c.status, c.duration, c.cost,
  c.summary, c.sentiment, c.attempt_number, c.created_at, c.updated_at,
  (c.recording_url IS NOT NULL AND c.recording_url <> '') as has_recording,
  (c.transcript IS NOT NULL AND c.transcript <> '') as has_transcript
`;

export interface SlimCallRow
  extends Pick<
    CallRow,
    'id' | 'campaign_id' | 'user_id' | 'phone' | 'name' | 'status' | 'duration' | 'cost' | 'summary' | 'sentiment' | 'attempt_number' | 'created_at' | 'updated_at'
  > {
  has_recording: number;
  has_transcript: number;
}

export interface CallListAgentExtension {
  agent_name?: string;
  user_name?: string;
}

export type CallListItem = SlimCallRow & CallListAgentExtension;

export const CALL_PAGE_SIZE = 25;

export function parseCallListParams(sp: Record<string, string | string[] | undefined>) {
  const rawPage = typeof sp.page === 'string' ? Number.parseInt(sp.page, 10) : 1;
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(rawPage, 10_000) : 1;
  const status = typeof sp.status === 'string' && sp.status ? sp.status : undefined;
  const q = typeof sp.q === 'string' && sp.q.trim() ? sp.q.trim().slice(0, 30) : undefined;
  return { page, status, q };
}

export function clampPage(page: number, total: number): number {
  const totalPages = Math.max(1, Math.ceil(total / CALL_PAGE_SIZE));
  return Math.min(page, totalPages);
}

export function paginationRange(page: number, totalPages: number): number[] {
  const pages: number[] = [];
  const from = Math.max(1, page - 2);
  const to = Math.min(totalPages, page + 2);
  for (let i = from; i <= to; i++) pages.push(i);
  return pages;
}
