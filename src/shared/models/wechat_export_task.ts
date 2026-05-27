import { and, count, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatExportTask } from '@/config/db/schema';

export type WechatExportTask = typeof wechatExportTask.$inferSelect;
export type NewWechatExportTask = typeof wechatExportTask.$inferInsert;
export type UpdateWechatExportTask = Partial<
  Omit<NewWechatExportTask, 'id' | 'createdAt'>
>;

export async function createWechatExportTask(
  newWechatExportTask: NewWechatExportTask
) {
  const [result] = await db()
    .insert(wechatExportTask)
    .values(newWechatExportTask)
    .returning();

  return result;
}

export async function findWechatExportTaskById(id: string) {
  const [result] = await db()
    .select()
    .from(wechatExportTask)
    .where(eq(wechatExportTask.id, id));

  return result;
}

export async function getWechatExportTasks({
  userId,
  status,
  page = 1,
  limit = 30,
}: {
  userId: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  return db()
    .select()
    .from(wechatExportTask)
    .where(
      and(
        eq(wechatExportTask.userId, userId),
        status ? eq(wechatExportTask.status, status) : undefined,
        isNull(wechatExportTask.deletedAt)
      )
    )
    .orderBy(desc(wechatExportTask.createdAt))
    .limit(limit)
    .offset((page - 1) * limit);
}

export async function getWechatExportTasksCount({
  userId,
  status,
}: {
  userId: string;
  status?: string;
}) {
  const [result] = await db()
    .select({ count: count() })
    .from(wechatExportTask)
    .where(
      and(
        eq(wechatExportTask.userId, userId),
        status ? eq(wechatExportTask.status, status) : undefined,
        isNull(wechatExportTask.deletedAt)
      )
    );

  return result?.count || 0;
}

export async function updateWechatExportTaskById(
  id: string,
  updateWechatExportTask: UpdateWechatExportTask
) {
  const [result] = await db()
    .update(wechatExportTask)
    .set(updateWechatExportTask)
    .where(eq(wechatExportTask.id, id))
    .returning();

  return result;
}
