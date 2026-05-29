import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import https from 'node:https';
import http from 'node:http';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { HttpProxyAgent } from 'http-proxy-agent';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';
import {
  claimNextHotExportTask,
  updateHotExportTaskById,
} from '@/shared/models/hot_export_task';
import { uploadHotGeneratedArtifacts } from '@/shared/services/hot/export-artifacts';
import {
  buildHotTaskCompletionStatus,
} from '@/shared/services/hot/export-runner';

const httpsProxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || '';
const httpProxyUrl = process.env.http_proxy || process.env.HTTP_PROXY || '';

interface ParsedHotExportPayload {
  itemIds: string[];
  retentionDays: number;
}

function fetchUrl(
  url: string,
  timeoutMs = 15_000
): Promise<Buffer> {
  const isHttps = url.startsWith('https:');
  const proxyUrl = isHttps ? httpsProxyUrl : httpProxyUrl;
  const mod = isHttps ? https : http;

  let agent: HttpsProxyAgent<string> | HttpProxyAgent<string> | undefined;
  if (proxyUrl) {
    agent = isHttps ? new HttpsProxyAgent(proxyUrl) : new HttpProxyAgent(proxyUrl);
  }

  return new Promise((resolve, reject) => {
    const req = mod.get(
      url,
      { agent, headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', reject);
  });
}

export async function runClaimedHotExportTask(task: {
  id: string;
  userId: string;
  payloadJson: string;
}) {
  const payload: ParsedHotExportPayload = JSON.parse(task.payloadJson || '{}');
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'hot-export-task-'));

  let succeeded = 0;
  let failed = 0;

  try {
    const rows = await db()
      .select()
      .from(hotItem)
      .where(
        and(
          inArray(hotItem.id, payload.itemIds),
          eq(hotItem.status, 'published'),
          isNull(hotItem.deletedAt),
        )
      );

    const artifactFiles: Array<{ format: string; fileName: string; filePath: string }> = [];

    for (const row of rows) {
      if (!row.canonicalUrl) {
        failed++;
        continue;
      }

      try {
        const html = await fetchUrl(row.canonicalUrl);
        const safeName = row.title
          .slice(0, 60)
          .replace(/[/\\:*?"<>|]/g, '_');
        const fileName = `${safeName}.html`;
        const filePath = path.join(tempDir, fileName);
        await writeFile(filePath, html);
        artifactFiles.push({ format: 'html', fileName, filePath });
        succeeded++;
      } catch {
        failed++;
      }
    }

    if (artifactFiles.length > 0) {
      const uploadedArtifacts = await uploadHotGeneratedArtifacts({
        taskId: task.id,
        userId: task.userId,
        artifacts: artifactFiles,
        retentionDays: payload.retentionDays || 7,
      });

      await updateHotExportTaskById(task.id, {
        status: buildHotTaskCompletionStatus({ successfulCount: succeeded, failedCount: failed }),
        successfulItemCount: succeeded,
        failedItemCount: failed,
        resultManifestJson: JSON.stringify(
          uploadedArtifacts.map((a) => ({
            id: a.id,
            format: a.format,
            fileName: a.fileName,
            fileSize: a.fileSize,
            downloadUrl: a.downloadUrl,
          }))
        ),
        expiresAt: uploadedArtifacts[0]?.expiresAt || null,
        workerLeaseUntil: null,
        updatedAt: new Date(),
      });
    } else {
      const msg = failed > 0 ? `all ${failed} item(s) failed to fetch` : 'no items to export';
      await updateHotExportTaskById(task.id, {
        status: 'failed',
        errorMessage: msg,
        workerLeaseUntil: null,
        updatedAt: new Date(),
      });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await updateHotExportTaskById(task.id, {
      status: 'failed',
      errorMessage: message,
      workerLeaseUntil: null,
      updatedAt: new Date(),
    });
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function runNextHotExportTask(): Promise<string | null> {
  const task = await claimNextHotExportTask();
  if (!task) return null;
  await runClaimedHotExportTask(task);
  return task.id;
}
