import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';

import {
  extractWechatCommentId,
} from '@/extensions/wechat-exporter-core/comment';
import {
  downloadWechatArticleHtml,
  fetchWechatCommentReplies,
  fetchWechatComments,
  WechatCredentialPayload,
} from '@/extensions/wechat-exporter-core/downloader';
import { extractWechatMetadataFromHtml } from '@/extensions/wechat-exporter-core/html';
import { db } from '@/core/db';
import { credit, wechatArticle, wechatExportTask } from '@/config/db/schema';
import { uploadWechatGeneratedArtifacts } from '@/shared/services/wechat/artifacts';
import {
  buildWechatTaskCompletionStatus,
  buildWechatTaskLeaseUntil,
  runWechatExportFormats,
  WechatExportRunnerArticle,
} from '@/shared/services/wechat/export-runner';
import { getWechatCredentialsPayloadForUser } from '@/shared/services/wechat/credentials';
import { findWechatExportTaskById, updateWechatExportTaskById } from '@/shared/models/wechat_export_task';
import { CreditStatus } from '@/shared/models/credit';

export interface ClaimedWechatExportTask {
  id: string;
  userId: string;
  status: string;
  payloadJson: string;
  retentionDays: number;
  costCredits: number;
  creditId: string;
}

interface ParsedWechatExportTaskPayload {
  articleIds: string[];
  formats: Array<'txt' | 'json' | 'markdown' | 'excel' | 'html' | 'docx'>;
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays: number;
}

function parseWechatExportTaskPayload(payloadJson: string) {
  return JSON.parse(payloadJson) as ParsedWechatExportTaskPayload;
}

async function rollbackWechatExportTaskCredit(tx: any, creditId: string) {
  const [consumedCredit] = await tx
    .select()
    .from(credit)
    .where(eq(credit.id, creditId));
  if (!consumedCredit || consumedCredit.status !== CreditStatus.ACTIVE) {
    return;
  }

  const consumedItems = JSON.parse(consumedCredit.consumedDetail || '[]');
  await Promise.all(
    consumedItems.map((item: any) => {
      if (item && item.creditId && item.creditsConsumed > 0) {
        return tx
          .update(credit)
          .set({
            remainingCredits: sql`${credit.remainingCredits} + ${item.creditsConsumed}`,
          })
          .where(eq(credit.id, item.creditId));
      }
    })
  );

  await tx
    .update(credit)
    .set({
      status: CreditStatus.DELETED,
    })
    .where(eq(credit.id, creditId));
}

async function getTaskSourceArticles(userId: string, articleIds: string[]) {
  return db()
    .select()
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        isNull(wechatArticle.deletedAt),
        articleIds.length ? sql`${wechatArticle.id} in ${articleIds}` : undefined
      )
    );
}

async function loadWechatExportRunnerArticles({
  userId,
  articleIds,
  includeComments,
  includeMetadata,
}: {
  userId: string;
  articleIds: string[];
  includeComments: boolean;
  includeMetadata: boolean;
}): Promise<{
  articles: WechatExportRunnerArticle[];
  warnings: string[];
}> {
  const selectedArticles = (await db()
    .select()
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        isNull(wechatArticle.deletedAt),
        articleIds.length ? or(...articleIds.map((id) => eq(wechatArticle.id, id))) : undefined
      )
    )) as Array<{
    id: string;
    userId: string;
    fakeid: string;
    title: string;
    author: string;
    link: string;
    cover: string | null;
    digest: string | null;
    publishAt: Date | null;
    isPaySubscribe: boolean;
    metadataJson: string | null;
  }>;

  const warnings: string[] = [];

  const articles: WechatExportRunnerArticle[] = await Promise.all(
    selectedArticles.map(async (article) => {
      const metadataBlob = article.metadataJson ? JSON.parse(article.metadataJson) : {};
      const credentialPayload =
        includeComments || includeMetadata || article.isPaySubscribe
          ? await getWechatCredentialsPayloadForUser<WechatCredentialPayload>(
              userId,
              String(article.fakeid)
            )
          : null;
      const html = await downloadWechatArticleHtml({
        url: String(article.link),
        credentialPayload,
      });

      const metadata = includeMetadata
        ? extractWechatMetadataFromHtml(html)
        : undefined;

      let comments: any[] = [];
      if (
        includeComments &&
        credentialPayload &&
        metadataBlob?.appmsgid &&
        metadataBlob?.itemidx
      ) {
        const commentId = extractWechatCommentId(html);
        if (commentId) {
          try {
            const commentResponses = await fetchWechatComments({
              credentialPayload,
              commentId,
              appmsgid: Number(metadataBlob.appmsgid),
              itemidx: Number(metadataBlob.itemidx),
            });
            comments = commentResponses.flatMap((response) => response.elected_comment || []);

            for (const comment of comments) {
              const inlineReplies = comment.reply_new?.reply_list || [];
              if (
                comment.reply_new?.reply_total_cnt &&
                comment.reply_new.reply_total_cnt > inlineReplies.length
              ) {
                const replyResponse = await fetchWechatCommentReplies({
                  credentialPayload,
                  commentId,
                  contentId: comment.content_id,
                  maxReplyId: comment.reply_new.max_reply_id,
                  appmsgid: Number(metadataBlob.appmsgid),
                  itemidx: Number(metadataBlob.itemidx),
                });
                comment.$reply_list = replyResponse.reply_list?.reply_list || [];
              } else {
                comment.$reply_list = inlineReplies;
              }
            }
          } catch (error: any) {
            warnings.push(
              `comments unavailable for article "${article.title}": ${error?.message || 'unknown error'}`
            );
          }
        }
      }

      return {
        accountName: String(article.fakeid),
        aid: String(metadataBlob?.aid || article.id),
        link: String(article.link),
        title: String(article.title),
        html,
        metadata,
        comments,
        author: String(article.author || ''),
        digest: String(article.digest || ''),
        cover: article.cover || undefined,
        publishTime: article.publishAt || null,
        createTime: article.publishAt || null,
      };
    })
  );

  return {
    articles,
    warnings,
  };
}

