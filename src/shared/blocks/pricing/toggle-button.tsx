'use client';

import { useState } from 'react';

import { Switch } from '@/shared/components/ui/switch';

export function ToggleButton({
  planId,
  enabled: initialEnabled,
}: {
  planId: string;
  enabled: boolean;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);

  async function handleToggle() {
    const next = !enabled;
    setEnabled(next);
    try {
      const res = await fetch(`/api/admin/pricing/plans/${planId}/toggle`, {
        method: 'PATCH',
      });
      const data = await res.json();
      if (data.code !== 0) {
        setEnabled(!next);
      }
    } catch {
      setEnabled(!next);
    }
  }

  return <Switch checked={enabled} onCheckedChange={handleToggle} />;
}
