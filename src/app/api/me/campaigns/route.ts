import { NextResponse } from 'next/server';
import { pool, withTransaction } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { withApiErrors, jsonError } from '@/lib/api-helpers';
import { createCampaignSchema } from '@/lib/validation';
import { normalizePhone } from '@/lib/phone';
import { dispatchQueuedCalls } from '@/lib/queue';
import type { AgentRow } from '@/types';
import { newId } from '@/types';

export const POST = withApiErrors(async (request: Request) => {
  const user = await requireUser();
  const body = createCampaignSchema.parse(await request.json());

  const [agentRows] = await pool.query(
    'SELECT * FROM agents WHERE id = ? AND user_id = ? AND (status = \'active\' OR (status IS NULL AND is_active = 1)) LIMIT 1',
    [body.agentId, user.id]
  );
  const agent = (agentRows as AgentRow[])[0];
  if (!agent) return jsonError('Selected agent is not available to your account', 404);

  const webhookUrl = body.webhookUrl?.trim() || null;
  const isApiCampaign = body.type === 'api';

  const maxAttempts = body.maxAttempts || 3;

  if (isApiCampaign) {
    const campaignId = newId();
    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO campaigns (id, user_id, agent_id, name, type, webhook_url, status, total_contacts, max_attempts)
         VALUES (?, ?, ?, ?, 'api', ?, 'active', 0, ?)`,
        [campaignId, user.id, body.agentId, body.name, webhookUrl, maxAttempts]
      );
    });

    return NextResponse.json({
      success: true,
      id: campaignId,
      type: 'api',
      webhookUrl,
      contactsQueued: 0,
      contactsSkipped: 0,
    });
  }

  const validContacts = body.contacts
    .map((c) => ({
      phone: normalizePhone(c.phone),
      name: c.name || null,
      metadata: c.metadata || null,
    }))
    .filter((c): c is { phone: string; name: string | null; metadata: Record<string, string> | null } => Boolean(c.phone));

  if (validContacts.length === 0) {
    return jsonError('None of the provided contacts had a valid phone number', 400);
  }

  if (validContacts.length > 10000) {
    return jsonError('Upload campaigns are strictly limited to a maximum of 10,000 contacts', 400);
  }

  const campaignId = await withTransaction(async (conn) => {
    const id = newId();
    await conn.query(
      `INSERT INTO campaigns (id, user_id, agent_id, name, type, webhook_url, status, total_contacts, max_attempts)
       VALUES (?, ?, ?, ?, 'csv', ?, 'processing', ?, ?)`,
      [id, user.id, body.agentId, body.name, webhookUrl, validContacts.length, maxAttempts]
    );

    const values = validContacts.map((c) => [
      newId(),
      id,
      user.id,
      body.agentId,
      c.phone,
      c.name,
      'queued',
      'campaign',
      c.metadata ? JSON.stringify(c.metadata) : null,
    ]);
    await conn.query(
      `INSERT INTO calls (id, campaign_id, user_id, agent_id, phone, name, status, source, metadata) VALUES ?`,
      [values]
    );

    return id;
  });

  dispatchQueuedCalls();

  return NextResponse.json({
    success: true,
    id: campaignId,
    type: 'csv',
    contactsQueued: validContacts.length,
    contactsSkipped: body.contacts.length - validContacts.length,
  });
});
