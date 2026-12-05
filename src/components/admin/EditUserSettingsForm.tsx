'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import type { BillingPulseSeconds } from '@/types';

export function EditUserSettingsForm({
  userId,
  initialRateConnected,
  initialPulseSeconds,
  initialRateUnconnected,
  initialIsActive,
  initialDeveloperAccess,
}: {
  userId: string;
  initialRateConnected: number;
  initialPulseSeconds: BillingPulseSeconds;
  initialRateUnconnected: number;
  initialIsActive: boolean;
  initialDeveloperAccess: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [rateConnected, setRateConnected] = useState(String(initialRateConnected));
  const [pulseSeconds, setPulseSeconds] = useState<string>(String(initialPulseSeconds));
  const [rateUnconnected, setRateUnconnected] = useState(String(initialRateUnconnected));
  const [isActive, setIsActive] = useState(initialIsActive);
  const [developerAccess, setDeveloperAccess] = useState(initialDeveloperAccess);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const body: Record<string, unknown> = {
        ratePerConnectedMinute: Number(rateConnected),
        billingPulseSeconds: Number(pulseSeconds),
        ratePerUnconnectedCall: Number(rateUnconnected),
        isActive,
        developerAccess,
      };
      if (password.trim().length > 0) body.password = password;

      const resp = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) {
        toast.error(data.error || 'Failed to update settings');
        return;
      }
      setPassword('');
      toast.success('Settings updated');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="pulse">Billing pulse</Label>
        <Select id="pulse" value={pulseSeconds} onChange={(e) => setPulseSeconds(e.target.value)}>
          <option value="60">60 seconds (1 min)</option>
          <option value="30">30 seconds</option>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="rc">Rate / {pulseSeconds}s pulse (₹)</Label>
          <Input
            id="rc"
            type="number"
            step="0.01"
            min="0"
            value={rateConnected}
            onChange={(e) => setRateConnected(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="ru">Rate / unconnected call (₹)</Label>
          <Input
            id="ru"
            type="number"
            step="0.01"
            min="0"
            value={rateUnconnected}
            onChange={(e) => setRateUnconnected(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="size-4 rounded border-border text-primary focus:ring-primary/30"
          />
          Account active
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={developerAccess}
            onChange={(e) => setDeveloperAccess(e.target.checked)}
            className="size-4 rounded border-border text-primary focus:ring-primary/30"
          />
          <span>
            Developer access
            <span className="ml-1 text-xs text-muted-foreground">
              (shows the API Developer tab in the user&apos;s sidebar)
            </span>
          </span>
        </label>
      </div>

      <div>
        <Label htmlFor="pw">Reset password (leave blank to keep current)</Label>
        <Input
          id="pw"
          type="password"
          autoComplete="new-password"
          placeholder="New password — min 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          maxLength={72}
        />
      </div>

      <Button type="submit" size="sm" loading={loading}>
        Save changes
      </Button>
    </form>
  );
}
