import { pool } from '@/lib/db';
import { normalizePhone } from '@/lib/phone';
import type { DeliverableItem } from '@/lib/vistara';

export interface PrimaryGoalSpec {
  question: string;
  type: DeliverableItem['type'];
  goalValue?: string;
}

export interface CampaignGoalSummary {
  hasGoal: boolean;
  goalLabel: string | null;
  goalTarget: string | null;
  achievedCount: number;
  achievedCallIds: string[];
}

const DEFAULT_POSITIVE_VALUES = new Set([
  'yes',
  'true',
  'success',
  'booked',
  'completed',
  'confirmed',
  'interested',
]);

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return null;
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/** Extracts the single deliverable marked `isGoal: true` from an agent's deliverables config. */
export function extractPrimaryGoal(rawDeliverables: unknown): PrimaryGoalSpec | null {
  let list = rawDeliverables;
  if (typeof rawDeliverables === 'string') {
    if (!rawDeliverables.trim()) return null;
    try {
      list = JSON.parse(rawDeliverables) as unknown;
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;

  for (const item of list) {
    if (item && typeof item === 'object' && (item as DeliverableItem).isGoal) {
      const d = item as DeliverableItem;
      if (typeof d.question === 'string' && d.question.trim()) {
        return {
          question: d.question.trim(),
          type: d.type || 'short',
          goalValue: typeof d.goalValue === 'string' ? d.goalValue.trim() : undefined,
        };
      }
    }
  }
  return null;
}

function lookupAnswerValue(answers: Record<string, unknown>, question: string): unknown {
  if (Object.prototype.hasOwnProperty.call(answers, question)) {
    return answers[question];
  }
  const needle = question.trim().toLowerCase();
  for (const [key, val] of Object.entries(answers)) {
    if (key.trim().toLowerCase() === needle) return val;
  }
  return undefined;
}

/** Evaluates whether a call's extracted answers satisfy the agent's primary goal. */
export function isCallGoalAchieved(rawAnswers: unknown, goal: PrimaryGoalSpec | null): boolean {
  if (!goal) return false;
  const answers = parseJsonObject(rawAnswers);
  if (!answers) return false;

  const val = lookupAnswerValue(answers, goal.question);
  if (val === null || val === undefined) return false;

  const str = String(val).trim().toLowerCase();
  if (!str) return false;

  const target = goal.goalValue?.trim().toLowerCase();
  if (target) {
    if (goal.type === 'boolean') {
      if (target === 'true' || target === 'yes') return str === 'true' || str === 'yes';
      if (target === 'false' || target === 'no') return str === 'false' || str === 'no';
    }
    return str === target;
  }

  return val === true || DEFAULT_POSITIVE_VALUES.has(str);
}

/**
 * Computes unique-contact goal conversion counts for one or more campaigns in a single batched query.
 */
export async function getCampaignGoalSummaries(
  campaigns: Array<{ id: string; agent_deliverables?: unknown }>
): Promise<Map<string, CampaignGoalSummary>> {
  const result = new Map<string, CampaignGoalSummary>();
  if (campaigns.length === 0) return result;

  const goalByCampaign = new Map<string, PrimaryGoalSpec>();
  const phonesByCampaign = new Map<string, Set<string>>();
  const callIdsByCampaign = new Map<string, string[]>();

  for (const c of campaigns) {
    const goal = extractPrimaryGoal(c.agent_deliverables);
    if (goal) {
      goalByCampaign.set(c.id, goal);
      phonesByCampaign.set(c.id, new Set());
      callIdsByCampaign.set(c.id, []);
      result.set(c.id, {
        hasGoal: true,
        goalLabel: goal.question,
        goalTarget: goal.goalValue || null,
        achievedCount: 0,
        achievedCallIds: [],
      });
    } else {
      result.set(c.id, {
        hasGoal: false,
        goalLabel: null,
        goalTarget: null,
        achievedCount: 0,
        achievedCallIds: [],
      });
    }
  }

  const campaignIdsWithGoals = Array.from(goalByCampaign.keys());
  if (campaignIdsWithGoals.length === 0) return result;

  const [rows] = await pool.query(
    `SELECT id, campaign_id, phone, answers
     FROM calls
     WHERE campaign_id IN (?) AND answers IS NOT NULL`,
    [campaignIdsWithGoals]
  );

  for (const row of rows as Array<{ id: string; campaign_id: string; phone: string; answers: unknown }>) {
    const goal = goalByCampaign.get(row.campaign_id);
    if (!goal) continue;
    if (!isCallGoalAchieved(row.answers, goal)) continue;

    const contactKey = normalizePhone(row.phone) || String(row.phone).trim();
    phonesByCampaign.get(row.campaign_id)!.add(contactKey);
    callIdsByCampaign.get(row.campaign_id)!.push(row.id);
  }

  for (const campaignId of campaignIdsWithGoals) {
    const summary = result.get(campaignId)!;
    summary.achievedCount = phonesByCampaign.get(campaignId)!.size;
    summary.achievedCallIds = callIdsByCampaign.get(campaignId)!;
  }

  return result;
}
