import * as cheerio from 'cheerio';
import https from 'node:https';
import http from 'node:http';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { HttpProxyAgent } from 'http-proxy-agent';

import { md5 } from '@/shared/lib/hash';

import { cleanText } from '../text-clean';
import type { HotCollectorSourceConfig, RawCollectItem } from '../types';

const httpsProxyUrl =
  process.env.https_proxy || process.env.HTTPS_PROXY || '';
const httpProxyUrl =
  process.env.http_proxy || process.env.HTTP_PROXY || '';

function fetchText(url: string, timeoutMs: number): Promise<string> {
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
        headers: { 'User-Agent': 'hot-collect-rss/1.0' },
        timeout: timeoutMs,
      },
      (res) => {
        if (!res.statusCode || res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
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

function parseDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  try {
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  } catch {
    return undefined;
  }
}

function textOf($el: { text(): string }): string {
  return ($el.text() || '').trim();
}

function collectRssItems(
  $: cheerio.CheerioAPI,
  source: HotCollectorSourceConfig,
  feedUrl: string,
  limit: number
): RawCollectItem[] {
  const items: RawCollectItem[] = [];
  const freshnessMs = (source.config.freshnessHours ?? 7 * 24) * 3600000;
  const cutoff = freshnessMs > 0 ? Date.now() - freshnessMs : 0;

  $('channel item').each((i, el) => {
    if (items.length >= limit) return false;

    const $el = $(el);
    const title = textOf($el.find('title'));
    const link = textOf($el.find('link')) || $el.find('link').attr('href') || '';
    const guid = textOf($el.find('guid')) || link || `${source.sourceId}-${i}`;
    const summary = textOf($el.find('description'));
    const author = textOf($el.find('author')) || textOf($el.find('dc\\:creator'));
    const pubDateStr = textOf($el.find('pubDate'));
    const publishedAt = parseDate(pubDateStr);
    const tags: string[] = [];
    $el.find('category').each((_, cat) => {
      const t = ($(cat).text() || $(cat).attr('term') || '').trim();
      if (t) tags.push(t);
    });

    if (cutoff && publishedAt && publishedAt.getTime() < cutoff) return;

    const externalId = `${feedUrl}::${guid}`;
    const rawRef: Record<string, unknown> = { feedUrl, feedKind: 'rss', categories: tags };
    rawRef._contentHash = md5(`${source.sourceId}:${externalId}`);

    items.push({
      externalId,
      canonicalUrl: link || undefined,
      title: cleanText(title) || guid,
      summary: cleanText(summary) || undefined,
      publishedAt,
      author: author || undefined,
      contentType: 'article',
      tags,
      rawRef,
    });
  });

  return items;
}

function collectAtomItems(
  $: cheerio.CheerioAPI,
  source: HotCollectorSourceConfig,
  feedUrl: string,
  limit: number
): RawCollectItem[] {
  const items: RawCollectItem[] = [];
  const freshnessMs = (source.config.freshnessHours ?? 7 * 24) * 3600000;
  const cutoff = freshnessMs > 0 ? Date.now() - freshnessMs : 0;

  $('entry').each((i, el) => {
    if (items.length >= limit) return false;

    const $el = $(el);
    const title = textOf($el.find('title'));
    const link = $el.find('link[rel="alternate"], link:not([rel])').attr('href') || textOf($el.find('link'));
    const id = textOf($el.find('id')) || link || `${source.sourceId}-${i}`;
    const summary = textOf($el.find('summary')) || textOf($el.find('content'));
    const author = textOf($el.find('author name'));
    const updatedStr = textOf($el.find('updated')) || textOf($el.find('published'));
    const publishedAt = parseDate(updatedStr);
    const tags: string[] = [];
    $el.find('category').each((_, cat) => {
      const t = ($(cat).attr('term') || $(cat).text() || '').trim();
      if (t) tags.push(t);
    });

    if (cutoff && publishedAt && publishedAt.getTime() < cutoff) return;

    const externalId = `${feedUrl}::${id}`;
    const rawRef: Record<string, unknown> = { feedUrl, feedKind: 'atom', categories: tags };
    rawRef._contentHash = md5(`${source.sourceId}:${externalId}`);

    items.push({
      externalId,
      canonicalUrl: link || undefined,
      title: cleanText(title) || id,
      summary: cleanText(summary) || undefined,
      publishedAt,
      author: author || undefined,
      contentType: 'article',
      tags,
      rawRef,
    });
  });

  return items;
}

export async function collectRssSource(
  source: HotCollectorSourceConfig,
  limit = 30
): Promise<RawCollectItem[]> {
  const timeoutMs = (source.config.timeoutSeconds ?? 20) * 1000;
  const allItems: RawCollectItem[] = [];

  for (const feedUrl of source.seedUrls) {
    let xml: string;
    try {
      xml = await fetchText(feedUrl, timeoutMs);
    } catch { continue; }

    const $ = cheerio.load(xml, { xmlMode: true });
    const isAtom = $('entry').length > 0;

    const items = isAtom
      ? collectAtomItems($, source, feedUrl, limit)
      : collectRssItems($, source, feedUrl, limit);

    allItems.push(...items);
    if (allItems.length >= limit) break;
  }

  return allItems.slice(0, limit);
}
