#!/usr/bin/env node
import { getHotSources, type HotSource } from '@/shared/models/hot_source';
import { executeCollect } from '@/shared/services/hot-collector/pipeline';

function parseBooleanEnv(value: string | undefined, fallback: boolean) {
  if (value === undefined) return fallback;
  return !['0', 'false', 'off', 'no'].includes(value.toLowerCase());
}

async function runCollectCycle() {
  const sources = await getHotSources();
  const targets = sources.filter(
    (s: HotSource) =>
      s.enabled &&
      (s.adapterKind === 'rss-generic' || s.adapterKind === 'mp-hot-snapshot')
  );

  if (targets.length === 0) {
    console.log('[hot-collect-worker] no enabled collector sources');
    return { total: 0, succeeded: 0, failed: 0 };
  }

  const limit = Number.parseInt(process.env.HOT_COLLECT_LIMIT || '30', 10);
  let succeeded = 0;
  let failed = 0;

  for (const source of targets) {
    try {
      const summary = await executeCollect(source.id, { limit, triggerType: 'scheduler' });
      succeeded++;
      console.log(
        `[hot-collect-worker] ${source.id} ok inserted=${summary.inserted} updated=${summary.updated}`
      );
    } catch (err) {
      failed++;
      console.error(`[hot-collect-worker] ${source.id} failed:`, err instanceof Error ? err.message : err);
    }
  }

  return { total: targets.length, succeeded, failed };
}

async function main() {
  const once = process.argv.includes('--once');
  const collectOnStart = parseBooleanEnv(process.env.HOT_COLLECT_ON_START, true);
  const intervalMs = Number.parseInt(
    process.env.HOT_COLLECT_INTERVAL_MS || '1800000',
    10
  );

  if (collectOnStart || once) {
    try {
      const result = await runCollectCycle();
      console.log(`[hot-collect-worker] cycle done total=${result.total} succeeded=${result.succeeded} failed=${result.failed}`);
    } catch (err) {
      console.error('[hot-collect-worker] cycle failed', err);
      if (once) process.exit(1);
    }
  }

  if (once) return;

  do {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    try {
      const result = await runCollectCycle();
      console.log(`[hot-collect-worker] cycle done total=${result.total} succeeded=${result.succeeded} failed=${result.failed}`);
    } catch (err) {
      console.error('[hot-collect-worker] cycle failed', err);
    }
  } while (true);
}

main().catch((err) => {
  console.error('[hot-collect-worker] fatal error', err);
  process.exit(1);
});
