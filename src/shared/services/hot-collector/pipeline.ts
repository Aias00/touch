import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';
import { md5 } from '@/shared/lib/hash';
import { getUuid } from '@/shared/lib/hash';
import { findHotSourceById } from '@/shared/models/hot_source';
import { createHotRun, updateHotRunById } from '@/shared/models/hot_run';
import { createHotRunEvents } from '@/shared/models/hot_run_event';

import { collectMpHotSnapshotSource } from './adapters/mp-hot-snapshot';
import { collectRssSource } from './adapters/rss';
import { enrichItem } from './enrichment';
import type { CollectSummary, HotCollectorSourceConfig, NormalizedHotItem } from './types';

export function parseSourceConfig(row: {
  id: string;
  adapterKind: string;
  title: string;
  description: string | null;
  enabled: boolean;
  baseUrl: string | null;
  configJson: string;
}): HotCollectorSourceConfig | null {
  if (row.adapterKind !== 'rss-generic' && row.adapterKind !== 'mp-hot-snapshot') {
    return null;
  }

  let cfg: Record<string, unknown> = {};
  try {
    cfg = JSON.parse(row.configJson || '{}');
  } catch {}

  const seedUrls: string[] = Array.isArray(cfg.seedUrls)
    ? (cfg.seedUrls as string[])
    : typeof cfg.seedUrls === 'string'
      ? [cfg.seedUrls]
      : [];

  return {
    sourceId: row.id,
    adapterKind: row.adapterKind as 'rss-generic' | 'mp-hot-snapshot',
    title: row.title,
    description: row.description ?? undefined,
    enabled: row.enabled,
    baseUrl: row.baseUrl ?? undefined,
    seedUrls,
    config: {
      timeoutSeconds: (cfg.timeoutSeconds as number) ?? 20,
      freshnessHours: cfg.freshnessHours
        ? (cfg.freshnessHours as number)
        : cfg.freshnessDays
          ? (cfg.freshnessDays as number) * 24
          : 7 * 24,
      category: (cfg.category as string) ?? undefined,
      trustedArticleHosts: (cfg.trustedArticleHosts as string[]) ?? undefined,
      trustedAccountHosts: (cfg.trustedAccountHosts as string[]) ?? undefined,
      resolveDetailLinks: (cfg.resolveDetailLinks as boolean) ?? false,
    },
  };
}

