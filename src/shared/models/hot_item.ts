import { and, count, desc, eq, isNull, like, or } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';

export type HotItem = typeof hotItem.$inferSelect;

export interface HotItemDisplay {
  id: string;
  sourceId: string;
  canonicalUrl: string | null;
  dayLabel: string;
  timeLabel: string;
  title: string;
  summary: string | null;
  body: string | null;
  quoted: string | null;
  reason: string | null;
  publishedAt: Date | null;
  sourceName: string;
  sourceHandle: string;
  badge: string;
  score: number | null;
  tags: string[];
  hasMedia: boolean;
}

function toDisplay(row: HotItem): HotItemDisplay {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tagsJson || '[]');
    if (Array.isArray(parsed)) tags = parsed.map(String).filter(Boolean);
  } catch {}

  return {
    id: row.id,
    sourceId: row.sourceId,
    canonicalUrl: row.canonicalUrl ?? null,
    dayLabel: row.dayLabel,
    timeLabel: row.timeLabel,
    title: row.title,
    summary: row.summary ?? null,
    body: row.body ?? null,
    quoted: row.quoted ?? null,
    reason: row.reason ?? null,
    publishedAt: row.publishedAt ?? null,
    sourceName: row.sourceName,
    sourceHandle: row.sourceHandle,
    badge: row.badge,
    score: row.score ?? null,
    tags,
    hasMedia: row.hasMedia,
  };
}

export async function getHotItemsForDisplay({
  query = '',
  limit = 160,
  sourceId,
}: {
  query?: string;
  limit?: number;
  sourceId?: string;
} = {}): Promise<HotItemDisplay[]> {
  const q = query.trim();

  const conditions = [
    isNull(hotItem.deletedAt),
    eq(hotItem.status, 'published'),
    sourceId ? eq(hotItem.sourceId, sourceId) : undefined,
    q
      ? or(
          like(hotItem.title, `%${q}%`),
          like(hotItem.summary, `%${q}%`),
          like(hotItem.body, `%${q}%`),
          like(hotItem.sourceName, `%${q}%`),
          like(hotItem.sourceHandle, `%${q}%`),
          like(hotItem.tagsJson, `%${q}%`)
        )
      : undefined,
  ].filter(Boolean) as Parameters<typeof and>;

  const rows = await db()
    .select()
    .from(hotItem)
    .where(and(...conditions))
    .orderBy(desc(hotItem.publishedAt), desc(hotItem.score), desc(hotItem.createdAt))
    .limit(limit);

  return rows.map(toDisplay);
}

export async function countHotItems(): Promise<number> {
  const [result] = await db()
    .select({ count: count() })
    .from(hotItem)
    .where(and(isNull(hotItem.deletedAt), eq(hotItem.status, 'published')));

  return Number(result?.count ?? 0);
}

export function groupHotItemsByDay(items: HotItemDisplay[]): [string, HotItemDisplay[]][] {
  const groups = new Map<string, HotItemDisplay[]>();

  for (const item of items) {
    const key = item.dayLabel || '其他';
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  return [...groups.entries()];
}
