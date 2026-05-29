#!/usr/bin/env node
import { upsertHotSource } from '@/shared/models/hot_source';
import { DEFAULT_HOT_SOURCE_SEEDS } from '@/shared/services/hot-collector/seeds';

async function main() {
  console.log(`[seed-hot-sources] seeding ${DEFAULT_HOT_SOURCE_SEEDS.length} sources...`);

  let inserted = 0;
  let failed = 0;

  for (const seed of DEFAULT_HOT_SOURCE_SEEDS) {
    try {
      await upsertHotSource({
        id: seed.id,
        adapterKind: seed.adapterKind,
        title: seed.title,
        description: seed.description,
        enabled: seed.enabled,
        baseUrl: seed.baseUrl,
        configJson: seed.configJson,
        sort: seed.sort,
        deletedAt: null,
      });
      inserted++;
      console.log(`  ✓ ${seed.id}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ ${seed.id}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`[seed-hot-sources] done inserted=${inserted} failed=${failed}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[seed-hot-sources] fatal:', err);
  process.exit(1);
});