async function persistItems(
  sourceId: string,
  items: NormalizedHotItem[],
  runId: string
): Promise<{ inserted: number; updated: number }> {
  if (items.length === 0) return { inserted: 0, updated: 0 };

  const ids = items.map((item) => md5(`${sourceId}:${item.externalId}`));

  const existing = await db()
    .select({ id: hotItem.id })
    .from(hotItem)
    .where(and(inArray(hotItem.id, ids), isNull(hotItem.deletedAt)));

  const existingSet = new Set(existing.map((r: { id: string }) => r.id));
  let inserted = 0;
  let updated = 0;

  const now = new Date();

  for (const item of items) {
    const id = md5(`${sourceId}:${item.externalId}`);
    const publishedAt = item.publishedAt ?? null;

    const dayLabel = publishedAt
      ? `${publishedAt.getMonth() + 1}月${publishedAt.getDate()}日`
      : '采集内容';
    const timeLabel = publishedAt
      ? `${String(publishedAt.getHours()).padStart(2, '0')}:${String(publishedAt.getMinutes()).padStart(2, '0')}`
      : '00:00';

    const record = {
      id,
      sourceId,
      externalId: item.externalId,
      canonicalUrl: item.canonicalUrl ?? null,
      dayLabel,
      timeLabel,
      title: item.title,
      summary: item.summary ?? null,
      body: null,
      quoted: null,
      reason: item.metrics.reason,
      publishedAt,
      author: item.author ?? '',
      sourceName: '',
      sourceHandle: '',
      badge: item.metrics.sourceCategoryLabel,
      score: item.metrics.hotScore,
      contentType: item.contentType,
      tagsJson: JSON.stringify(item.tags),
      metricsJson: JSON.stringify(item.metrics),
      rawRefJson: JSON.stringify(item.rawRef),
      contentHash: item.contentHash || md5(`${item.externalId}:${item.title}`),
      hasMedia: false,
      status: 'published',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await db()
      .insert(hotItem)
      .values(record)
      .onConflictDoUpdate({
        target: hotItem.id,
        set: {
          canonicalUrl: record.canonicalUrl,
          dayLabel: record.dayLabel,
          timeLabel: record.timeLabel,
          title: record.title,
          summary: record.summary,
          reason: record.reason,
          publishedAt: record.publishedAt,
          author: record.author,
          badge: record.badge,
          score: record.score,
          tagsJson: record.tagsJson,
          metricsJson: record.metricsJson,
          rawRefJson: record.rawRefJson,
          contentHash: record.contentHash,
          status: record.status,
          updatedAt: now,
          deletedAt: null,
        },
      });

    if (existingSet.has(id)) {
      updated++;
    } else {
      inserted++;
    }
  }

  return { inserted, updated };
}

export async function executeCollect(
  sourceId: string,
  options: { limit?: number; triggerType?: 'manual' | 'scheduler' } = {}
): Promise<CollectSummary> {
  const { limit = 30, triggerType = 'manual' } = options;

  const sourceRow = await findHotSourceById(sourceId);
  if (!sourceRow) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  const sourceCfg = parseSourceConfig(sourceRow);
  if (!sourceCfg) {
    throw new Error(`Source ${sourceId} has unsupported adapterKind: ${sourceRow.adapterKind}`);
  }

  const runId = getUuid();
  const startedAt = new Date();
  await createHotRun({
    id: runId,
    sourceId,
    status: 'running',
    triggerType,
    requestJson: JSON.stringify({ limit }),
    summaryJson: '{}',
    errorMessage: null,
    startedAt,
    finishedAt: null,
    deletedAt: null,
  });

  const logEvent = async (node: string, message: string, payload: unknown = {}) => {
    await createHotRunEvents([{
      id: getUuid(),
      hotRunId: runId,
      sourceId,
      backendRunId: '',
      node,
      message,
      payloadJson: JSON.stringify(payload),
      occurredAt: new Date(),
      deletedAt: null,
    }]);
  };

  try {
    await logEvent('discover', `开始采集 ${sourceCfg.seedUrls.length} 个 feed`);

    let rawItems;
    if (sourceCfg.adapterKind === 'rss-generic') {
      rawItems = await collectRssSource(sourceCfg, limit);
    } else if (sourceCfg.adapterKind === 'mp-hot-snapshot') {
      rawItems = await collectMpHotSnapshotSource(sourceCfg, limit);
    } else {
      throw new Error(`Adapter ${sourceCfg.adapterKind} not yet implemented`);
    }

    await logEvent('normalize', `解析到 ${rawItems.length} 条原始条目`);

    const enriched = rawItems.map((item) => enrichItem(sourceCfg, item));
    await logEvent('enrich', `评分完成，最高分: ${Math.max(...enriched.map((i) => i.metrics.hotScore), 0)}`);

    const { inserted, updated } = await persistItems(sourceId, enriched, runId);
    await logEvent('persist', `写入完成: 新增 ${inserted} 条，更新 ${updated} 条`);

    const summary: CollectSummary = { total: enriched.length, inserted, updated };

    await updateHotRunById(runId, {
      status: 'completed',
      summaryJson: JSON.stringify(summary),
      finishedAt: new Date(),
    });

    return summary;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await logEvent('error', message, { error: message });
    await updateHotRunById(runId, {
      status: 'failed',
      errorMessage: message,
      summaryJson: '{}',
      finishedAt: new Date(),
    });
    throw err;
  }
}
