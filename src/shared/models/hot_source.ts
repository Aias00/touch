import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotItem, hotRun, hotSource } from '@/config/db/schema';

export type HotSource = typeof hotSource.$inferSelect;
export type NewHotSource = typeof hotSource.$inferInsert;
export type UpdateHotSource = Partial<Omit<NewHotSource, 'id' | 'createdAt'>>;

function parseRunSummary(summaryJson: string | null) {
  if (!summaryJson) {
    return {};
  }

  try {
    return JSON.parse(summaryJson);
  } catch {
    return {};
  }
}

type HotSourceOverviewItem = HotSource & {
  itemCount: number;
  latestRun: (typeof hotRun.$inferSelect) | null;
  latestRunFailedCount: number;
  latestRunSucceededCount: number;
  latestRunRequestedCount: number;
  hasFailures: boolean;
  hasRuns: boolean;
};

export async function upsertHotSource(values: NewHotSource) {
  const [result] = await db()
    .insert(hotSource)
    .values(values)
    .onConflictDoUpdate({
      target: hotSource.id,
      set: {
        adapterKind: values.adapterKind,
        title: values.title,
        description: values.description,
        enabled: values.enabled,
        baseUrl: values.baseUrl,
        configJson: values.configJson,
        sort: values.sort,
        updatedAt: new Date(),
        deletedAt: null,
      },
    })
    .returning();

  return result;
}

export async function getHotSources() {
  return db()
    .select()
    .from(hotSource)
    .where(isNull(hotSource.deletedAt))
    .orderBy(hotSource.sort, hotSource.title);
}

export async function getHotSourcesOverview({
  query,
  enabled,
  runState,
  sort = 'updated_desc',
}: {
  query?: string;
  enabled?: 'enabled' | 'disabled';
  runState?: 'all' | 'failed' | 'healthy' | 'no_runs';
  sort?:
    | 'updated_desc'
    | 'title_asc'
    | 'item_count_desc'
    | 'latest_run_desc'
    | 'failure_first';
} = {}) {
  const sources = await getHotSources();
  if (sources.length === 0) {
    return [];
  }

  // Use a subquery instead of inArray(sourceIds) to avoid SQLite's
  // SQLITE_LIMIT_VARIABLE_NUMBER (default 999) when there are many sources.
  const activeSourceIdsSubquery = db()
    .select({ id: hotSource.id })
    .from(hotSource)
    .where(isNull(hotSource.deletedAt));

  const [itemCounts, latestRuns] = await Promise.all([
    db()
      .select({
        sourceId: hotItem.sourceId,
        count: count(),
      })
      .from(hotItem)
      .where(and(inArray(hotItem.sourceId, activeSourceIdsSubquery), isNull(hotItem.deletedAt)))
      .groupBy(hotItem.sourceId),
    db()
      .select()
      .from(hotRun)
      .where(and(inArray(hotRun.sourceId, activeSourceIdsSubquery), isNull(hotRun.deletedAt)))
      .orderBy(desc(hotRun.startedAt), desc(hotRun.createdAt)),
  ]);

  const itemCountMap = new Map<string, number>(
    itemCounts.map((item: { sourceId: string; count: unknown }) => [
      item.sourceId,
      Number(item.count || 0),
    ])
  );
  const latestRunMap = new Map<string, typeof latestRuns[number]>();
  for (const run of latestRuns as typeof hotRun.$inferSelect[]) {
    if (!latestRunMap.has(run.sourceId)) {
      latestRunMap.set(run.sourceId, run);
    }
  }

  const overview = sources.map((source: HotSource) => {
    const latestRun = latestRunMap.get(source.id) || null;
    const summary = parseRunSummary(latestRun?.summaryJson || null);
    const trigger = summary?.backendTrigger || {};
    const latestRunFailedCount = Number(trigger.failed || 0);
    const latestRunSucceededCount = Number(trigger.succeeded || 0);
    const latestRunRequestedCount = Number(trigger.requested || 0);

    return {
      ...source,
      itemCount: itemCountMap.get(source.id) || 0,
      latestRun,
      latestRunFailedCount,
      latestRunSucceededCount,
      latestRunRequestedCount,
      hasFailures: latestRunFailedCount > 0,
      hasRuns: !!latestRun,
    } satisfies HotSourceOverviewItem;
  });

  let filtered = overview;
  const normalizedQuery = (query || '').trim().toLowerCase();
  if (normalizedQuery) {
    filtered = filtered.filter((item: HotSourceOverviewItem) =>
      [
        item.title,
        item.id,
        item.adapterKind,
        item.description || '',
        item.baseUrl || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }

  if (enabled === 'enabled') {
    filtered = filtered.filter((item: HotSourceOverviewItem) => item.enabled);
  } else if (enabled === 'disabled') {
    filtered = filtered.filter((item: HotSourceOverviewItem) => !item.enabled);
  }

  if (runState === 'failed') {
    filtered = filtered.filter((item: HotSourceOverviewItem) => item.hasFailures);
  } else if (runState === 'healthy') {
    filtered = filtered.filter(
      (item: HotSourceOverviewItem) => item.hasRuns && !item.hasFailures
    );
  } else if (runState === 'no_runs') {
    filtered = filtered.filter((item: HotSourceOverviewItem) => !item.hasRuns);
  }

  filtered.sort((a: HotSourceOverviewItem, b: HotSourceOverviewItem) => {
    if (sort === 'title_asc') {
      return a.title.localeCompare(b.title);
    }

    if (sort === 'item_count_desc') {
      return (
        b.itemCount - a.itemCount ||
        b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    }

    if (sort === 'latest_run_desc') {
      const aTime = a.latestRun?.finishedAt?.getTime() || 0;
      const bTime = b.latestRun?.finishedAt?.getTime() || 0;
      return bTime - aTime || a.title.localeCompare(b.title);
    }

    if (sort === 'failure_first') {
      return (
        Number(b.hasFailures) - Number(a.hasFailures) ||
        b.latestRunFailedCount - a.latestRunFailedCount ||
        b.itemCount - a.itemCount ||
        b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    }

    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  return filtered;
}

export async function findHotSourceById(id: string) {
  const [result] = await db()
    .select()
    .from(hotSource)
    .where(and(eq(hotSource.id, id), isNull(hotSource.deletedAt)));

  return result;
}
