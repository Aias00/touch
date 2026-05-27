import { and, desc, eq, inArray, isNull, like, or } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';
import { md5 } from '@/shared/lib/hash';
import {
  findHotCheckpointBySourceId,
  upsertHotCheckpoint,
} from '@/shared/models/hot_checkpoint';
import { createHotRun, updateHotRunById } from '@/shared/models/hot_run';
import { createHotRunEvents } from '@/shared/models/hot_run_event';
import { upsertHotSource } from '@/shared/models/hot_source';
import type {
  HotBackendCollectRunDetail,
  HotBackendTriggerSummary,
} from './hot-backend';

import {
  filterHotFeedItemsByQuery,
  HotFeedItem,
  loadDefaultHotFeedDocument,
  loadHotFeedSnapshotDocument,
  loadHotFeedSnapshot,
} from './hot-feed';

export const HOT_SNAPSHOT_SOURCE_ID = 'hot-feed-snapshot';

function buildHotFeedExternalId(item: HotFeedItem) {
  if (item.link) {
    return item.link;
  }

  return md5(
    [
      item.day,
      item.time,
      item.source,
      item.handle,
      item.title,
      item.body,
      item.quoted,
      item.reason,
      item.tags.join('|'),
    ].join('::')
  );
}

function getHotFeedSummary(item: HotFeedItem) {
  return item.reason || item.quoted || item.body || item.title;
}

function toShanghaiTimestampString(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
) {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mi = String(minute).padStart(2, '0');

  return `${year}-${mm}-${dd}T${hh}:${mi}:00+08:00`;
}

export function parseHotFeedPublishedAt(
  dayLabel: string,
  timeLabel: string,
  now: Date = new Date()
) {
  const dayMatch = dayLabel.match(/(\d{1,2})月(\d{1,2})日/);
  const timeMatch = timeLabel.match(/(\d{1,2}):(\d{2})/);
  if (!dayMatch || !timeMatch) {
    return null;
  }

  const month = Number.parseInt(dayMatch[1], 10);
  const day = Number.parseInt(dayMatch[2], 10);
  const hour = Number.parseInt(timeMatch[1], 10);
  const minute = Number.parseInt(timeMatch[2], 10);
  if (
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return null;
  }

  let year = now.getUTCFullYear();
  let publishedAt = new Date(
    toShanghaiTimestampString(year, month, day, hour, minute)
  );
  if (publishedAt.getTime() > now.getTime() + 7 * 24 * 60 * 60 * 1000) {
    year -= 1;
    publishedAt = new Date(
      toShanghaiTimestampString(year, month, day, hour, minute)
    );
  }

  return Number.isFinite(publishedAt.getTime()) ? publishedAt.getTime() : null;
}

function toHotItemRecord(sourceId: string, item: HotFeedItem, index: number) {
  const externalId = buildHotFeedExternalId(item);
  const id = md5(`${sourceId}:${externalId}`);
  const publishedAtMs = parseHotFeedPublishedAt(item.day, item.time);

  return {
    id,
    sourceId,
    externalId,
    canonicalUrl: item.link || null,
    dayLabel: item.day,
    timeLabel: item.time,
    title: item.title,
    summary: getHotFeedSummary(item),
    body: item.body || null,
    quoted: item.quoted || null,
    reason: item.reason || null,
    publishedAt: publishedAtMs ? new Date(publishedAtMs) : null,
    author: item.source,
    sourceName: item.source,
    sourceHandle: item.handle,
    badge: item.badge || '精选',
    score: item.score,
    contentType: 'feed_item',
    tagsJson: JSON.stringify(item.tags),
    metricsJson: JSON.stringify({
      score: item.score,
      hasMedia: item.hasMedia,
      feedOrder: index,
    }),
    rawRefJson: JSON.stringify({
      day: item.day,
      time: item.time,
      link: item.link,
    }),
    contentHash: md5(
      [item.title, item.body, item.quoted, item.reason, item.tags.join('|')].join(
        '::'
      )
    ),
    hasMedia: item.hasMedia,
    status: 'published',
    deletedAt: null,
  } as const;
}