export async function claimNextWechatExportTask({
  leaseMs = 5 * 60 * 1000,
}: {
  leaseMs?: number;
} = {}) {
  const now = new Date();
  const candidateTasks = await db()
    .select()
    .from(wechatExportTask)
    .where(
      or(
        eq(wechatExportTask.status, 'queued'),
        and(
          or(
            eq(wechatExportTask.status, 'running'),
            eq(wechatExportTask.status, 'uploading')
          ),
          lt(wechatExportTask.workerLeaseUntil, now)
        )
      )
    )
    .limit(10);

  for (const candidateTask of candidateTasks) {
    const [updatedTask] = await db()
      .update(wechatExportTask)
      .set({
        status: 'running',
        workerLeaseUntil: buildWechatTaskLeaseUntil(now, leaseMs),
        errorMessage: null,
      })
      .where(
        and(
          eq(wechatExportTask.id, candidateTask.id),
          eq(wechatExportTask.updatedAt, candidateTask.updatedAt)
        )
      )
      .returning();

    if (updatedTask) {
      return updatedTask as ClaimedWechatExportTask;
    }
  }

  return null;
}

export async function renewWechatExportTaskLease(
  taskId: string,
  leaseMs = 5 * 60 * 1000
) {
  const [task] = await db()
    .update(wechatExportTask)
    .set({
      workerLeaseUntil: buildWechatTaskLeaseUntil(new Date(), leaseMs),
    })
    .where(eq(wechatExportTask.id, taskId))
    .returning();

  return task;
}

export async function finalizeWechatExportTaskSuccess({
  taskId,
  successfulArticleCount,
  failedArticleCount,
  resultManifest,
  expiresAt,
  errorMessage,
  statusOverride,
}: {
  taskId: string;
  successfulArticleCount: number;
  failedArticleCount: number;
  resultManifest: any;
  expiresAt: Date | null;
  errorMessage?: string | null;
  statusOverride?: 'completed' | 'completed_with_errors' | 'failed';
}) {
  return updateWechatExportTaskById(taskId, {
    status:
      statusOverride ||
      buildWechatTaskCompletionStatus({
        successfulCount: successfulArticleCount,
        failedCount: failedArticleCount,
      }),
    successfulArticleCount,
    failedArticleCount,
    resultManifestJson: JSON.stringify(resultManifest),
    expiresAt,
    workerLeaseUntil: null,
    errorMessage: errorMessage || null,
  });
}

export async function finalizeWechatExportTaskFailure({
  taskId,
  errorMessage,
}: {
  taskId: string;
  errorMessage: string;
}) {
  return db().transaction(async (tx: any) => {
    const [task] = await tx
      .select()
      .from(wechatExportTask)
      .where(eq(wechatExportTask.id, taskId));

    if (!task) {
      return null;
    }

    if (task.creditId) {
      await rollbackWechatExportTaskCredit(tx, task.creditId);
    }

    const [updatedTask] = await tx
      .update(wechatExportTask)
      .set({
        status: 'failed',
        failedArticleCount: task.selectedArticleCount || 0,
        workerLeaseUntil: null,
        errorMessage,
      })
      .where(eq(wechatExportTask.id, taskId))
      .returning();

    return updatedTask;
  });
}

export async function runClaimedWechatExportTask(
  task: ClaimedWechatExportTask
) {
  const payload = parseWechatExportTaskPayload(task.payloadJson);
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'wechat-export-task-'));

  try {
    const { articles: runnerArticles, warnings } =
      await loadWechatExportRunnerArticles({
      userId: task.userId,
      articleIds: payload.articleIds,
      includeComments: payload.includeComments,
      includeMetadata: payload.includeMetadata,
      });

    const generatedArtifacts = await runWechatExportFormats({
      outputDir: tempDir,
      taskId: task.id,
      formats: payload.formats,
      articles: runnerArticles,
    });

    await updateWechatExportTaskById(task.id, {
      status: 'uploading',
      workerLeaseUntil: buildWechatTaskLeaseUntil(new Date(), 5 * 60 * 1000),
    });

    const uploadedArtifacts = await uploadWechatGeneratedArtifacts({
      taskId: task.id,
      userId: task.userId,
      artifacts: generatedArtifacts,
      retentionDays: payload.retentionDays,
    });
    const expiresAt = uploadedArtifacts[0]?.expiresAt || null;

    await finalizeWechatExportTaskSuccess({
      taskId: task.id,
      successfulArticleCount: runnerArticles.length,
      failedArticleCount: 0,
      resultManifest: uploadedArtifacts.map((artifact) => ({
        id: artifact.id,
        format: artifact.format,
        fileName: artifact.fileName,
        fileSize: artifact.fileSize,
        downloadUrl: artifact.downloadUrl,
      })),
      expiresAt,
      errorMessage: warnings.length > 0 ? warnings.join('\n') : null,
      statusOverride: warnings.length > 0 ? 'completed_with_errors' : 'completed',
    });

    return uploadedArtifacts;
  } catch (error: any) {
    await finalizeWechatExportTaskFailure({
      taskId: task.id,
      errorMessage: error?.message || 'wechat export task failed',
    });
    throw error;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function runNextWechatExportTask() {
  const task = await claimNextWechatExportTask();
  if (!task) {
    return null;
  }

  await runClaimedWechatExportTask(task);
  return task.id;
}
