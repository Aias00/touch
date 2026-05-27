import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  exportWechatArticleAsDocx,
  exportWechatArticleAsExcel,
  exportWechatArticleAsHtml,
  exportWechatArticleAsJson,
  exportWechatArticleAsMarkdown,
  exportWechatArticleAsText,
  WechatExcelExportRecord,
  WechatExportMetadata,
} from '@/extensions/wechat-exporter-core/exporter';
import { WechatExportFormat } from '@/shared/services/wechat/pricing';

export interface WechatExportRunnerArticle {
  accountName: string;
  aid: string;
  link: string;
  title: string;
  html: string;
  metadata?: WechatExportMetadata;
  comments?: any[];
  author?: string;
  digest?: string;
  cover?: string;
  publishTime?: Date | null;
  createTime?: Date | null;
}

export interface WechatGeneratedArtifact {
  format: WechatExportFormat;
  fileName: string;
  filePath: string;
}

function sanitizeWechatExportFileName(fileName: string) {
  return fileName
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

function getWechatTaskArchiveBaseName(taskId: string) {
  return sanitizeWechatExportFileName(`wechat-export-${taskId}`);
}

export function buildWechatTaskLeaseUntil(now: Date, leaseMs: number) {
  return new Date(now.getTime() + leaseMs);
}

export function buildWechatTaskCompletionStatus({
  successfulCount,
  failedCount,
}: {
  successfulCount: number;
  failedCount: number;
}) {
  if (successfulCount > 0 && failedCount === 0) {
    return 'completed' as const;
  }
  if (successfulCount > 0 && failedCount > 0) {
    return 'completed_with_errors' as const;
  }
  return 'failed' as const;
}

export function buildWechatArtifactStorageKey({
  userId,
  taskId,
  fileName,
  now = new Date(),
}: {
  userId: string;
  taskId: string;
  fileName: string;
  now?: Date;
}) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');

  return `users/${userId}/wechat-export/${year}/${month}/${taskId}/${sanitizeWechatExportFileName(fileName)}`;
}

function buildExcelRow(
  article: WechatExportRunnerArticle
): WechatExcelExportRecord {
  return {
    accountName: article.accountName,
    aid: article.aid,
    link: article.link,
    title: article.title,
    cover: article.cover,
    digest: article.digest,
    createTime: article.createTime,
    publishTime: article.publishTime,
    author: article.author,
    content: exportWechatArticleAsText(article.html),
    metadata: article.metadata,
  };
}

export function buildWechatArtifactExpiry(
  completedAt: Date,
  retentionDays: number
) {
  return new Date(completedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000);
}

export async function runWechatExportFormats({
  outputDir,
  taskId,
  formats,
  articles,
}: {
  outputDir: string;
  taskId: string;
  formats: WechatExportFormat[];
  articles: WechatExportRunnerArticle[];
}) {
  await mkdir(outputDir, { recursive: true });

  const artifacts: WechatGeneratedArtifact[] = [];
  const archiveBaseName = getWechatTaskArchiveBaseName(taskId);

  for (const article of articles) {
    const articleBaseName = sanitizeWechatExportFileName(article.title);

    if (formats.includes('html')) {
      const fileName = `${articleBaseName}.html`;
      const filePath = path.join(outputDir, fileName);
      await writeFile(
        filePath,
        exportWechatArticleAsHtml(article.html, {
          metadata: article.metadata,
          comments: article.comments,
        }),
        'utf8'
      );
      artifacts.push({ format: 'html', fileName, filePath });
    }

    if (formats.includes('txt')) {
      const fileName = `${articleBaseName}.txt`;
      const filePath = path.join(outputDir, fileName);
      await writeFile(
        filePath,
        exportWechatArticleAsText(article.html, {
          metadata: article.metadata,
          comments: article.comments,
        }),
        'utf8'
      );
      artifacts.push({ format: 'txt', fileName, filePath });
    }

    if (formats.includes('markdown')) {
      const fileName = `${articleBaseName}.md`;
      const filePath = path.join(outputDir, fileName);
      await writeFile(
        filePath,
        exportWechatArticleAsMarkdown(article.html, {
          metadata: article.metadata,
          comments: article.comments,
        }),
        'utf8'
      );
      artifacts.push({ format: 'markdown', fileName, filePath });
    }

    if (formats.includes('docx')) {
      const fileName = `${articleBaseName}.docx`;
      const filePath = path.join(outputDir, fileName);
      const buffer = await exportWechatArticleAsDocx(article.html, {
        metadata: article.metadata,
        comments: article.comments,
      });
      await writeFile(filePath, buffer);
      artifacts.push({ format: 'docx', fileName, filePath });
    }
  }

  if (formats.includes('json')) {
    const fileName = `${archiveBaseName}.json`;
    const filePath = path.join(outputDir, fileName);
    const jsonPayload = articles.map((article) =>
      exportWechatArticleAsJson({
        accountName: article.accountName,
        title: article.title,
        link: article.link,
        html: article.html,
        text: exportWechatArticleAsText(article.html),
        metadata: article.metadata,
        comments: article.comments,
      })
    );
    await writeFile(filePath, JSON.stringify(jsonPayload, null, 2), 'utf8');
    artifacts.push({ format: 'json', fileName, filePath });
  }

  if (formats.includes('excel')) {
    const fileName = `${archiveBaseName}.xlsx`;
    const filePath = path.join(outputDir, fileName);
    const buffer = await exportWechatArticleAsExcel(articles.map(buildExcelRow));
    await writeFile(filePath, buffer);
    artifacts.push({ format: 'excel', fileName, filePath });
  }

  return artifacts;
}