async function hasStoredHotFeedItems() {
  const [result] = await db()
    .select({ id: hotItem.id })
    .from(hotItem)
    .where(and(isNull(hotItem.deletedAt), eq(hotItem.status, 'published')))
    .limit(1);

  return !!result;
}

export async function importHotFeedSnapshotItems({
  sourceId,
  sourceTitle,
  items,
  triggerType = 'manual',
  snapshotHash,
  triggerSummary,
  backendRunDetails,
}: {
  sourceId: string;
  sourceTitle: string;
  items: HotFeedItem[];
  triggerType?: 'manual' | 'scheduler' | 'api';
  snapshotHash?: string;
  triggerSummary?: HotBackendTriggerSummary | null;
  backendRunDetails?: Array<
    HotBackendCollectRunDetail & { sourceId: string; runId: string }
  >;
}) {
  await upsertHotSource({
    id: sourceId,
    adapterKind: 'snapshot',
    title: sourceTitle,
    description: 'Imported from hot snapshot feed',
    enabled: true,
    baseUrl: '',
    configJson: JSON.stringify({ source: 'snapshot' }),
    sort: 0,
    deletedAt: null,
  });

  const checkpoint = await findHotCheckpointBySourceId(sourceId);
  const checkpointData = checkpoint?.checkpointJson
    ? JSON.parse(checkpoint.checkpointJson)
    : {};

  const run = await createHotRun({
    id: md5(`${sourceId}:${Date.now()}:import`),
    sourceId,
    status: 'running',
    triggerType,
    requestJson: JSON.stringify({
      type: 'snapshot_import',
      itemCount: items.length,
      snapshotHash: snapshotHash || '',
    }),
    summaryJson: '{}',
    errorMessage: null,
    startedAt: new Date(),
    finishedAt: null,
    deletedAt: null,
  });

  try {
    const persistAuditEvents = async () => {
      if (!backendRunDetails || backendRunDetails.length === 0) {
        return;
      }

      const eventRows = backendRunDetails.flatMap((detail, detailIndex) =>
        detail.events.map((event, eventIndex) => ({
          id: md5(
            `${run.id}:${detail.runId}:${detailIndex}:${eventIndex}:${event.node}:${event.created_at || ''}`
          ),
          hotRunId: run.id,
          sourceId: detail.sourceId,
          backendRunId: detail.runId,
          node: event.node,
          message: event.message,
          payloadJson: JSON.stringify(event.payload || {}),
          occurredAt: event.created_at ? new Date(event.created_at) : null,
          deletedAt: null,
        }))
      );

      await createHotRunEvents(eventRows);
    };

    if (snapshotHash && checkpointData?.contentHash === snapshotHash) {
      const summary = {
        total: items.length,
        inserted: 0,
        updated: 0,
        skipped: true,
        backendTrigger: triggerSummary || null,
      };

      await persistAuditEvents();

      await updateHotRunById(run.id, {
        status: 'completed',
        summaryJson: JSON.stringify(summary),
        errorMessage: null,
        finishedAt: new Date(),
      });

      return summary;
    }

    const records = items.map((item, index) =>
      toHotItemRecord(sourceId, item, index)
    );
    const existingIds = records.map((record) => record.id);
    const existing =
      existingIds.length > 0
        ? await db()
            .select({ id: hotItem.id })
            .from(hotItem)
            .where(inArray(hotItem.id, existingIds))
        : [];

    const existingIdSet = new Set(
      existing.map((row: { id: string }) => row.id)
    );

    for (const record of records) {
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
            body: record.body,
            quoted: record.quoted,
            reason: record.reason,
            publishedAt: record.publishedAt,
            author: record.author,
            sourceName: record.sourceName,
            sourceHandle: record.sourceHandle,
            badge: record.badge,
            score: record.score,
            contentType: record.contentType,
            tagsJson: record.tagsJson,
            metricsJson: record.metricsJson,
            rawRefJson: record.rawRefJson,
            contentHash: record.contentHash,
            hasMedia: record.hasMedia,
            status: record.status,
            updatedAt: new Date(),
            deletedAt: null,
          },
        });
    }

    const summary = {
      total: records.length,
      inserted: records.filter((record) => !existingIdSet.has(record.id)).length,
      updated: records.filter((record) => existingIdSet.has(record.id)).length,
      skipped: false,
      backendTrigger: triggerSummary || null,
    };

    if (snapshotHash) {
      await upsertHotCheckpoint({
        id: sourceId,
        sourceId,
        checkpointJson: JSON.stringify({
          contentHash: snapshotHash,
          itemCount: items.length,
          importedAt: new Date().toISOString(),
        }),
        deletedAt: null,
      });
    }

    await persistAuditEvents();

    await updateHotRunById(run.id, {
      status: 'completed',
      summaryJson: JSON.stringify(summary),
      errorMessage: null,
      finishedAt: new Date(),
    });

    return summary;
  } catch (error) {
    await updateHotRunById(run.id, {
      status: 'failed',
      summaryJson: JSON.stringify({
        total: items.length,
      }),
      errorMessage:
        error instanceof Error ? error.message : 'unknown hot import error',
      finishedAt: new Date(),
    });
    throw error;
  }
}

