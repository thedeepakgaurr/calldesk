import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pool } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { withApiErrors, jsonError } from '@/lib/api-helpers';
import { initiateVistaraCall } from '@/lib/vistara';
import type { AgentRow } from '@/types';
import { newId } from '@/types';

const testCallSchema = z.object({
  phone: z.string().trim().min(5, 'Phone number is required').max(20),
  name: z.string().trim().max(255).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const POST = withApiErrors(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const session = await requireUser();
  const { id } = await params;
  const body = testCallSchema.parse(await request.json());

  // Users may only test agents assigned to their own account
  const [rows] = await pool.query('SELECT * FROM agents WHERE id = ? AND user_id = ? LIMIT 1', [id, session.id]);
  const agents = rows as AgentRow[];
  if (agents.length === 0) {
    return jsonError('Agent not found', 404);
  }
  const agent = agents[0];

  // Initiate call with test flag
  const result = await initiateVistaraCall({
    phone: body.phone,
    agentId: agent.vistara_agent_id,
    name: body.name || 'Test Caller',
    metadata: {
      ...(body.metadata || {}),
      is_test_call: true,
      agent_id: agent.id,
    },
    test: true,
  });

  // Log in calls table (owned by the requesting user so wallet + call list work)
  const localCallId = newId();
  await pool.query(
    `INSERT INTO calls (id, user_id, agent_id, phone, name, status, vistara_call_id, metadata, source)
     VALUES (?, ?, ?, ?, ?, 'initiated', ?, ?, 'test')`,
    [
      localCallId,
      session.id,
      agent.id,
      body.phone,
      body.name || 'Test Caller',
      result.callId,
      JSON.stringify({ is_test_call: true, ...(body.metadata || {}) }),
    ]
  );

  return NextResponse.json({
    success: true,
    callId: localCallId,
    vistaraCallId: result.callId,
    message: 'Test call initiated successfully',
  });
});
