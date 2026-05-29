import { betterAuth, BetterAuthOptions } from 'better-auth';

import { getAllConfigs } from '@/shared/models/config';

import { getAuthOptions } from './config';

const AUTH_CACHE_TTL_MS = 5 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __authInstance: ReturnType<typeof betterAuth> | undefined;
  // eslint-disable-next-line no-var
  var __authInstanceExpiresAt: number;
}

// get auth instance in server side
export async function getAuth() {
  const now = Date.now();
  if (globalThis.__authInstance && now < (globalThis.__authInstanceExpiresAt ?? 0)) {
    return globalThis.__authInstance;
  }

  const configs = await getAllConfigs();
  const authOptions = await getAuthOptions(configs);
  // betterAuth() is synchronous; assigning before any await closes the
  // stampede window in Node.js (single-threaded). In Cloudflare Workers
  // each request runs in its own isolate so there is no shared globalThis
  // — each isolate cold-starts once and caches independently.
  globalThis.__authInstance = betterAuth(authOptions as BetterAuthOptions);
  globalThis.__authInstanceExpiresAt = now + AUTH_CACHE_TTL_MS;

  return globalThis.__authInstance;
}
