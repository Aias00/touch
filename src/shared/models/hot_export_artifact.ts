import { and, eq, isNull, lt } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotExportArtifact } from '@/config/db/schema';

export type HotExportArtifact = typeof hotExportArtifact.$inferSelect;
export type NewHotExportArtifact = typeof hotExportArtifact.$inferInsert;

export async function createHotExportArtifact(artifact: NewHotExportArtifact) {
  const [result] = await db()
    .insert(hotExportArtifact)
    .values(artifact)
    .returning();

  return result;
}

export async function createHotExportArtifacts(artifacts: NewHotExportArtifact[]) {
  if (artifacts.length === 0) return [];
  return db().insert(hotExportArtifact).values(artifacts).returning();
}

export async function findHotExportArtifactById(id: string) {
  const [result] = await db()
    .select()
    .from(hotExportArtifact)
    .where(and(eq(hotExportArtifact.id, id), isNull(hotExportArtifact.deletedAt)));

  return result;
}

export async function getHotExportArtifactsByTaskId(taskId: string) {
  return db()
    .select()
    .from(hotExportArtifact)
    .where(
      and(
        eq(hotExportArtifact.taskId, taskId),
        isNull(hotExportArtifact.deletedAt),
      )
    )
    .orderBy(hotExportArtifact.format);
}

export async function updateHotExportArtifactById(
  id: string,
  update: Partial<Omit<NewHotExportArtifact, 'id' | 'createdAt'>>
) {
  const [result] = await db()
    .update(hotExportArtifact)
    .set(update)
    .where(eq(hotExportArtifact.id, id))
    .returning();

  return result;
}

export async function findExpiredHotArtifacts() {
  const now = new Date();
  return db()
    .select()
    .from(hotExportArtifact)
    .where(
      and(
        lt(hotExportArtifact.expiresAt, now),
        isNull(hotExportArtifact.deletedAt),
      )
    );
}