function toHotFeedItem(record: typeof hotItem.$inferSelect): HotFeedItem {
  const tags = record.tagsJson ? JSON.parse(record.tagsJson) : [];

  return {
    day: record.dayLabel,
    time: record.timeLabel,
    source: record.sourceName,
    handle: record.sourceHandle,
    collectedAt: record.createdAt ? new Date(record.createdAt).toISOString() : '',
    badge: record.badge,
    score: typeof record.score === 'number' ? record.score : null,
    title: record.title,
    body: record.body || '',
    quoted: record.quoted || '',
    reason: record.reason || '',
    tags: Array.isArray(tags)
      ? tags.map((tag: unknown) => String(tag || '').trim()).filter(Boolean)
      : [],
    hasMedia: Boolean(record.hasMedia),
    link: record.canonicalUrl || '',
  };
}

export async function getStoredHotFeedItems({
  sourceId,
  query = '',
  limit = 120,
}: {
  sourceId?: string;
  query?: string;
  limit?: number;
}) {
  const conditions = [
    isNull(hotItem.deletedAt),
    eq(hotItem.status, 'published'),
    sourceId ? eq(hotItem.sourceId, sourceId) : undefined,
    query
      ? or(
          like(hotItem.title, `%${query}%`),
          like(hotItem.summary, `%${query}%`),
          like(hotItem.body, `%${query}%`),
          like(hotItem.quoted, `%${query}%`),
          like(hotItem.reason, `%${query}%`),
          like(hotItem.sourceName, `%${query}%`),
          like(hotItem.sourceHandle, `%${query}%`),
          like(hotItem.tagsJson, `%${query}%`)
        )
      : undefined,
  ];

  const rows = await db()
    .select()
    .from(hotItem)
    .where(and(...conditions))
    .orderBy(desc(hotItem.publishedAt), desc(hotItem.score), desc(hotItem.createdAt))
    .limit(limit);

  return rows.map(toHotFeedItem);
}

export async function loadHotFeedItemsForDisplay({
  query = '',
  limit = 120,
}: {
  query?: string;
  limit?: number;
}) {
  const storedItems = await getStoredHotFeedItems({ query, limit });
  if (storedItems.length > 0) {
    return storedItems;
  }

  if (await hasStoredHotFeedItems()) {
    return [];
  }

  const snapshotItems = await loadHotFeedSnapshot();
  return filterHotFeedItemsByQuery(snapshotItems, query).slice(0, limit);
}

export async function importDefaultHotFeedSnapshot() {
  const document = await loadDefaultHotFeedDocument();
  if (!document || document.items.length === 0) {
    throw new Error('No hot feed snapshot items were found');
  }

  return importHotFeedSnapshotItems({
    sourceId: HOT_SNAPSHOT_SOURCE_ID,
    sourceTitle:
      document.sourceKind === 'api' ? 'Hot Backend Feed' : 'Hot Feed Snapshot',
    items: document.items,
    triggerType: 'manual',
    snapshotHash: document.contentHash,
  });
}
