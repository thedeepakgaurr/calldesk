'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Code2,
  Terminal,
  Copy,
  Check,
  Clock,
  ShieldCheck,
  Globe,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Input';
import { ApiKeyPanel } from '@/components/dashboard/ApiKeyPanel';
import { useToast } from '@/components/ui/Toast';

export interface ApiCampaignOption {
  id: string;
  name: string;
  type: string;
  agent_id: string;
  agent_name?: string;
  webhook_url?: string | null;
  status: string;
}

export interface AgentOption {
  id: string;
  name: string;
}

interface DeveloperPortalViewProps {
  apiKey: string;
  appUrl: string;
  campaigns: ApiCampaignOption[];
  agents: AgentOption[];
  isAdmin?: boolean;
}

type LangTab = 'curl' | 'node' | 'python' | 'php';
type RefTab = 'initiate' | 'poll' | 'campaigns' | 'webhook';

export function DeveloperPortalView({
  apiKey,
  appUrl,
  campaigns,
  agents,
  isAdmin = false,
}: DeveloperPortalViewProps) {
  const toast = useToast();

  // Code generator state
  const [selectedLang, setSelectedLang] = useState<LangTab>('curl');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    campaigns.length > 0 ? String(campaigns[0].id) : ''
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    agents.length > 0 ? String(agents[0].id) : '1'
  );
  const [showRealKey, setShowRealKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);


  // Active documentation reference tab
  const [activeRefTab, setActiveRefTab] = useState<RefTab>('initiate');

  const effectiveKey = showRealKey ? apiKey : 'cd_live_••••••••••••••••••••••••';
  const effectiveBaseUrl = appUrl.replace(/\/$/, '');

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  }

  // Generate code snippet according to selected language
  function getCodeSnippet(lang: LangTab) {
    const targetPayload = selectedCampaignId
      ? `"campaignId": ${selectedCampaignId}`
      : `"agentId": ${selectedAgentId || 1}`;

    switch (lang) {
      case 'curl':
        return `curl -X POST "${effectiveBaseUrl}/api/v1/calls" \\
  -H "x-api-key: ${effectiveKey}" \\
  -H "Idempotency-Key: idemp_${Date.now()}" \\
  -H "Content-Type: application/json" \\
  -d '{
    ${targetPayload},
    "phone": "+919876543210",
    "name": "Alex Mercer",
    "metadata": {
      "lead_source": "landing_page",
      "crm_id": "CRM-4019"
    }
  }'`;

      case 'node':
        return `// Node.js (v18+ native fetch)
async function triggerCall() {
  const response = await fetch("${effectiveBaseUrl}/api/v1/calls", {
    method: "POST",
    headers: {
      "x-api-key": "${effectiveKey}",
      "Idempotency-Key": "idemp_" + Date.now(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ${targetPayload},
      phone: "+919876543210",
      name: "Alex Mercer",
      metadata: { lead_source: "landing_page", crm_id: "CRM-4019" }
    })
  });

  const result = await response.json();
  console.log("Call Queued:", result);
  // Returns: { success: true, call_id: 123, status: "queued" }
}

triggerCall();`;

      case 'python':
        return `# Python (requires 'requests')
import requests
import time

url = "${effectiveBaseUrl}/api/v1/calls"
headers = {
    "x-api-key": "${effectiveKey}",
    "Idempotency-Key": f"idemp_{int(time.time() * 1000)}",
    "Content-Type": "application/json"
}
payload = {
    ${targetPayload},
    "phone": "+919876543210",
    "name": "Alex Mercer",
    "metadata": {
        "lead_source": "landing_page",
        "crm_id": "CRM-4019"
    }
}

response = requests.post(url, json=payload, headers=headers)
print("Status:", response.status_code)
print("Response:", response.json())`;

      case 'php':
        return `<?php
// PHP cURL
$curl = curl_init();

$payload = [
    ${selectedCampaignId ? `'campaignId' => ${selectedCampaignId}` : `'agentId' => ${selectedAgentId || 1}`},
    'phone' => '+919876543210',
    'name' => 'Alex Mercer',
    'metadata' => [
        'lead_source' => 'landing_page',
        'crm_id' => 'CRM-4019'
    ]
];

curl_setopt_array($curl, [
    CURLOPT_URL => "${effectiveBaseUrl}/api/v1/calls",
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST => "POST",
    CURLOPT_POSTFIELDS => json_encode($payload),
    CURLOPT_HTTPHEADER => [
        "x-api-key: ${effectiveKey}",
        "Idempotency-Key: idemp_" . time(),
        "Content-Type: application/json"
    ],
]);

$response = curl_exec($curl);
curl_close($curl);
echo $response;
?>`;
    }
  }


  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">Developer Portal</h1>
            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
              v1 REST API
            </span>
            {isAdmin && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                Admin Mode
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect AI Voice agents to your web applications, forms, CRMs, or Zapier webhooks.
          </p>
        </div>

        {/* Create Campaign Shortcut */}
        <Link href={isAdmin ? '/admin/campaigns/new' : '/dashboard/campaigns/new'}>
          <Button size="sm" variant="secondary" className="gap-1.5 text-xs">
            <Layers className="size-3.5 text-purple-400" />
            Create API Campaign
          </Button>
        </Link>
      </div>

      {/* Integration Badges Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-border bg-surface p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
            <Globe className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-muted-foreground">Base Endpoint</div>
            <div className="text-xs font-mono font-semibold text-foreground truncate">{effectiveBaseUrl}/api/v1</div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-400 shrink-0">
            <ShieldCheck className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-muted-foreground">API Rate Limits</div>
            <div className="text-xs font-semibold text-foreground">1,000 req/min (calls) · 100 req/min (poll)</div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-md bg-purple-500/10 text-purple-400 shrink-0">
            <Clock className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-muted-foreground">Idempotency Guard</div>
            <div className="text-xs font-semibold text-foreground">Supported via Header</div>
          </div>
        </div>
      </div>

      {/* API Key Panel */}
      <Card>
        <CardHeader className="border-b border-border py-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              API Authentication Key
            </CardTitle>
            <span className="text-xs text-muted-foreground">Send as header: <code className="font-mono text-foreground font-semibold">x-api-key</code></span>
          </div>
        </CardHeader>
        <CardBody className="py-4">
          <ApiKeyPanel apiKey={apiKey} />
        </CardBody>
      </Card>

      {/* Interactive Code Generator */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-surface-hover/30 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Code2 className="size-4 text-primary" />
              <CardTitle className="text-sm font-semibold">Interactive Code Generator</CardTitle>
            </div>

            {/* Language Selection Tabs */}
            <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
              {(['curl', 'node', 'python', 'php'] as LangTab[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLang(lang)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase tracking-wider transition-colors ${
                    selectedLang === lang
                      ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'node' ? 'Node.js' : lang}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardBody className="p-5 space-y-4">
          {/* Quick Selectors Toolbar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-2 border-b border-border text-xs">
            {/* API Campaign Dropdown */}
            <div>
              <Label htmlFor="campSelect" className="text-[11px] text-muted-foreground">Target API Campaign</Label>
              <select
                id="campSelect"
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                className="mt-1 block w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} - {c.name} {c.type === 'api' ? '(API)' : '(CSV)'}
                  </option>
                ))}
                <option value="">-- Direct Dial by Agent ID --</option>
              </select>
            </div>

            {/* Direct Agent ID (if campaign not selected) */}
            {!selectedCampaignId && (
              <div>
                <Label htmlFor="agentSelect" className="text-[11px] text-muted-foreground">Select Agent</Label>
                <select
                  id="agentSelect"
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      #{a.id} - {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Key Visibility Toggle */}
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showRealKey}
                  onChange={(e) => setShowRealKey(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                Show real API Key in snippet
              </label>
            </div>
          </div>

          {/* Code Viewer */}
          <div className="relative group">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleCopy(getCodeSnippet(selectedLang), `${selectedLang.toUpperCase()} code`)}
              className="absolute top-3 right-3 text-xs z-10 opacity-90 hover:opacity-100"
            >
              {copiedKey === `${selectedLang.toUpperCase()} code` ? (
                <Check className="size-3.5 text-success" />
              ) : (
                <Copy className="size-3.5" />
              )}
              Copy Code
            </Button>
            <pre className="overflow-x-auto rounded-xl bg-[#0b0b10] p-4 text-xs leading-relaxed text-[#e5e5ec] font-mono border border-border/50">
              <code>{getCodeSnippet(selectedLang)}</code>
            </pre>
          </div>
        </CardBody>
      </Card>


      {/* Comprehensive API Reference Section */}
      <Card>
        <CardHeader className="border-b border-border py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Terminal className="size-4 text-primary" />
                API Endpoints Reference &amp; Specifications
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete REST documentation, idempotency rules, rate limits, and webhook schemas.
              </p>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => setActiveRefTab('initiate')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeRefTab === 'initiate' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                POST /calls
              </button>
              <button
                type="button"
                onClick={() => setActiveRefTab('poll')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeRefTab === 'poll' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                GET /calls/:id
              </button>
              <button
                type="button"
                onClick={() => setActiveRefTab('campaigns')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeRefTab === 'campaigns' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                GET /campaigns
              </button>
              <button
                type="button"
                onClick={() => setActiveRefTab('webhook')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeRefTab === 'webhook' ? 'bg-purple-600 text-white font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Outcome Webhook
              </button>
            </div>
          </div>
        </CardHeader>

        <CardBody className="p-5 text-xs space-y-6">
          {/* TAB 1: POST /api/v1/calls */}
          {activeRefTab === 'initiate' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded">
                  POST
                </span>
                <code className="font-mono text-sm text-foreground">/api/v1/calls</code>
                <span className="text-muted-foreground">— Initiate an on-demand AI voice call</span>
              </div>

              {/* Rate Limit Notice for Call Initiation */}
              <div className="rounded-lg border border-border bg-surface-hover/30 p-3 flex items-start gap-2.5">
                <Clock className="size-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-foreground">MySQL-Backed Rate Limit: 1,000 requests / minute</div>
                  <p className="text-muted-foreground">
                    High-throughput call initiation limit. Responses include <code className="bg-black/20 px-1 py-0.5 rounded text-[11px] font-mono">X-RateLimit-Limit: 1000</code> and remaining counters.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Headers</h4>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-border bg-surface-hover/50 text-[11px] text-muted-foreground">
                        <th className="px-3 py-1.5 font-medium">Header</th>
                        <th className="px-3 py-1.5 font-medium">Type</th>
                        <th className="px-3 py-1.5 font-medium">Required</th>
                        <th className="px-3 py-1.5 font-medium">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">x-api-key</td>
                        <td className="px-3 py-2 text-muted-foreground">string</td>
                        <td className="px-3 py-2 text-primary font-medium">Yes</td>
                        <td className="px-3 py-2 text-muted-foreground">Your account API authentication key.</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">Idempotency-Key</td>
                        <td className="px-3 py-2 text-muted-foreground">string</td>
                        <td className="px-3 py-2 text-muted-foreground">Optional</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          Unique string (up to 128 chars). If network retry occurs with the same key, returns the existing call record without dialing twice.
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">Content-Type</td>
                        <td className="px-3 py-2 text-muted-foreground">string</td>
                        <td className="px-3 py-2 text-primary font-medium">Yes</td>
                        <td className="px-3 py-2 text-muted-foreground">Must be <code className="bg-black/20 px-1 py-0.5 rounded">application/json</code>.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Request Body Parameters</h4>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-border bg-surface-hover/50 text-[11px] text-muted-foreground">
                        <th className="px-3 py-1.5 font-medium">Field</th>
                        <th className="px-3 py-1.5 font-medium">Type</th>
                        <th className="px-3 py-1.5 font-medium">Required</th>
                        <th className="px-3 py-1.5 font-medium">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">campaignId</td>
                        <td className="px-3 py-2 text-muted-foreground">integer</td>
                        <td className="px-3 py-2 text-foreground font-medium">Recommended</td>
                        <td className="px-3 py-2 text-muted-foreground">Numeric ID of your API campaign (Strict limit: up to 50,000 contacts per campaign).</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">agentId</td>
                        <td className="px-3 py-2 text-muted-foreground">integer</td>
                        <td className="px-3 py-2 text-muted-foreground">Conditional</td>
                        <td className="px-3 py-2 text-muted-foreground">Numeric ID of the agent if not using a campaign container.</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">phone</td>
                        <td className="px-3 py-2 text-muted-foreground">string</td>
                        <td className="px-3 py-2 text-primary font-medium">Yes</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          Destination phone number. Supports 10, 12, or 13 digits (e.g. 10-digit Indian mobile: <code className="bg-black/20 px-1 py-0.5 rounded">9876543210</code>, 12-digit with 91: <code className="bg-black/20 px-1 py-0.5 rounded">919876543210</code>, or with plus: <code className="bg-black/20 px-1 py-0.5 rounded">+919876543210</code>). Automatically normalized to standard E.164.
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">name</td>
                        <td className="px-3 py-2 text-muted-foreground">string</td>
                        <td className="px-3 py-2 text-muted-foreground">No</td>
                        <td className="px-3 py-2 text-muted-foreground">Contact full name, spoken naturally by the AI agent during the call.</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-mono font-medium text-foreground">metadata</td>
                        <td className="px-3 py-2 text-muted-foreground">object</td>
                        <td className="px-3 py-2 text-muted-foreground">No</td>
                        <td className="px-3 py-2 text-muted-foreground">Custom JSON object returned intact in webhooks and status API.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Success Response (HTTP 200)</h4>
                <pre className="rounded-lg bg-[#0b0b10] p-3 text-xs text-[#e5e5ec] font-mono">
                  {`{
  "success": true,
  "call_id": 123,
  "campaign_id": 42,
  "status": "queued",
  "phone": "+919876543210",
  "message": "Call queued successfully"
}`}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: GET /api/v1/calls/:id */}
          {activeRefTab === 'poll' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded">
                  GET
                </span>
                <code className="font-mono text-sm text-foreground">/api/v1/calls/:id</code>
                <span className="text-muted-foreground">— Poll call status, transcript, recording, and answers</span>
              </div>

              {/* Rate Limit Notice */}
              <div className="rounded-lg border border-border bg-surface-hover/30 p-3 flex items-start gap-2.5">
                <Clock className="size-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-foreground">MySQL-Backed Rate Limit: 100 requests / minute</div>
                  <p className="text-muted-foreground">
                    Protected by a persistent rate limiter that survives server restarts. Each response returns:
                    <br />
                    <code className="bg-black/20 px-1 py-0.5 rounded text-[11px] font-mono">X-RateLimit-Limit: 100</code>,{' '}
                    <code className="bg-black/20 px-1 py-0.5 rounded text-[11px] font-mono">X-RateLimit-Remaining: 98</code>,{' '}
                    <code className="bg-black/20 px-1 py-0.5 rounded text-[11px] font-mono">X-RateLimit-Reset: 1776510000</code>.
                    <br />
                    If the limit is exceeded, HTTP 429 is returned with a <code className="bg-black/20 px-1 py-0.5 rounded text-[11px] font-mono">Retry-After: seconds</code> header.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Full Response Schema</h4>
                <pre className="rounded-lg bg-[#0b0b10] p-3 text-xs text-[#e5e5ec] font-mono overflow-x-auto">
                  {`{
  "call_id": 123,
  "campaign_id": 42,
  "status": "completed",
  "phone": "+919876543210",
  "name": "Alex Mercer",
  "duration": 48,
  "cost": "1.60",
  "sentiment": "positive",
  "summary": "Customer requested pricing breakdown for commercial plan.",
  "transcript": "AI: Hello Alex... Customer: Yes I am interested...",
  "answers": {
    "interested": "yes",
    "budget": "80L"
  },
  "metadata": {
    "lead_source": "landing_page",
    "crm_id": "CRM-4019"
  },
  "recording_url": "https://storage.example.com/recordings/rec_981.mp3",
  "error_message": null,
  "created_at": "2026-10-17T10:00:00.000Z",
  "updated_at": "2026-10-17T10:00:52.000Z"
}`}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: GET /api/v1/campaigns */}
          {activeRefTab === 'campaigns' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded">
                  GET
                </span>
                <code className="font-mono text-sm text-foreground">/api/v1/campaigns</code>
                <span className="text-muted-foreground">— List user&apos;s campaigns and webhook configs</span>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Response Schema</h4>
                <pre className="rounded-lg bg-[#0b0b10] p-3 text-xs text-[#e5e5ec] font-mono overflow-x-auto">
                  {`{
  "success": true,
  "campaigns": [
    {
      "id": 42,
      "name": "Website Leads Inbound",
      "type": "api",
      "status": "active",
      "agent_id": 1,
      "webhook_url": "https://your-crm.com/api/call-outcome",
      "total_contacts": 150,
      "completed_calls": 148,
      "connected_calls": 120,
      "total_cost": "240.00",
      "created_at": "2026-10-17T09:00:00.000Z"
    }
  ]
}`}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: Call Outcome Webhook */}
          {activeRefTab === 'webhook' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs bg-purple-500/10 text-purple-400 border border-purple-500/20 px-2 py-0.5 rounded">
                  WEBHOOK
                </span>
                <span className="font-mono text-sm font-semibold text-purple-400">POST {'{campaign.webhook_url}'}</span>
                <span className="text-muted-foreground">— Instant call outcome notification</span>
              </div>

              {/* Webhook Behavior Card */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-border bg-surface-hover/20 p-3 space-y-1">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <RefreshCw className="size-3.5 text-purple-400" />
                    Automatic Retry Policy
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    If your server returns non-2xx or times out, CallDesk automatically retries up to 3 times with exponential backoff:
                    <br />
                    • <strong>Attempt 1:</strong> Immediate upon call completion
                    <br />
                    • <strong>Attempt 2:</strong> 5 seconds later
                    <br />
                    • <strong>Attempt 3:</strong> 30 seconds later
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-surface-hover/20 p-3 space-y-1">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-emerald-400" />
                    Audit Log &amp; Safety
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    All attempts are recorded in <code className="font-mono">webhook_delivery_logs</code> with HTTP status code and error message.
                    Calls are guarded against double-billing idempotently.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">Dispatched JSON Payload</h4>
                <pre className="rounded-lg bg-[#0b0b10] p-3 text-xs text-[#e5e5ec] font-mono overflow-x-auto">
                  {`{
  "event": "call.completed",
  "call_id": 123,
  "campaign_id": 42,
  "phone": "+919876543210",
  "name": "Alex Mercer",
  "status": "completed",
  "duration": 48,
  "cost": "1.60",
  "sentiment": "positive",
  "summary": "Customer confirmed interest and budget of 80L.",
  "transcript": "Agent: Hi Alex... Customer: Yes please share details...",
  "answers": {
    "interested": "yes",
    "budget": "80L"
  },
  "recording_url": "https://storage.example.com/recordings/call_123.mp3",
  "metadata": {
    "lead_source": "landing_page",
    "crm_id": "CRM-4019"
  },
  "created_at": "2026-10-17T10:00:00.000Z",
  "completed_at": "2026-10-17T10:00:52.000Z"
}`}
                </pre>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
