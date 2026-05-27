'use client';

import { authClient } from '@/core/auth/client';
import { User as UserType } from '@/shared/models/user';

export function extractAuthSessionUser(payload: any): UserType | null {
  const user = payload?.data?.user ?? payload?.user ?? payload?.data?.data?.user ?? null;
  return user && typeof user === 'object' ? (user as UserType) : null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForAuthSessionUser({
  attempts = 6,
  delayMs = 250,
}: {
  attempts?: number;
  delayMs?: number;
} = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response: any = await authClient.getSession();
      const user = extractAuthSessionUser(response);
      if (user?.id) {
        return user;
      }
    } catch {
      // ignore transient getSession failures during auth cookie propagation
    }

    if (attempt < attempts - 1) {
      await sleep(delayMs);
    }
  }

  return null;
}
