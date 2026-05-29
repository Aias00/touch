import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { getUuid } from '@/shared/lib/hash';
import {
  createHotExportArtifact,
  findExpiredHotArtifacts,
  updateHotExportArtifactById,
} from '@/shared/models/hot_export_artifact';
import { getStorageService } from '@/shared/services/storage';
import {
  buildHotArtifactExpiry,
  buildHotArtifactStorageKey,
  HotGeneratedArtifact,
} from '@/shared/services/hot/export-runner';

function getHotArtifactContentType(format: string) {
  switch (format) {
    case 'html':
      return 'text/html; charset=utf-8';
    case 'txt':
      return 'text/plain; charset=utf-8';
    case 'markdown':
      return 'text/markdown; charset=utf-8';
    case 'json':
      return 'application/json; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

export async function uploadHotGeneratedArtifacts({
  taskId,
  userId,
  artifacts,
  retentionDays,
  completedAt = new Date(),
}: {
  taskId: string;
  userId: string;
  artifacts: HotGeneratedArtifact[];
  retentionDays: number;
  completedAt?: Date;
}) {
  const storageService = await getStorageService();
  const expiresAt = buildHotArtifactExpiry(completedAt, retentionDays);
  const createdArtifacts = [];

  for (const artifact of artifacts) {
    const fileBuffer = await readFile(artifact.filePath);
    const storageKey = buildHotArtifactStorageKey({
      userId,
      taskId,
      fileName: artifact.fileName,
      now: completedAt,
    });
    const uploadResult = await storageService.uploadFile({
      body: fileBuffer,
      key: storageKey,
      contentType: getHotArtifactContentType(artifact.format),
      disposition: 'attachment',
    });
    if (!uploadResult.success || !uploadResult.key) {
      throw new Error(
        uploadResult.error || `upload failed for artifact ${artifact.fileName}`
      );
    }

    const checksum = createHash('md5').update(fileBuffer).digest('hex');
    const createdArtifact = await createHotExportArtifact({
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

export async function cleanupExpiredHotArtifacts({
  now = new Date(),
  limit = 100,
}: {
  now?: Date;
  limit?: number;
}) {
  const storageService = await getStorageService();
  const expiredArtifacts = await findExpiredHotArtifacts().then((rows) =>
    rows.slice(0, limit)
  );

  const cleanedIds: string[] = [];
  for (const artifact of expiredArtifacts) {
    if (artifact.storageKey) {
      await storageService.deleteObject({ key: artifact.storageKey });
    }
    await updateHotExportArtifactById(artifact.id, {
      deletedAt: now,
    });
    cleanedIds.push(artifact.id);
  }

  return cleanedIds;
}
