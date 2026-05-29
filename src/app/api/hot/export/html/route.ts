import https from 'node:https';
import http from 'node:http';
import { eq, isNull, and } from 'drizzle-orm';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { HttpProxyAgent } from 'http-proxy-agent';

import { db } from '@/core/db';
import { hotItem } from '@/config/db/schema';
import { respErr } from '@/shared/lib/resp';
import { getSignUser } from '@/shared/models/user';

const httpsProxyUrl =
  process.env.https_proxy || process.env.HTTPS_PROXY || '';
const httpProxyUrl =
  process.env.http_proxy || process.env.HTTP_PROXY || '';

function fetchUrl(url: string, timeoutMs = 15_000): Promise<{ body: Buffer; contentType: string }> {
  const isHttps = url.startsWith('https:');
  const proxyUrl = isHttps ? httpsProxyUrl : httpProxyUrl;
  const mod = isHttps ? https : http;

  let agent: HttpsProxyAgent<string> | HttpProxyAgent<string> | undefined;
  if (proxyUrl) {
    agent = isHttps
      ? new HttpsProxyAgent(proxyUrl)
      : new HttpProxyAgent(proxyUrl);
  }

  return new Promise((resolve, reject) => {
    const req = mod.get(
      url,
      {
        agent,
        headers: { 'User-Agent': 'hot-export/1.0' },
        timeout: timeoutMs,
      },
      (res) => {
        if (!res.statusCode || res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            body: Buffer.concat(chunks),
            contentType: res.headers['content-type'] || 'text/html',
          })
        );
        res.on('error', reject);
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('fetch timeout'));
    });
    req.on('error', reject);
  });
}

export async function GET(request: Request) {
  const user = await getSignUser();
  if (!user) {
    return respErr('no auth, please sign in');
  }

  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get('itemId');
  if (!itemId) {
    return respErr('itemId is required');
  }

  const [row] = await db()
    .select()
    .from(hotItem)
    .where(
      and(
        eq(hotItem.id, itemId),
        eq(hotItem.status, 'published'),
        isNull(hotItem.deletedAt),
      )
    );

  if (!row) {
    return respErr('item not found');
  }

  if (!row.canonicalUrl) {
    return respErr('no source URL for this item');
  }

  let result: { body: Buffer; contentType: string };
  try {
    result = await fetchUrl(row.canonicalUrl);
  } catch (err: any) {
    console.error('fetch source html failed', err.message);
    return respErr(`failed to fetch source: ${err.message}`);
  }

  const filename = `${row.title.slice(0, 40).replace(/[/\\:*?"<>|]/g, '_')}.html`;

  return new Response(new Uint8Array(result.body), {
    headers: {
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Cache-Control': 'no-store',
    },
  });
}
