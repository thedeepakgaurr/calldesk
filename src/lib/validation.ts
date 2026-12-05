import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const billingPulseSchema = z.coerce
  .number()
  .int()
  .refine((v): v is 30 | 60 => v === 30 || v === 60, {
    message: 'Billing pulse must be 30 or 60 seconds',
  });

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(255),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(72),
  ratePerConnectedMinute: z.coerce.number().min(0).default(3),
  billingPulseSeconds: billingPulseSchema.default(60),
  ratePerUnconnectedCall: z.coerce.number().min(0).default(0),
});

export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(255).optional(),
  ratePerConnectedMinute: z.coerce.number().min(0).optional(),
  billingPulseSeconds: billingPulseSchema.optional(),
  ratePerUnconnectedCall: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
  developerAccess: z.boolean().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72).optional(),
});

export const walletAdjustSchema = z.object({
  type: z.enum(['credit', 'debit']),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  description: z.string().trim().max(255).optional(),
});

export const deliverableItemSchema = z.object({
  question: z.string().trim().min(1, 'Question/Field is required'),
  type: z.enum(['fixed', 'short', 'text', 'number', 'boolean']),
  options: z.string().trim().optional(),
  description: z.string().trim().optional(),
  isGoal: z.boolean().optional(),
  goalValue: z.string().trim().optional(),
});

export const deliverablesArraySchema = z
  .array(deliverableItemSchema)
  .refine((items) => items.filter((item) => item.isGoal).length <= 1, {
    message: 'Only one deliverable can be marked as the primary goal',
  });

export const adminCreateAgentSchema = z
  .object({
    vistaraAgentId: z.string().trim().max(255).optional(),
    name: z.string().trim().min(1, 'Agent name is required').max(255),
    description: z.string().trim().max(2000).optional().nullable(),
    userId: z.string().uuid().nullable().optional(),
    language: z.string().trim().default('English'),
    calling_method: z.enum(['traditional', 'gemini_live']).default('traditional'),
    voice: z.string().trim().default('meera'),
    first_message: z.string().trim().max(10000).optional(),
    system_instruction: z.string().trim().max(500000).optional(),
    deliverables: deliverablesArraySchema.optional(),
    status: z.enum(['active', 'paused']).default('active'),
    tts_pace: z.coerce.number().min(0.5).max(2.0).optional(),
    filler_enabled: z.boolean().optional(),
    background_ambience: z.coerce.number().min(0).max(100).optional(),
  })
  .refine(
    (data) => Boolean(data.vistaraAgentId || (data.first_message && data.system_instruction)),
    {
      message: 'Either provide an existing Vistara Agent ID or specify both First Message and System Instruction',
      path: ['first_message'],
    }
  );

export const adminUpdateAgentSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  userId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  status: z.enum(['active', 'paused']).optional(),
  language: z.string().trim().optional(),
  calling_method: z.enum(['traditional', 'gemini_live']).optional(),
  voice: z.string().trim().optional(),
  first_message: z.string().trim().max(10000).optional(),
  system_instruction: z.string().trim().max(500000).optional(),
  deliverables: deliverablesArraySchema.optional(),
  tts_pace: z.coerce.number().min(0.5).max(2.0).optional(),
  filler_enabled: z.boolean().optional(),
  background_ambience: z.coerce.number().min(0).max(100).optional(),
});

const contactSchema = z.object({
  phone: z.string().trim().min(5).max(20),
  name: z.string().trim().max(255).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export const createCampaignSchema = z
  .object({
    name: z.string().trim().min(1, 'Campaign name is required').max(255),
    agentId: z.string().uuid({ message: 'Select an agent' }),
    type: z.enum(['csv', 'api']).default('csv'),
    webhookUrl: z.string().url('Must be a valid URL starting with http:// or https://').max(1000).optional().or(z.literal('')),
    maxAttempts: z.coerce.number().int().min(1).max(10).default(3).optional(),
    contacts: z
      .array(contactSchema)
      .max(10000, 'Upload campaigns cannot exceed 10,000 contacts')
      .optional()
      .default([]),
  })
  .refine((data) => data.type === 'api' || data.contacts.length > 0, {
    message: 'Add at least one contact for CSV campaign',
    path: ['contacts'],
  });

export const adminCreateCampaignSchema = z
  .object({
    userId: z.string().uuid({ message: 'Select a user' }),
    agentId: z.string().uuid({ message: 'Select an agent' }),
    name: z.string().trim().min(1, 'Campaign name is required').max(255),
    type: z.enum(['csv', 'api']).default('csv'),
    webhookUrl: z.string().url('Must be a valid URL starting with http:// or https://').max(1000).optional().or(z.literal('')),
    maxAttempts: z.coerce.number().int().min(1).max(10).default(3).optional(),
    contacts: z
      .array(contactSchema)
      .max(10000, 'Upload campaigns cannot exceed 10,000 contacts')
      .optional()
      .default([]),
  })
  .refine((data) => data.type === 'api' || data.contacts.length > 0, {
    message: 'Add at least one contact for CSV campaign',
    path: ['contacts'],
  });

export const createAdhocCallSchema = z.object({
  agentId: z.string().uuid({ message: 'Select an agent' }),
  phone: z.string().trim().min(5).max(20),
  name: z.string().trim().max(255).optional(),
});

export const publicInitiateCallSchema = z
  .object({
    campaignId: z.string().uuid().optional(),
    agentId: z.string().uuid().optional(),
    phone: z.string().trim().min(5).max(20),
    name: z.string().trim().max(255).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((data) => Boolean(data.campaignId || data.agentId), {
    message: 'Either campaignId or agentId must be provided',
    path: ['campaignId'],
  });
