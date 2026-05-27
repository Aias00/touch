import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotRun } from '@/config/db/schema';

export type HotRun = typeof hotRun.$inferSelect;
export type NewHotRun = typeof hotRun.$inferInsert;
export type UpdateHotRun = Partial<Omit<NewHotRun, 'id' | 'createdAt'>>;

export async function createHotRun(newHotRun: NewHotRun) {
  const [result] = await db().insert(hotRun).values(newHotRun).returning();
  return result;
}

export async function updateHotRunById(id: string, updates: UpdateHotRun) {
  const [result] = await db()
    .update(hotRun)
    .set(updates)
    .where(eq(hotRun.id, id))
    .returning();

  return result;
}

export async function getHotRuns({
  sourceId,
  limit = 30,
}: {
  sourceId?: string;
  limit?: number;
}) {
  return db()
    .select()
    .from(hotRun)
    .where(
      and(
        isNull(hotRun.deletedAt),
        sourceId ? eq(hotRun.sourceId, sourceId) : undefined
      )
    )
    .orderBy(desc(hotRun.startedAt), desc(hotRun.createdAt))
    .limit(limit);
}

export async function findHotRunById(id: string) {
  const [result] = await db()
    .select()
    .from(hotRun)
    .where(and(eq(hotRun.id, id), isNull(hotRun.deletedAt)));

  return result;
}
