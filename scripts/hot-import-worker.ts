#!/usr/bin/env node

import { importHotFeedSnapshotItems } from '@/shared/services/hot-feed-store';
import { loadDefaultHotFeedDocument } from '@/shared/services/hot-feed';
import { HOT_SNAPSHOT_SOURCE_ID } from '@/shared/services/hot-feed-store';
import {
  getHotBackendCollectSourceConfigs,
  getHotBackendCollectRun,
  triggerHotBackendCollection,
} from '@/shared/services/hot-backend';
import { upsertHotSource } from '@/shared/models/hot_source';

function parseBooleanEnv(value: string | undefined, fallback: boolean) {
  if (value === undefined) {
    return fallback;
  }

  return !['0', 'false', 'off', 'no'].includes(value.toLowerCase());
}

async function maybeTriggerHotBackendCollection() {
  const baseUrl = (process.env.HOT_BACKEND_API_URL || '').trim();
  const shouldTrigger = parseBooleanEnv(
    process.env.HOT_BACKEND_TRIGGER_COLLECTION,
    false
  );
  if (!baseUrl || !shouldTrigger) {
    return null;
  }

  const limit = Number.parseInt(
    process.env.HOT_BACKEND_TRIGGER_LIMIT || '20',
    10
  );
  const sourceIds = (process.env.HOT_BACKEND_TRIGGER_SOURCE_IDS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const sourceConfigs = await getHotBackendCollectSourceConfigs(baseUrl);
  for (const source of sourceConfigs) {
    await upsertHotSource({
      id: source.sourceId,
      adapterKind: source.adapterKind || 'collector',
      title: source.title,
      description: source.description,
      enabled: source.enabled,
      baseUrl: source.baseUrl,
      configJson: JSON.stringify({
        seedUrls: source.seedUrls,
        ...source.configJson,
      }),
      sort: 0,
      deletedAt: null,
    });
  }

  return triggerHotBackendCollection({
    baseUrl,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 20,
    sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
  });
}

async function runImportCycle(triggerType: 'scheduler' | 'manual') {
  const baseUrl = (process.env.HOT_BACKEND_API_URL || '').trim();
  const triggerSummary = await maybeTriggerHotBackendCollection();
  const backendRunDetails =
    baseUrl && triggerSummary
      ? await Promise.all(
          triggerSummary.results
            .filter(
              (result): result is (typeof triggerSummary.results)[number] & {
                runId: string;
              } => result.ok === true && !!result.runId
            )
            .map(async (result) => ({
              ...(await getHotBackendCollectRun({
                baseUrl,
                runId: result.runId,
              })),
              sourceId: result.sourceId,
              runId: result.runId,
            }))
        )
      : [];

  if (triggerSummary) {
    console.log(
      `[hot-import-worker] triggered hot backend sources requested=${triggerSummary.requested} succeeded=${triggerSummary.succeeded} failed=${triggerSummary.failed}`
    );
  }

  const document = await loadDefaultHotFeedDocument();
  if (!document || document.items.length === 0) {
    throw new Error('No hot feed snapshot items were found');
  }

  return importHotFeedSnapshotItems({
    sourceId: HOT_SNAPSHOT_SOURCE_ID,
    sourceTitle:
      document.sourceKind === 'api' ? 'Hot Backend Feed' : 'Hot Feed Snapshot',
    items: document.items,
    triggerType,
    snapshotHash: document.contentHash,
    triggerSummary,
    backendRunDetails,
  });
}

async function main() {
  const once = process.argv.includes('--once');
  const importOnStart = parseBooleanEnv(
    process.env.HOT_SNAPSHOT_IMPORT_ON_START,
    true
  );
  const intervalMs = Number.parseInt(
    process.env.HOT_SNAPSHOT_IMPORT_INTERVAL_MS || '1800000',
    10
  );

  if (importOnStart || once) {
    try {
      const summary = await runImportCycle('scheduler');
      const action = summary.skipped ? 'skipped unchanged snapshot' : 'imported';
      console.log(
        `[hot-import-worker] ${action} total=${summary.total} inserted=${summary.inserted} updated=${summary.updated}`
      );
    } catch (error) {
      console.error('[hot-import-worker] import failed', error);
      if (once) {
        process.exit(1);
      }
    }
  }

  if (once) {
    return;
  }

  do {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));

    try {
      const summary = await runImportCycle('scheduler');
      const action = summary.skipped ? 'skipped unchanged snapshot' : 'imported';
      console.log(
        `[hot-import-worker] ${action} total=${summary.total} inserted=${summary.inserted} updated=${summary.updated}`
      );
    } catch (error) {
      console.error('[hot-import-worker] import failed', error);
    }
  } while (true);
}

main().catch((error) => {
  console.error('[hot-import-worker] fatal error', error);
  process.exit(1);
});
