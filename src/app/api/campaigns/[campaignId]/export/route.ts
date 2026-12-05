import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { withApiErrors, jsonError } from '@/lib/api-helpers';
import type { CampaignRow } from '@/types';

const MAX_EXPORT_ROWS = 10_000;

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function parseAnswers(raw: unknown): Record<string, unknown> {
  let parsed = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return {};
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return {};
    }
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return {};
}

/** GET /api/campaigns/{id}/export — CSV of every call row for the campaign (>= admin). */
export const GET = withApiErrors(async (_request: Request, { params }: { params: Promise<{ campaignId: string }> }) => {
  const currentUser = await requireUser();
  const { campaignId } = await params;

  const [campaignRows] = await pool.query('SELECT * FROM campaigns WHERE id = ? LIMIT 1', [campaignId]);
  const campaign = (campaignRows as CampaignRow[])[0];
  if (!campaign) return jsonError('Campaign not found', 404);

  if (currentUser.role !== 'admin' && campaign.user_id !== currentUser.id) {
    return jsonError('Forbidden', 403);
  }

  // Minimal columns — no transcript blob in the export (it belongs to the detail view).
  // Every deliverable answer key found across the campaign's calls becomes its own
  // filterable column, so Excel/Sheets users can slice by question directly.
  const [rows] = await pool.query(
    `SELECT phone, name, status, duration, recording_url, cost, sentiment, summary, answers, attempt_number, created_at
     FROM calls WHERE campaign_id = ? ORDER BY created_at ASC LIMIT ${MAX_EXPORT_ROWS}`,
    [campaign.id]
  );

  const list = rows as Record<string, unknown>[];
  const answerKeys: string[] = [];
  const parsedAnswers = list.map((r) => {
    const answers = parseAnswers(r.answers);
    for (const key of Object.keys(answers)) {
      if (!answerKeys.includes(key)) answerKeys.push(key);
    }
    return answers;
  });

  const cellsFor = (r: Record<string, unknown>, answers: Record<string, unknown>) =>
    [
      r.phone,
      r.name,
      r.status,
      r.duration,
      r.recording_url,
      r.cost,
      r.sentiment,
      r.summary,
      r.attempt_number,
      r.created_at,
      ...answerKeys.map((key) => {
        const value = answers[key];
        return value === null || value === undefined || typeof value === 'object' ? '' : value;
      }),
    ]
      .map(csvEscape)
      .join(',');

  const header = [
    'phone',
    'name',
    'status',
    'duration_seconds',
    'last call recording',
    'cost',
    'sentiment',
    'summary',
    'attempt',
    'created_at',
    ...answerKeys,
  ]
    .map(csvEscape)
    .join(',');

  const lines = list.map((r, i) => cellsFor(r, parsedAnswers[i]));

  const csv = [header, ...lines].join('\n');
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="campaign-${campaign.id}-calls.csv"`,
    },
  });
});
