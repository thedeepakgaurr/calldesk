import type { PoolConnection } from 'mysql2/promise';
import { withTransaction } from './db';
import { dispatchCallOutcomeWebhook } from './webhook-dispatcher';
import { clampToCallingWindow } from './calling-window';
import type { CallRow, UserRow } from '@/types';
import { newId, normalizeBillingPulse } from '@/types';

const UNCONNECTED_STATUSES = new Set(['busy', 'no-answer', 'failed', 'canceled']);

/** Call still awaiting an outcome from Vistara AI — safe to bill exactly once. */
const PRE_WEBHOOK_STATUSES = new Set(['queued', 'initiated']);

export function computeCallCost(
  status: string,
  durationSeconds: number,
  ratePerConnectedPulse: number,
  ratePerUnconnectedCall: number,
  pulseSeconds = 60
): { cost: number; connected: boolean } {
  const connected = !UNCONNECTED_STATUSES.has(status) && durationSeconds > 0;
  if (connected) {
    const safePulse = normalizeBillingPulse(pulseSeconds);
    const pulses = Math.max(1, Math.ceil(durationSeconds / safePulse));
    return { cost: round2(pulses * ratePerConnectedPulse), connected: true };
  }
  return { cost: round2(ratePerUnconnectedCall), connected: false };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface WebhookOutcome {
  status: string;
  duration: number;
  transcript?: string | null;
  summary?: string | null;
  sentiment?: string | null;
  recordingUrl?: string | null;
  answers?: unknown;
  rescheduleAt?: string | null;
  meaningfulConversation?: boolean;
}

function toUtcString(when: Date): string {
  // DB timestamps and reschedule_at comparisons (NOW()) are UTC; the UI re-renders
  // stored values as IST, so agent-provided times must be normalized to UTC.
  return when.toISOString().replace('T', ' ').slice(0, 19);
}

function fallbackAt(minutes: number): string {
  return toUtcString(new Date(Date.now() + minutes * 60 * 1000));
}

/** Voice agents cannot reliably translate relative requests ("5 minutes later")
 *  into clock times — hallucinated timestamps can land in the past. Clamp them. */
function bumpIfPast(utcStr: string, minutes: number): string {
  const when = Date.parse(`${utcStr.replace(' ', 'T')}Z`);
  if (isNaN(when) || when <= Date.now()) return fallbackAt(minutes);
  return utcStr;
}

/**
 * Voice agents and their deliverable answers operate in IST (the calling
 * platform's timezone). Convert any parsed callback time to UTC before it is
 * persisted, so queue scheduling (NOW()) and the IST display stay consistent.
 * Strings that carry an explicit timezone suffix are trusted as-is.
 */
function parseCallbackDate(val: unknown): string | null {
  if (!val || typeof val !== 'string') return null;
  const str = val.trim();
  if (!str) return null;

  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/.test(str);

  // Pattern YYYY-MM-DD HH:MM (or HH:MM:SS) — the agent's deliverable format
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (ymdMatch) {
    const [, y, m, d, hh, mm, ss] = ymdMatch;
    const normalized = `${y}-${m}-${d}T${hh.padStart(2, '0')}:${mm}:${ss || '00'}${hasTz ? '' : '+05:30'}`;
    const when = new Date(normalized);
    if (!isNaN(when.getTime())) {
      return toUtcString(when);
    }
  }

  // General Date parsing fallback (e.g. "October 20, 2026 12:05")
  const istCandidate = new Date(hasTz ? str : `${str} GMT+05:30`);
  if (!isNaN(istCandidate.getTime()) && istCandidate.getFullYear() >= 2024 && istCandidate.getFullYear() <= 2035) {
    return toUtcString(istCandidate);
  }

  return null;
}

/**
 * Applies a Vistara AI webhook payload to the matching local call: updates the
 * call record, bills the owning user's wallet, and rolls the outcome into the
 * parent campaign's aggregate counters. Idempotent — a call already past the
 * "queued/initiated" stage is left alone (transcript fields still refreshed).
 *
 * `ids` may contain several candidate ids (webhook task callId, telephonyId):
 * the first id found in `calls.vistara_call_id` wins.
 */
export async function applyCallWebhookOutcome(vistaraCallId: string | string[], outcome: WebhookOutcome) {
  let webhookJob: {
    callId: string;
    campaignId: string;
    webhookUrl: string;
    payload: Record<string, unknown>;
  } | null = null;

  const result = await withTransaction(async (conn) => {
    const candidateIds = Array.isArray(vistaraCallId) ? vistaraCallId : [vistaraCallId];
    let call: CallRow | undefined;
    // The webhook task callId is authoritative; telephonyId is only a fallback
    for (const candidate of candidateIds) {
      if (!candidate) continue;
      const [callRows] = await conn.query(
        'SELECT * FROM calls WHERE vistara_call_id = ? LIMIT 1 FOR UPDATE',
        [candidate]
      );
      call = (callRows as CallRow[])[0];
      if (call) break;
    }
    if (!call) return { matched: false as const, usedId: candidateIds[0] };

    const alreadyBilled = !PRE_WEBHOOK_STATUSES.has(call.status);

    const answersJson = outcome.answers !== undefined ? JSON.stringify(outcome.answers ?? {}) : null;

    if (alreadyBilled) {
      // Duplicate webhook delivery: refresh content fields only, never re-bill.
      await conn.query(
        `UPDATE calls SET transcript = COALESCE(?, transcript), summary = COALESCE(?, summary),
           sentiment = COALESCE(?, sentiment), recording_url = COALESCE(?, recording_url),
           answers = COALESCE(?, answers)
         WHERE id = ?`,
        [outcome.transcript ?? null, outcome.summary ?? null, outcome.sentiment ?? null, outcome.recordingUrl ?? null, answersJson, call.id]
      );
      return { matched: true as const, billed: false as const, callId: call.id };
    }

    const [userRows] = await conn.query('SELECT * FROM users WHERE id = ? LIMIT 1 FOR UPDATE', [call.user_id]);
    const user = (userRows as UserRow[])[0];
    if (!user) return { matched: false as const };

    const { cost, connected } = computeCallCost(
      outcome.status,
      outcome.duration,
      Number(user.rate_per_connected_minute),
      Number(user.rate_per_unconnected_call),
      normalizeBillingPulse(user.billing_pulse_seconds)
    );

    let answersObj: Record<string, unknown> = {};
    if (outcome.answers && typeof outcome.answers === 'object') {
      answersObj = outcome.answers as Record<string, unknown>;
    } else if (typeof outcome.answers === 'string') {
      try {
        answersObj = JSON.parse(outcome.answers);
      } catch {
        answersObj = {};
      }
    }

    const callbackRaw = answersObj['CallBack'] ?? answersObj['callback'] ?? answersObj['Callback'] ?? outcome.rescheduleAt;
    const parsedCallback = parseCallbackDate(callbackRaw);

    const isUnconnected = UNCONNECTED_STATUSES.has(outcome.status) || outcome.duration <= 0;
    // Vistara's meaningfulConversation flag is unreliable (always false in practice);
    // treat any connected conversation of >= 15s as meaningful.
    const isMeaningful = !isUnconnected && (outcome.meaningfulConversation === true || outcome.duration >= 15);

    // Retry scheduling (Option B split):
    //  - Unconnected call (or with callback promise) -> campaign retry at the
    //    promised time, or the 30-minute fallback; burns a retry attempt.
    //  - Connected non-meaningful call with a callback promise -> follow-up row
    //    (source='callback') at the promised time; does NOT burn an attempt and
    //    does NOT block campaign completion.
    //  - Meaningful connected call -> nothing scheduled (a promised callback is
    //    fulfilled by the senior human agent, not a queued AI redial).
    let callbackAt: string | null = null;
    let retryAt: string | null = null;
    let finalRescheduleAt: string | null = null;

    const pastSafeCallback = parsedCallback
      ? clampToCallingWindow(bumpIfPast(parsedCallback, 5))
      : null;
    if (pastSafeCallback) {
      if (isUnconnected) {
        retryAt = pastSafeCallback;
      } else if (!isMeaningful) {
        callbackAt = pastSafeCallback;
      }
      finalRescheduleAt = pastSafeCallback;
    } else if (isUnconnected || !isMeaningful) {
      finalRescheduleAt = clampToCallingWindow(fallbackAt(30));
      retryAt = finalRescheduleAt;
    }

    await conn.query(
      `UPDATE calls SET status = ?, duration = ?, transcript = ?, summary = ?, sentiment = ?,
         cost = ?, recording_url = ?, answers = ?, reschedule_at = ?
       WHERE id = ?`,
      [
        outcome.status,
        outcome.duration,
        outcome.transcript ?? null,
        outcome.summary ?? null,
        outcome.sentiment ?? null,
        cost,
        outcome.recordingUrl ?? null,
        answersJson,
        finalRescheduleAt,
        call.id,
      ]
    );

    if (cost > 0) {
      await debitWallet(conn, user.id, cost, `Call to ${call.phone}${call.name ? ` (${call.name})` : ''}`, null);
    }

    if (call.campaign_id) {
      await conn.query(
        `UPDATE campaigns SET completed_calls = completed_calls + 1,
           connected_calls = connected_calls + ?, total_cost = total_cost + ?
         WHERE id = ?`,
        [connected ? 1 : 0, cost, call.campaign_id]
      );

      const rawMetadata = call.metadata ? (typeof call.metadata === 'string' ? call.metadata : JSON.stringify(call.metadata)) : null;

      if (callbackAt) {
        // Follow-up row for a promised callback. It is dispatchable like any
        // queued call, but classified separately so it never inflates the
        // attempt count and never blocks campaign completion.
        await conn.query(
          `INSERT INTO calls
            (id, campaign_id, user_id, agent_id, phone, name, status, reschedule_at, attempt_number, source, metadata)
           VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, 'callback', ?)`,
          [
            newId(),
            call.campaign_id,
            call.user_id,
            call.agent_id,
            call.phone,
            call.name || null,
            callbackAt,
            call.attempt_number ?? 1,
            rawMetadata,
          ]
        );
      } else if (retryAt) {
        const [attemptRows] = await conn.query(
          "SELECT COUNT(*) as count FROM calls WHERE campaign_id = ? AND phone = ? AND source != 'callback'",
          [call.campaign_id, call.phone]
        );
        const attemptCount = Number((attemptRows as { count: number }[])[0]?.count || 1);

        const [campRows] = await conn.query(
          'SELECT max_attempts, status FROM campaigns WHERE id = ? LIMIT 1',
          [call.campaign_id]
        );
        const camp = (campRows as { max_attempts?: number; status?: string }[])[0];
        const maxAttempts = Number(camp?.max_attempts ?? 3);

        if (attemptCount < maxAttempts && camp?.status !== 'canceled') {
          await conn.query(
          `INSERT INTO calls
            (id, campaign_id, user_id, agent_id, phone, name, status, reschedule_at, attempt_number, source, metadata)
           VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, 'campaign', ?)`,
          [
            newId(),
            call.campaign_id,
              call.user_id,
              call.agent_id,
              call.phone,
              call.name || null,
              retryAt,
              attemptCount + 1,
              rawMetadata,
            ]
          );
        }
      }

      const [[progress]] = (await conn.query(
        'SELECT total_contacts, completed_calls, type, webhook_url FROM campaigns WHERE id = ? LIMIT 1',
        [call.campaign_id]
      )) as [{ total_contacts: number; completed_calls: number; type?: string; webhook_url?: string | null }[], unknown];
      if (progress) {
        if (progress.type !== 'api') {
          const [pendingRows] = await conn.query(
            "SELECT COUNT(*) as pending FROM calls WHERE campaign_id = ? AND status IN ('queued', 'initiated') AND source != 'callback'",
            [call.campaign_id]
          );
          const pendingCount = Number((pendingRows as { pending: number }[])[0]?.pending || 0);
          if (pendingCount === 0 && progress.completed_calls >= progress.total_contacts) {
            await conn.query("UPDATE campaigns SET status = 'completed' WHERE id = ?", [call.campaign_id]);
          }
        }

        if (progress.webhook_url) {
          let parsedAnswers = outcome.answers;
          if (parsedAnswers === undefined && call.answers) {
            try {
              parsedAnswers = typeof call.answers === 'string' ? JSON.parse(call.answers) : call.answers;
            } catch {
              parsedAnswers = call.answers;
            }
          }
          let parsedMetadata: unknown = {};
          if (call.metadata) {
            try {
              parsedMetadata = typeof call.metadata === 'string' ? JSON.parse(call.metadata) : call.metadata;
            } catch {
              parsedMetadata = call.metadata;
            }
          }

          webhookJob = {
            callId: call.id,
            campaignId: call.campaign_id,
            webhookUrl: progress.webhook_url,
            payload: {
              event: 'call.completed',
              call_id: call.id,
              campaign_id: call.campaign_id,
              phone: call.phone,
              name: call.name || null,
              status: outcome.status,
              duration: outcome.duration,
              cost: cost.toFixed(2),
              sentiment: outcome.sentiment ?? null,
              summary: outcome.summary ?? null,
              transcript: outcome.transcript ?? null,
              answers: parsedAnswers ?? {},
              recording_url: outcome.recordingUrl ?? null,
              metadata: parsedMetadata,
              created_at: call.created_at,
              completed_at: new Date().toISOString(),
            },
          };
        }
      }
    }

    return { matched: true as const, billed: true as const, callId: call.id, cost, connected };
  });

  if (webhookJob) {
    const job = webhookJob as { callId: string; campaignId: string; webhookUrl: string; payload: Record<string, unknown> };
    dispatchCallOutcomeWebhook(job.callId, job.campaignId, job.webhookUrl, job.payload);
  }

  return result;
}

export async function debitWallet(
  conn: PoolConnection,
  userId: string,
  amount: number,
  description: string | null,
  createdBy: string | null
) {
  return adjustWallet(conn, userId, amount, 'debit', description, createdBy);
}

export async function adminAdjustWallet(
  userId: string,
  amount: number,
  type: 'credit' | 'debit',
  description: string | null,
  createdBy: string
) {
  return withTransaction((conn) => adjustWallet(conn, userId, amount, type, description, createdBy));
}

async function adjustWallet(
  conn: PoolConnection,
  userId: string,
  amount: number,
  type: 'credit' | 'debit',
  description: string | null,
  createdBy: string | null
) {
  const delta = type === 'credit' ? amount : -amount;
  await conn.query('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?', [delta, userId]);
  const [[row]] = (await conn.query('SELECT wallet_balance FROM users WHERE id = ? LIMIT 1', [userId])) as [
    { wallet_balance: string }[],
    unknown,
  ];
  const balanceAfter = Number(row.wallet_balance);
  await conn.query(
    'INSERT INTO wallet_transactions (id, user_id, amount, type, balance_after, description, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [newId(), userId, round2(amount), type, balanceAfter, description, createdBy]
  );
  return { balanceAfter };
}
