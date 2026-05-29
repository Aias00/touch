import { and, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { ClientError } from '@/shared/lib/errors';
import { wechatArticle, wechatExportTask } from '@/config/db/schema';
import { getUuid } from '@/shared/lib/hash';
import {
  findWechatExportTaskById,
  getWechatExportTasks,
  getWechatExportTasksCount,
} from '@/shared/models/wechat_export_task';
import { getWechatExportArtifactsByTaskId } from '@/shared/models/wechat_export_artifact';
import { consumeCredits } from '@/shared/models/credit';
import {
  calculateWechatExportQuote,
  getWechatExportPricingConfig,
  WechatExportFormat,
  WechatExportQuote,
} from '@/shared/services/wechat/pricing';
import { getWechatCredentialsSummary } from '@/shared/services/wechat/credentials';

interface ParsedWechatExportTaskPayload {
  articleIds: string[];
}

export function normalizeWechatExportTaskFormats(formats: string[]) {
  const supportedFormats = new Set<WechatExportFormat>([
    'txt',
    'json',
    'markdown',
    'excel',
    'html',
    'docx',
  ]);

  return [...new Set(formats)].filter((format): format is WechatExportFormat =>
    supportedFormats.has(format as WechatExportFormat)
  );
}

export function assertWechatArticleOwnership<
  T extends { id: string; userId: string }
>(selectedArticles: T[], userId: string) {
  if (selectedArticles.some((article) => article.userId !== userId)) {
    throw new ClientError('selected article ids do not belong to the current user');
  }
}

export function assertWechatEnhancedDataCoverage({
  includeComments,
  includeMetadata,
  selectedArticles,
  credentialSummaries,
}: {
  includeComments: boolean;
  includeMetadata: boolean;
  selectedArticles: Array<{ id: string; fakeid: string }>;
  credentialSummaries: Array<{ fakeid: string; ready: boolean }>;
}) {
  if (!includeComments && !includeMetadata) {
    return;
  }

  const missingFakeids = [...new Set(selectedArticles.map((article) => article.fakeid))]
    .filter((fakeid) => {
      const summary = credentialSummaries.find((item) => item.fakeid === fakeid);
      return !summary?.ready;
    });

  if (missingFakeids.length > 0) {
    throw new ClientError(
      `missing active wechat credentials for fakeids: ${missingFakeids.join(', ')}`
    );
  }
}

export function buildWechatExportTaskDraft({
  id,
  userId,
  articleIds,
  formats,
  includeComments,
  includeMetadata,
  retentionDays,
  quote,
}: {
  id: string;
  userId: string;
  articleIds: string[];
  formats: WechatExportFormat[];
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays: number;
  quote: WechatExportQuote;
}) {
  const normalizedFormats = normalizeWechatExportTaskFormats(formats);

  return {
    id,
    userId,
    status: 'queued',
    taskType: 'export',
    selectedArticleCount: articleIds.length,
    successfulArticleCount: 0,
    failedArticleCount: 0,
    formatsJson: JSON.stringify(normalizedFormats),
    includeComments,
    includeMetadata,
    payloadJson: JSON.stringify({
      articleIds,
      formats: normalizedFormats,
      includeComments,
      includeMetadata,
      retentionDays,
      quote,
    }),
    resultManifestJson: null,
    errorMessage: null,
    workerLeaseUntil: null,
    costCredits: quote.costCredits,
    creditId: '',
    retentionDays,
    expiresAt: null,
    deletedAt: null,
  } as const;
}

async function getOwnedWechatArticles(userId: string, articleIds: string[]) {
  if (articleIds.length === 0) {
    return [];
  }

  return db()
    .select()
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        inArray(wechatArticle.id, articleIds),
        isNull(wechatArticle.deletedAt)
      )
    );
}

