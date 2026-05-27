'use client';

import { useEffect, useState } from 'react';

import {
  formatBrowserDateTime,
  formatDeterministicDateTime,
} from '@/shared/lib/time';

export function DateTimeText({
  value,
  empty = '-',
  withSeconds = true,
}: {
  value: string;
  empty?: string;
  withSeconds?: boolean;
}) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  if (!value) {
    return <>{empty}</>;
  }

  const text = hydrated
    ? formatBrowserDateTime(value, { withSeconds })
    : formatDeterministicDateTime(value, { withSeconds });

  return <span suppressHydrationWarning>{text}</span>;
}
