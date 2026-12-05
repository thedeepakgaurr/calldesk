import { pool, withTransaction } from './db';
import { initiateVistaraCall, getVistaraCall } from './vistara';
import { applyCallWebhookOutcome } from './billing';
import { clampToCallingWindow, isWithinCallingWindow } from './calling-window';
import { newId } from '@/types';

interface ClaimedCall {
  id: string;
  phone: string;
  name: string | null;
  metadata: unknown;
  campaign_id: string | null;
  vistara_agent_id: string;
}

function maxConcurrentCalls(): number {
  return Number(process.env.MAX_CONCURRENT_CALLS || 10);
}

async function getInFlightCount(): Promise<number> {
  const [rows] = await pool.query(
    "SELECT COUNT(*) as c FROM calls WHERE status = 'initiated' AND updated_at >= NOW() - INTERVAL 45 MINUTE"
  );
  return Number((rows as { c: number }[])[0]?.c ?? 0);
}

/** Locks and claims up to `limit` eligible queued calls, marking them 'initiated'. */
async function claimQueuedCalls(limit: number): Promise<ClaimedCall[]> {
  if (limit <= 0) return [];

  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT c.id, c.phone, c.name, c.metadata, c.campaign_id,
              a.vistara_agent_id
       FROM calls c
       JOIN users u ON u.id = c.user_id
       JOIN agents a ON a.id = c.agent_id
       LEFT JOIN campaigns camp ON camp.id = c.campaign_id
       WHERE c.status = 'queued'
         AND (c.reschedule_at IS NULL OR c.reschedule_at <= NOW())
         AND (c.source IN ('api', 'manual') OR (HOUR(CONVERT_TZ(NOW(), '+00:00', '+05:30')) >= 9 AND HOUR(CONVERT_TZ(NOW(), '+00:00', '+05:30')) < 20))
         AND u.is_active = 1
         AND (a.status = 'active' OR (a.status IS NULL AND a.is_active = 1))
         AND (camp.id IS NULL OR camp.status != 'paused')
         AND u.wallet_balance >= u.rate_per_connected_minute
       ORDER BY c.created_at ASC
       LIMIT ?
       FOR UPDATE SKIP LOCKED`,
      [limit]
    );

    const eligible = rows as ClaimedCall[];
    if (eligible.length === 0) return [];

    const ids = eligible.map((row) => row.id);
    await conn.query(`UPDATE calls SET status = 'initiated' WHERE id IN (?)`, [ids]);

    return eligible.map(({ id, phone, name, metadata, campaign_id, vistara_agent_id }) => ({
      id,
      phone,
      name,
      metadata,
      campaign_id,
      vistara_agent_id,
    }));
  });
}

async function markCampaignProgressOnFailure(campaignId: string) {
  await pool.query('UPDATE campaigns SET completed_calls = completed_calls + 1 WHERE id = ?', [campaignId]);
  const [rows] = await pool.query(
    'SELECT total_contacts, completed_calls, type FROM campaigns WHERE id = ? LIMIT 1',
    [campaignId]
  );
  const progress = (rows as { total_contacts: number; completed_calls: number; type?: string }[])[0];
  if (progress && progress.type !== 'api') {
    const [pendingRows] = await pool.query(
      "SELECT COUNT(*) as pending FROM calls WHERE campaign_id = ? AND status IN ('queued', 'initiated') AND source != 'callback'",
      [campaignId]
    );
    const pendingCount = Number((pendingRows as { pending: number }[])[0]?.pending || 0);
    if (pendingCount === 0 && progress.completed_calls >= progress.total_contacts) {
      await pool.query("UPDATE campaigns SET status = 'completed' WHERE id = ?", [campaignId]);
    }
  }
}

async function dispatchOne(call: ClaimedCall) {
  try {
    const result = await initiateVistaraCall({
      phone: call.phone,
      agentId: call.vistara_agent_id,
      name: call.name || undefined,
      metadata: (call.metadata as Record<string, unknown>) || undefined,
    });
    await pool.query('UPDATE calls SET vistara_call_id = ? WHERE id = ?', [result.callId, call.id]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to initiate call';
    await pool.query("UPDATE calls SET status = 'failed', error_message = ? WHERE id = ?", [
      message.slice(0, 500),
      call.id,
    ]);
    if (call.campaign_id) {
      try {
        const fallbackStr = rateLimitFallbackStr();

        await pool.query('UPDATE calls SET reschedule_at = ? WHERE id = ?', [fallbackStr, call.id]);

        const [attemptRows] = await pool.query(
          "SELECT COUNT(*) as count FROM calls WHERE campaign_id = ? AND phone = ? AND source != 'callback'",
          [call.campaign_id, call.phone]
        );
        const attemptCount = Number((attemptRows as { count: number }[])[0]?.count || 1);

        const [campRows] = await pool.query(
          'SELECT max_attempts, status, user_id, agent_id FROM campaigns WHERE id = ? LIMIT 1',
          [call.campaign_id]
        );
        const camp = (campRows as { max_attempts?: number; status?: string; user_id: string; agent_id: string }[])[0];
        const maxAttempts = Number(camp?.max_attempts ?? 3);

        if (attemptCount < maxAttempts && camp?.status !== 'canceled') {
          const nextAttemptNumber = attemptCount + 1;
          const rawMetadata = call.metadata ? (typeof call.metadata === 'string' ? call.metadata : JSON.stringify(call.metadata)) : null;
          await pool.query(
            `INSERT INTO calls
              (id, campaign_id, user_id, agent_id, phone, name, status, reschedule_at, attempt_number, source, metadata)
             VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, 'campaign', ?)`,
            [
              newId(),
              call.campaign_id,
              camp.user_id,
              camp.agent_id,
              call.phone,
              call.name || null,
              fallbackStr,
              nextAttemptNumber,
              rawMetadata,
            ]
          );
        }
      } catch (retryErr) {
        console.error('[QUEUE] Failed to schedule retry on dispatch failure:', retryErr);
      }

      await markCampaignProgressOnFailure(call.campaign_id);
    }
  }
}

let dispatchInFlight = false;

/** Claims and fires as many queued calls as current concurrency capacity allows. */
export async function dispatchQueuedCalls(): Promise<void> {
  if (dispatchInFlight) return;
  dispatchInFlight = true;
  try {
    const capacity = maxConcurrentCalls() - (await getInFlightCount());
    if (capacity <= 0) return;

    const claimed = await claimQueuedCalls(capacity);
    if (claimed.length === 0) return;

    await Promise.all(claimed.map(dispatchOne));
  } catch (err) {
    console.error('[QUEUE] dispatchQueuedCalls failed', err);
  } finally {
    dispatchInFlight = false;
  }
}

/** Cheap check: is there anything dispatchable right now (incl. reschedules due)? */
async function hasDispatchableQueued(): Promise<boolean> {
    const [rows] = await pool.query(
      "SELECT 1 FROM calls WHERE status = 'queued' AND (reschedule_at IS NULL OR reschedule_at <= NOW()) AND (source IN ('api', 'manual') OR (HOUR(CONVERT_TZ(NOW(), '+00:00', '+05:30')) >= 9 AND HOUR(CONVERT_TZ(NOW(), '+00:00', '+05:30')) < 20)) LIMIT 1"
    );
    return (rows as unknown[]).length > 0;
}

function rateLimitFallbackStr(): string {
  return clampToCallingWindow(
    new Date(Date.now() + 30 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19)
  );
}

/** Call-outcome statuses Vistara may return that are safe to bill & finalize. */
const RECOVERABLE_TERMINAL_STATUSES = new Set(['completed', 'failed', 'busy', 'no-answer']);

/** Auto-fails calls stuck in 'initiated' state for > 45 minutes without webhook resolution.
 *  Before declaring a zombie, attempt outcome recovery from Vistara's on-demand call
 *  API (webhook-loss safety net) — recovered calls are billed exactly like webhook
 *  deliveries; only truly unrecoverable rows get the zombie failure + retry path. */
export async function reapZombieInitiatedCalls(): Promise<void> {
  try {
    // Served by calls_status_updated_idx (status, updated_at)
    const [stuckRows] = await pool.query(
      `SELECT id, campaign_id, vistara_call_id FROM calls 
       WHERE status = 'initiated' AND updated_at < NOW() - INTERVAL 45 MINUTE LIMIT 50`
    );
    const stuck = stuckRows as { id: string; campaign_id: string | null; vistara_call_id: string | null }[];
    if (stuck.length === 0) return;

    // 1) Webhook-loss recovery: pull the outcome for any stuck row that has a
    //    Vistara call id. applyCallWebhookOutcome is idempotent, so a webhook
    //    racing this recovery cannot double-bill.
    const recovered = new Set<string>();
    const recoverable = stuck.filter((c) => c.vistara_call_id);
    await Promise.all(
      recoverable.map(async (c) => {
        try {
          const vCall = await getVistaraCall(c.vistara_call_id as string);
          const status = (vCall?.data?.status || '').toLowerCase();
          if (!RECOVERABLE_TERMINAL_STATUSES.has(status)) return; // still in flight — leave it be
          await applyCallWebhookOutcome(c.vistara_call_id as string, {
            status,
            duration: vCall.data.duration || 0,
            transcript: vCall.data.transcript ?? null,
            summary: vCall.data.summary ?? null,
            sentiment: vCall.data.sentiment ?? null,
            recordingUrl: vCall.data.recordingUrl ?? null,
            answers: vCall.data.answers ?? null,
            meaningfulConversation: vCall.data.meaningfulConversation,
          });
          recovered.add(c.id);
          console.log(`[QUEUE] Zombie recovery applied outcome for call id=${c.id} (vistara=${c.vistara_call_id})`);
        } catch (err) {
          console.warn(`[QUEUE] Outcome recovery failed for call id=${c.id}:`, err);
        }
      })
    );

    // 2) Whatever recovery could not resolve gets zombie-failed (+ retry scheduling)
    const remaining = stuck.filter((c) => !recovered.has(c.id));
    if (remaining.length === 0) return;

    const ids = remaining.map((c) => c.id);
    // status guard prevents clobbering a call that a webhook just resolved meanwhile
    await pool.query(
      "UPDATE calls SET status = 'failed', error_message = 'Call timed out waiting for provider outcome' WHERE id IN (?) AND status = 'initiated'",
      [ids]
    );

    // Re-read only the rows this reaper actually failed (concurrent webhook may have
    // resolved some of them between the SELECT and the UPDATE above).
    const [failedRows] = await pool.query(
      `SELECT id, campaign_id, user_id, agent_id, phone, name, metadata FROM calls
       WHERE id IN (?) AND status = 'failed'
         AND error_message = 'Call timed out waiting for provider outcome'`,
      [ids]
    );
    const failed = failedRows as {
      id: string;
      campaign_id: string | null;
      user_id: string;
      agent_id: string;
      phone: string;
      name: string | null;
      metadata: unknown;
    }[];
    if (failed.length === 0) return;

    // Group by campaign: bump progress once, then schedule retries per contact
    const byCampaign = new Map<string, typeof failed>();
    for (const call of failed) {
      if (call.campaign_id) {
        const list = byCampaign.get(call.campaign_id) || [];
        list.push(call);
        byCampaign.set(call.campaign_id, list);
      }
    }

    for (const [campaignId, list] of byCampaign) {
      await pool.query('UPDATE campaigns SET completed_calls = completed_calls + ? WHERE id = ?', [
        list.length,
        campaignId,
      ]);
      const [rows] = await pool.query(
        'SELECT max_attempts, status FROM campaigns WHERE id = ? LIMIT 1',
        [campaignId]
      );
      const camp = (rows as { max_attempts?: number; status?: string }[])[0];
      if (camp?.status === 'canceled' || camp?.status === 'paused') continue;
      const maxAttempts = Number(camp?.max_attempts ?? 3);

      for (const call of list) {
        if (!call.phone) continue;
        // Served by calls_campaign_phone_idx (campaign_id, phone)
        const [attemptRows] = await pool.query(
          "SELECT COUNT(*) as count FROM calls WHERE campaign_id = ? AND phone = ? AND source != 'callback'",
          [campaignId, call.phone]
        );
        const attemptCount = Number((attemptRows as { count: number }[])[0]?.count || 1);
        if (attemptCount >= maxAttempts) continue;

        const rawMetadata = call.metadata
          ? typeof call.metadata === 'string'
            ? call.metadata
            : JSON.stringify(call.metadata)
          : null;
        await pool.query(
          `INSERT INTO calls
             (id, campaign_id, user_id, agent_id, phone, name, status, reschedule_at, attempt_number, source, metadata)
           VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, 'campaign', ?)`,
          [
            newId(),
            campaignId,
            call.user_id,
            call.agent_id,
            call.phone,
            call.name || null,
            rateLimitFallbackStr(),
            attemptCount + 1,
            rawMetadata,
          ]
        );
      }

      if (camp && typeof camp === 'object') {
        const [progressRows] = await pool.query(
          'SELECT total_contacts, completed_calls, type FROM campaigns WHERE id = ? LIMIT 1',
          [campaignId]
        );
        const progress = (progressRows as { total_contacts: number; completed_calls: number; type?: string }[])[0];
        if (progress && progress.type !== 'api') {
          // Served by calls_campaign_status_idx (campaign_id, status)
          const [pendingRows] = await pool.query(
            "SELECT COUNT(*) as pending FROM calls WHERE campaign_id = ? AND status IN ('queued', 'initiated') AND source != 'callback'",
            [campaignId]
          );
          const pendingCount = Number((pendingRows as { pending: number }[])[0]?.pending || 0);
          if (pendingCount === 0 && progress.completed_calls >= progress.total_contacts) {
            await pool.query("UPDATE campaigns SET status = 'completed' WHERE id = ?", [campaignId]);
          }
        }
      }
    }
  } catch (err) {
    console.error('[QUEUE] reapZombieInitiatedCalls error', err);
  }
}

let workerStarted = false;
const POLL_INTERVAL_MS = Math.max(5000, Number(process.env.QUEUE_POLL_INTERVAL_MS || 15000));

/** Starts the periodic safety-net dispatcher once per server process. */
export function startQueueWorker() {
  if (workerStarted) return;
  workerStarted = true;
  setInterval(async () => {
    // Skip the expensive claim transaction entirely when nothing is dispatchable
    // — the future-dated reschedule rows (callback retries) keep the queue
    // permanently non-empty otherwise.
    try {
      if (await hasDispatchableQueued()) {
        dispatchQueuedCalls();
      }
      reapZombieInitiatedCalls();
    } catch (err) {
      console.error('[QUEUE] worker tick failed', err);
    }
  }, POLL_INTERVAL_MS);
}
