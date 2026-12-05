import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { withApiErrors, jsonError } from '@/lib/api-helpers';
import type { CallRow } from '@/types';

export const GET = withApiErrors(async (_request: Request, { params }: { params: Promise<{ callId: string }> }) => {
  const currentUser = await requireUser();
  const { callId } = await params;

  // Find call by local ID or vistara_call_id
  const [rows] = await pool.query('SELECT * FROM calls WHERE id = ? OR vistara_call_id = ? LIMIT 1', [
    callId,
    callId,
  ]);
  const calls = rows as CallRow[];
  if (calls.length === 0) {
    return jsonError('Call not found', 404);
  }
  const call = calls[0];

  // Access control: admins can view any call, users only their own
  if (currentUser.role !== 'admin' && call.user_id !== currentUser.id) {
    return jsonError('Forbidden', 403);
  }

  return NextResponse.json({ success: true, call });
});
