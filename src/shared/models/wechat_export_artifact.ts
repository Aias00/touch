import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatExportArtifact } from '@/config/db/schema';

export type WechatExportArtifact = typeof wechatExportArtifact.$inferSelect;
export type NewWechatExportArtifact = typeof wechatExportArtifact.$inferInsert;
export type UpdateWechatExportArtifact = Partial<
  Omit<NewWechatExportArtifact, 'id' | 'createdAt'>
>;

export async function createWechatExportArtifact(
  newWechatExportArtifact: NewWechatExportArtifact
) {
  const [result] = await db()
    .insert(wechatExportArtifact)
    .values(newWechatExportArtifact)
    .returning();

  return result;
}

export async function findWechatExportArtifactById(id: string) {
  const [result] = await db()
    .select()
    .from(wechatExportArtifact)
    .where(eq(wechatExportArtifact.id, id));

  return result;
}

export async function getWechatExportArtifactsByTaskId(taskId: string) {
  return db()
    .select()
    .from(wechatExportArtifact)
    .where(
      and(
        eq(wechatExportArtifact.taskId, taskId),
        isNull(wechatExportArtifact.deletedAt)
      )
    );
}

export async function updateWechatExportArtifactById(
  id: string,
  updateWechatExportArtifact: UpdateWechatExportArtifact
) {
  const [result] = await db()
    .update(wechatExportArtifact)
    .set(updateWechatExportArtifact)
    .where(eq(wechatExportArtifact.id, id))
    .returning();

  return result;
}
