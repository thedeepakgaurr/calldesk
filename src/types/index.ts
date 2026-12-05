export type UserRole = 'admin' | 'user';
export type BillingPulseSeconds = 30 | 60;

export function normalizeBillingPulse(value: unknown): BillingPulseSeconds {
  return Number(value) === 30 ? 30 : 60;
}

export interface UserRow {
  id: string; // UUIDv4
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  api_key: string;
  wallet_balance: string;
  rate_per_connected_minute: string;
  billing_pulse_seconds: number;
  rate_per_unconnected_call: string;
  is_active: number;
  developer_access: number;
  created_at: string;
  updated_at: string;
}

export type SafeUser = Omit<UserRow, 'password_hash'>;

export interface AgentRow {
  id: string; // UUIDv4
  vistara_agent_id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  language?: string;
  calling_method?: string;
  voice?: string;
  first_message?: string | null;
  system_instruction?: string | null;
  deliverables?: unknown;
  status?: string;
  is_active: number;
  created_at: string;
  updated_at?: string;
}

export interface CampaignRow {
  id: string; // UUIDv4
  user_id: string;
  agent_id: string;
  name: string;
  type?: 'csv' | 'api';
  webhook_url?: string | null;
  status: string;
  total_contacts: number;
  completed_calls: number;
  connected_calls: number;
  total_cost: string;
  max_attempts?: number;
  created_at: string;
  updated_at: string;
}

export interface CallRow {
  id: string; // UUIDv4
  campaign_id: string | null;
  user_id: string;
  agent_id: string;
  phone: string;
  name: string | null;
  status: string;
  duration: number;
  transcript: string | null;
  summary: string | null;
  sentiment: string | null;
  cost: string;
  vistara_call_id: string | null;
  recording_url: string | null;
  answers: unknown;
  metadata: unknown;
  reschedule_at: string | null;
  error_message: string | null;
  source: string;
  attempt_number?: number;
  idempotency_key?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebhookDeliveryLogRow {
  id: string; // UUIDv4
  call_id: string;
  campaign_id: string;
  webhook_url: string;
  attempt: number;
  status_code: number | null;
  delivered: number;
  error_message: string | null;
  attempted_at: string;
}

export interface WalletTransactionRow {
  id: string; // UUIDv4
  user_id: string;
  amount: string;
  type: 'credit' | 'debit';
  balance_after: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
}

export interface SessionPayload {
  userId: string;
  role: UserRole;
}

export function newId(): string {
  return globalThis.crypto.randomUUID();
}
