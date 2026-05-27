import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotCheckpoint } from '@/config/db/schema';

export type HotCheckpoint = typeof hotCheckpoint.$inferSelect;
export type NewHotCheckpoint = typeof hotCheckpoint.$inferInsert;

export async function findHotCheckpointBySourceId(sourceId: string) {
  const [result] = await db()
    .select()
    .from(hotCheckpoint)
    .where(
      and(
        eq(hotCheckpoint.sourceId, sourceId),
        isNull(hotCheckpoint.deletedAt)
      )
    );

  return result;
}

export async function upsertHotCheckpoint(values: NewHotCheckpoint) {
  const [result] = await db()
    .insert(hotCheckpoint)
    .values(values)
    .onConflictDoUpdate({
      target: hotCheckpoint.id,
      set: {
        sourceId: values.sourceId,
        checkpointJson: values.checkpointJson,
        updatedAt: new Date(),
        deletedAt: null,
      },
    })
    .returning();

  return result;
}
