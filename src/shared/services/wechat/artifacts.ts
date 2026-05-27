import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { createHash } from 'node:crypto';

import { and, isNull, lt } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatExportArtifact } from '@/config/db/schema';
import { getUuid } from '@/shared/lib/hash';
import {
  createWechatExportArtifact,
  updateWechatExportArtifactById,
} from '@/shared/models/wechat_export_artifact';
import { getStorageService } from '@/shared/services/storage';
import {
  buildWechatArtifactExpiry,
  buildWechatArtifactStorageKey,
  WechatGeneratedArtifact,
} from '@/shared/services/wechat/export-runner';

function getWechatArtifactContentType(format: string) {
  switch (format) {
    case 'html':
      return 'text/html; charset=utf-8';
    case 'txt':
      return 'text/plain; charset=utf-8';
    case 'markdown':
      return 'text/markdown; charset=utf-8';
    case 'json':
      return 'application/json; charset=utf-8';
    case 'excel':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
}

export async function uploadWechatGeneratedArtifacts({
  taskId,
  userId,
  artifacts,
  retentionDays,
  completedAt = new Date(),
}: {
  taskId: string;
  userId: string;
  artifacts: WechatGeneratedArtifact[];
  retentionDays: number;
  completedAt?: Date;
}) {
  const storageService = await getStorageService();
  const expiresAt = buildWechatArtifactExpiry(completedAt, retentionDays);
  const createdArtifacts = [];

  for (const artifact of artifacts) {
    const fileBuffer = await readFile(artifact.filePath);
    const storageKey = buildWechatArtifactStorageKey({
      userId,
      taskId,
      fileName: artifact.fileName,
      now: completedAt,
    });
    const uploadResult = await storageService.uploadFile({
      body: fileBuffer,
      key: storageKey,
      contentType: getWechatArtifactContentType(artifact.format),
      disposition: 'attachment',
    });
    if (!uploadResult.success || !uploadResult.key) {
      throw new Error(
        uploadResult.error || `upload failed for artifact ${artifact.fileName}`
      );
    }

    const checksum = createHash('md5').update(fileBuffer).digest('hex');
    const createdArtifact = await createWechatExportArtifact({
      id: getUuid(),
      taskId,
      userId,
      format: artifact.format,
      storageProvider: uploadResult.provider,
      storageKey: uploadResult.key,
      downloadUrl: uploadResult.url || '',
      fileName: path.basename(artifact.fileName),
      fileSize: fileBuffer.byteLength,
      checksum,
      expiresAt,
      deletedAt: null,
    });

    createdArtifacts.push(createdArtifact);
  }

  return createdArtifacts;
}

export async function cleanupExpiredWechatArtifacts({
  now = new Date(),
  limit = 100,
}: {
  now?: Date;
  limit?: number;
}) {
  const storageService = await getStorageService();
  const expiredArtifacts = await db()
    .select()
    .from(wechatExportArtifact)
    .where(
      and(
        lt(wechatExportArtifact.expiresAt, now),
        isNull(wechatExportArtifact.deletedAt)
      )
    )
    .limit(limit);

  const cleanedArtifactIds: string[] = [];

  for (const artifact of expiredArtifacts) {
    if (artifact.storageKey) {
      await storageService.deleteObject({ key: artifact.storageKey });
    }

    await updateWechatExportArtifactById(artifact.id, {
      deletedAt: now,
    });
    cleanedArtifactIds.push(artifact.id);
  }

  return cleanedArtifactIds;
}

export function buildWechatArtifactDownloadResponse(downloadUrl: string) {
  return Response.redirect(downloadUrl, 302);
}
