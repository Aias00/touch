import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { buildHotItemHtmlDocument, HotItemHtmlInput } from '@/extensions/hot-exporter/exporter';

export interface HotGeneratedArtifact {
  format: string;
  fileName: string;
  filePath: string;
}

export function buildHotArtifactStorageKey({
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
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const sanitized = fileName.replace(/[/\\:*?"<>|]/g, '_');
  return `users/${userId}/hot-export/${year}/${month}/${taskId}/${sanitized}`;
}

export function buildHotArtifactExpiry(
  completedAt: Date,
  retentionDays: number
) {
  return new Date(completedAt.getTime() + retentionDays * 86400000);
}

export function buildHotTaskCompletionStatus({
  successfulCount,
  failedCount,
}: {
  successfulCount: number;
  failedCount: number;
}): string {
  if (failedCount === 0) {
    return 'completed';
  }

  if (successfulCount > 0) {
    return 'completed_with_errors';
  }

  return 'failed';
}

export async function runHotExportFormats({
  outputDir,
  taskId,
  items,
}: {
  outputDir: string;
  taskId: string;
  items: HotItemHtmlInput[];
}): Promise<HotGeneratedArtifact[]> {
  await mkdir(outputDir, { recursive: true });
  const artifacts: HotGeneratedArtifact[] = [];

  const html = buildHotItemHtmlDocument(items);
  const fileName = `hot-export-${taskId.slice(0, 8)}.html`;
  const filePath = path.join(outputDir, fileName);
  await writeFile(filePath, html, 'utf-8');
  artifacts.push({ format: 'html', fileName, filePath });

  return artifacts;
}
