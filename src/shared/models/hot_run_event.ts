import { and, asc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotRunEvent } from '@/config/db/schema';

export type HotRunEvent = typeof hotRunEvent.$inferSelect;
export type NewHotRunEvent = typeof hotRunEvent.$inferInsert;

export async function createHotRunEvents(events: NewHotRunEvent[]) {
  if (events.length === 0) {
    return [];
  }

  return db().insert(hotRunEvent).values(events).returning();
}

export async function getHotRunEvents({
  hotRunId,
}: {
  hotRunId: string;
}) {
  return db()
    .select()
    .from(hotRunEvent)
    .where(
      and(eq(hotRunEvent.hotRunId, hotRunId), isNull(hotRunEvent.deletedAt))
    )
    .orderBy(asc(hotRunEvent.occurredAt), asc(hotRunEvent.createdAt));
}

export async function getHotRunEventsBySourceId({
  sourceId,
  limit = 200,
}: {
  sourceId: string;
  limit?: number;
}) {
  return db()
    .select()
    .from(hotRunEvent)
    .where(
      and(eq(hotRunEvent.sourceId, sourceId), isNull(hotRunEvent.deletedAt))
    )
    .orderBy(asc(hotRunEvent.occurredAt), asc(hotRunEvent.createdAt))
    .limit(limit);
}