export async function quoteWechatExportTask({
  userId,
  articleIds,
  formats,
  includeComments,
  includeMetadata,
  retentionDays,
}: {
  userId: string;
  articleIds: string[];
  formats: string[];
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays?: number;
}) {
  const selectedArticles = (await getOwnedWechatArticles(
    userId,
    articleIds
  )) as Array<{
    id: string;
    userId: string;
    fakeid: string;
  }>;
  if (selectedArticles.length !== articleIds.length) {
    throw new ClientError('some selected article ids were not found');
  }
  assertWechatArticleOwnership(selectedArticles, userId);

  const fakeids = [
    ...new Set(selectedArticles.map((article) => String(article.fakeid))),
  ];
  const credentialSummaries: Array<{ fakeid: string; ready: boolean }> =
    includeComments || includeMetadata
      ? await Promise.all(
          fakeids.map(async (fakeid) => {
            const summary = await getWechatCredentialsSummary(userId, fakeid);
            return { fakeid, ready: !!summary?.ready };
          })
        )
      : [];
  assertWechatEnhancedDataCoverage({
    includeComments,
    includeMetadata,
    selectedArticles,
    credentialSummaries,
  });

  const pricingConfig = await getWechatExportPricingConfig();
  const quote = calculateWechatExportQuote(
    {
      articleCount: selectedArticles.length,
      formats: normalizeWechatExportTaskFormats(formats),
      includeComments,
      includeMetadata,
      retentionDays,
    },
    pricingConfig
  );

  return {
    quote,
    selectedArticles,
  };
}

export async function createWechatExportTaskForUser({
  userId,
  articleIds,
  formats,
  includeComments,
  includeMetadata,
  retentionDays,
}: {
  userId: string;
  articleIds: string[];
  formats: string[];
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays?: number;
}) {
  const { quote, selectedArticles } = await quoteWechatExportTask({
    userId,
    articleIds,
    formats,
    includeComments,
    includeMetadata,
    retentionDays,
  });

  const normalizedFormats = normalizeWechatExportTaskFormats(formats);
  if (normalizedFormats.length === 0) {
    throw new ClientError('at least one supported export format is required');
  }

  const taskId = getUuid();
  const newTask = buildWechatExportTaskDraft({
    id: taskId,
    userId,
    articleIds,
    formats: normalizedFormats,
    includeComments,
    includeMetadata,
    retentionDays: quote.retentionDays,
    quote,
  });

  const createdTask = await db().transaction(async (tx: any) => {
    const [task] = await tx.insert(wechatExportTask).values(newTask).returning();
    const consumedCredit = await consumeCredits({
      userId,
      credits: quote.costCredits,
      scene: 'wechat-export',
      description: `wechat export ${normalizedFormats.join(',')}`,
      metadata: JSON.stringify({
        type: 'wechat-export-task',
        taskId,
        articleIds,
        formats: normalizedFormats,
        includeComments,
        includeMetadata,
      }),
      tx,
    });

    if (consumedCredit?.id) {
      const [updatedTask] = await tx
        .update(wechatExportTask)
        .set({ creditId: consumedCredit.id })
        .where(eq(wechatExportTask.id, task.id))
        .returning();

      return updatedTask;
    }

    return task;
  });

  return {
    task: createdTask,
    quote,
    selectedArticles,
  };
}

export async function getWechatExportTaskDetail(userId: string, taskId: string) {
  const task = await findWechatExportTaskById(taskId);
  if (!task || task.userId !== userId) {
    throw new ClientError('wechat export task not found');
  }

  const artifacts = await getWechatExportArtifactsByTaskId(taskId);
  return { task, artifacts };
}

async function getWechatExportTaskArticleTitles(
  userId: string,
  taskPayloadJson: string
) {
  const payload = JSON.parse(taskPayloadJson) as ParsedWechatExportTaskPayload;
  const articleIds = payload.articleIds || [];
  if (articleIds.length === 0) {
    return [];
  }

  const rows = await db()
    .select({
      id: wechatArticle.id,
      title: wechatArticle.title,
    })
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        inArray(wechatArticle.id, articleIds),
        isNull(wechatArticle.deletedAt)
      )
    );

  const titleById = new Map(
    rows.map((row: (typeof rows)[number]) => [row.id, row.title])
  );
  const orderedTitles = articleIds.map((articleId: string) =>
    titleById.get(articleId)
  ) as Array<string | undefined>;

  return orderedTitles.filter((title): title is string => typeof title === 'string');
}

export async function listWechatExportTasksForUser({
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
    getWechatExportTasks({ userId, status, page, limit }),
    getWechatExportTasksCount({ userId, status }),
  ]);

  const enrichedTasks = await Promise.all(
    tasks.map(async (task: (typeof tasks)[number]) => {
      const articleTitles = await getWechatExportTaskArticleTitles(
        userId,
        task.payloadJson
      );
      const artifacts = await getWechatExportArtifactsByTaskId(task.id);

      return {
        ...task,
        articleTitles,
        artifacts,
      };
    })
  );

  return { tasks: enrichedTasks, total, page, limit };
}
