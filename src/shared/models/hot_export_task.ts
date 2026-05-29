import { and, count, desc, eq, isNull, lt, or } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotExportTask } from '@/config/db/schema';

export type HotExportTask = typeof hotExportTask.$inferSelect;
export type NewHotExportTask = typeof hotExportTask.$inferInsert;
export type UpdateHotExportTask = Partial<
  Omit<NewHotExportTask, 'id' | 'createdAt'>
>;

export function buildHotTaskLeaseUntil(now: Date, leaseMs: number) {
  return new Date(now.getTime() + leaseMs);
}

export async function createHotExportTask(task: NewHotExportTask) {
  const [result] = await db()
    .insert(hotExportTask)
    .values(task)
    .returning();

  return result;
}

export async function findHotExportTaskById(id: string) {
  const [result] = await db()
    .select()
    .from(hotExportTask)
    .where(eq(hotExportTask.id, id));

  return result;
}

export async function getHotExportTasks({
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
    .from(hotExportTask)
    .where(
      and(
        eq(hotExportTask.userId, userId),
        status ? eq(hotExportTask.status, status) : undefined,
        isNull(hotExportTask.deletedAt)
      )
    )
    .orderBy(desc(hotExportTask.createdAt))
    .limit(limit)
    .offset((page - 1) * limit);
}

export async function getHotExportTasksCount({
  userId,
  status,
}: {
  userId: string;
  status?: string;
}) {
  const [result] = await db()
    .select({ count: count() })
    .from(hotExportTask)
    .where(
      and(
        eq(hotExportTask.userId, userId),
        status ? eq(hotExportTask.status, status) : undefined,
        isNull(hotExportTask.deletedAt)
      )
    );

  return result?.count || 0;
}

export async function updateHotExportTaskById(
  id: string,
  update: UpdateHotExportTask
) {
  const [result] = await db()
    .update(hotExportTask)
    .set(update)
    .where(eq(hotExportTask.id, id))
    .returning();

  return result;
}

export async function claimNextHotExportTask({
  leaseMs = 5 * 60 * 1000,
}: {
  leaseMs?: number;
} = {}) {
  const now = new Date();
  const candidates = await db()
    .select()
    .from(hotExportTask)
    .where(
      and(
        isNull(hotExportTask.deletedAt),
        or(
          eq(hotExportTask.status, 'queued'),
          and(
            eq(hotExportTask.status, 'processing'),
            lt(hotExportTask.workerLeaseUntil, now),
          ),
        ),
      ),
    )
    .orderBy(hotExportTask.createdAt)
    .limit(10);

  for (const candidate of candidates) {
    const [claimed] = await db()
      .update(hotExportTask)
      .set({
        status: 'processing',
        workerLeaseUntil: buildHotTaskLeaseUntil(now, leaseMs),
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(hotExportTask.id, candidate.id),
          eq(hotExportTask.updatedAt, candidate.updatedAt),
        )
      )
      .returning();

    if (claimed) return claimed;
  }

  return null;
}
