import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';
import { getUuid } from '@/shared/lib/hash';
import { ClientError } from '@/shared/lib/errors';
import {
  createHotExportTask,
  findHotExportTaskById,
  getHotExportTasks,
  getHotExportTasksCount,
  HotExportTask,
} from '@/shared/models/hot_export_task';
import { getHotExportArtifactsByTaskId } from '@/shared/models/hot_export_artifact';

interface HotExportPayload {
  itemIds: string[];
  retentionDays: number;
}

interface HotExportQuote {
  itemCount: number;
  format: string;
}

export async function quoteHotExport({
  itemIds,
}: {
  itemIds: string[];
}): Promise<HotExportQuote> {
  if (!itemIds || itemIds.length === 0) {
    throw new ClientError('no item ids provided');
  }

  const items = await db()
    .select({ id: hotItem.id })
    .from(hotItem)
    .where(
      and(
        inArray(hotItem.id, itemIds),
        eq(hotItem.status, 'published'),
        isNull(hotItem.deletedAt),
      )
    );

  if (items.length !== itemIds.length) {
    throw new ClientError('some item ids are invalid or not published');
  }

  return {
    itemCount: items.length,
    format: 'html',
  };
}

export async function createHotExportTaskForUser({
  userId,
  itemIds,
  retentionDays = 7,
}: {
  userId: string;
  itemIds: string[];
  retentionDays?: number;
}) {
  const quote = await quoteHotExport({ itemIds });

  const taskId = getUuid();
  const payload: HotExportPayload = { itemIds, retentionDays };

  const task = await createHotExportTask({
    id: taskId,
    userId,
    status: 'queued',
    taskType: 'export',
    selectedItemCount: quote.itemCount,
    formatsJson: JSON.stringify(['html']),
    payloadJson: JSON.stringify(payload),
    resultManifestJson: null,
    errorMessage: null,
    workerLeaseUntil: null,
    expiresAt: null,
    updatedAt: new Date(),
    deletedAt: null,
  });

  return { task, quote };
}

export async function listHotExportTasksForUser({
  userId,
  status,
  page = 1,
  limit = 20,
}: {
  userId: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const [tasks, total] = await Promise.all([
    getHotExportTasks({ userId, status, page, limit }),
    getHotExportTasksCount({ userId, status }),
  ]);

  const enriched = await Promise.all(
    tasks.map(async (task: HotExportTask) => {
      const artifacts = await getHotExportArtifactsByTaskId(task.id);

      let itemTitles: string[] = [];
      try {
        const payload = JSON.parse(task.payloadJson || '{}') as HotExportPayload;
        if (payload.itemIds?.length) {
          const items = await db()
            .select({ title: hotItem.title })
            .from(hotItem)
            .where(inArray(hotItem.id, payload.itemIds))
            .limit(5);
          itemTitles = items.map((i: { title: string }) => i.title);
        }
      } catch {}

      return { ...task, artifacts, itemTitles };
    })
  );

  return { tasks: enriched, total, page, limit };
}

export async function getHotExportTaskDetail({
  taskId,
  userId,
}: {
  taskId: string;
  userId: string;
}) {
  const task = await findHotExportTaskById(taskId);
  if (!task || task.userId !== userId) {
    throw new ClientError('task not found');
  }

  const artifacts = await getHotExportArtifactsByTaskId(taskId);
  return { task, artifacts };
}
