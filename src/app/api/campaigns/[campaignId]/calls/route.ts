import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pool } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { withApiErrors, jsonError } from '@/lib/api-helpers';
import { normalizePhone } from '@/lib/phone';
import { dispatchQueuedCalls } from '@/lib/queue';
import { newId } from '@/types';

const triggerCampaignCallSchema = z.object({
  phone: z.string().trim().min(5, 'Phone number is required').max(20),
  name: z.string().trim().max(255).optional().nullable(),
  sourceCallId: z.string().uuid().optional(),
});

interface CampaignContextRow {
  id: string;
  user_id: string;
  agent_id: string;
  status: string;
  owner_active: number;
  wallet_balance: string | number;
  rate_per_connected_minute: string | number;
  agent_status: string | null;
  agent_active: number;
}

/** POST /api/campaigns/{campaignId}/calls — queues an immediate manual call for a contact in the campaign. */
export const POST = withApiErrors(
  async (request: Request, { params }: { params: Promise<{ campaignId: string }> }) => {
    const currentUser = await requireUser();
    const { campaignId } = await params;
    const body = triggerCampaignCallSchema.parse(await request.json());

    const [rows] = await pool.query(
      `SELECT c.id, c.user_id, c.agent_id, c.status,
              u.is_active as owner_active, u.wallet_balance, u.rate_per_connected_minute,
              a.status as agent_status, a.is_active as agent_active
       FROM campaigns c
       JOIN users u ON u.id = c.user_id
       JOIN agents a ON a.id = c.agent_id
       WHERE c.id = ? LIMIT 1`,
      [campaignId]
    );
    const campaign = (rows as CampaignContextRow[])[0];
    if (!campaign) return jsonError('Campaign not found', 404);

    if (currentUser.role !== 'admin' && campaign.user_id !== currentUser.id) {
      return jsonError('Forbidden', 403);
    }

    if (campaign.status === 'paused') {
      return jsonError('Campaign is paused. Resume it before placing calls.', 400);
    }

    if (!campaign.owner_active) {
      return jsonError('Campaign owner account is inactive', 400);
    }

    const agentIsActive = campaign.agent_status === 'active' || (campaign.agent_status === null && campaign.agent_active === 1);
    if (!agentIsActive) {
      return jsonError('Assigned voice agent is currently paused/inactive', 400);
    }

    if (Number(campaign.wallet_balance) < Number(campaign.rate_per_connected_minute)) {
      return jsonError('Insufficient wallet balance to place call', 402);
    }

    const phone = normalizePhone(body.phone);
    if (!phone) {
      return jsonError('Invalid phone number format', 400);
    }

    let preservedMetadata: string | null = null;
    if (body.sourceCallId) {
      const [srcRows] = await pool.query(
        'SELECT metadata FROM calls WHERE id = ? AND campaign_id = ? LIMIT 1',
        [body.sourceCallId, campaign.id]
      );
      const src = (srcRows as Array<{ metadata: unknown }>)[0];
      if (src?.metadata) {
        preservedMetadata = typeof src.metadata === 'string' ? src.metadata : JSON.stringify(src.metadata);
      }
    }

    const [attemptRows] = await pool.query(
      "SELECT COALESCE(MAX(attempt_number), 0) as max_attempt FROM calls WHERE campaign_id = ? AND phone = ? AND source != 'callback'",
      [campaign.id, phone]
    );
    const nextAttempt = Number((attemptRows as Array<{ max_attempt: number }>)[0]?.max_attempt || 0) + 1;

    const callId = newId();
    await pool.query(
      `INSERT INTO calls (id, campaign_id, user_id, agent_id, phone, name, status, attempt_number, source, metadata)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, 'manual', ?)`,
      [
        callId,
        campaign.id,
        campaign.user_id,
        campaign.agent_id,
        phone,
        body.name?.trim() || null,
        nextAttempt,
        preservedMetadata,
      ]
    );

    await pool.query('UPDATE campaigns SET total_contacts = total_contacts + 1 WHERE id = ?', [campaign.id]);

    dispatchQueuedCalls();

    return NextResponse.json({
      success: true,
      callId,
      phone,
      status: 'queued',
      message: `Call initiated to ${phone}`,
    });
  }
);
