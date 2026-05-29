import * as cheerio from 'cheerio';

import { md5 } from '@/shared/lib/hash';

import { cleanText } from '../text-clean';
import type { HotCollectorSourceConfig, RawCollectItem } from '../types';

interface MpRow {
  publishedDate: string;
  title: string;
  href: string;
  account: string;
  accountHref: string;
  reads: string;
  likes: string;
  shares: string;
  outlier: string;
  sequence: number;
  sourceMode: string;
  seedUrl: string;
}

async function fetchText(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'hot-collect-mp-hot-snapshot/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonRows(text: string, seedUrl: string): MpRow[] | null {
  if (!text.trimStart().startsWith('{')) return null;
  try {
    const payload = JSON.parse(text);
    const rows: unknown[][] = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return null;
    return rows
      .filter((row) => Array.isArray(row) && row.length >= 7)
      .map((row, index) => ({
        publishedDate: String(row[0] ?? ''),
        title: String(row[1] ?? ''),
        href: '',
        account: String(row[2] ?? ''),
        accountHref: '',
        reads: String(row[3] ?? ''),
        likes: String(row[4] ?? ''),
        shares: String(row[5] ?? ''),
        outlier: String(row[6] ?? ''),
        sequence: index + 1,
        sourceMode: 'snapshot-json',
        seedUrl,
      }));
  } catch {
    return null;
  }
}

function parseHtmlRows(html: string, seedUrl: string): MpRow[] | null {
  const $ = cheerio.load(html);
  const rows: MpRow[] = [];

  $('table tr').each((_, tr) => {
    const cells = $(tr).find('td, th');
    if (cells.length < 7) return;

    const dateText = $(cells[0]).text().trim();
    if (!dateText || dateText === '发文日期') return; // header

    const titleCell = $(cells[1]);
    const title = titleCell.text().trim();
    const href = titleCell.find('a').first().attr('href') || '';

    const accountCell = $(cells[2]);
    const account = accountCell.text().trim();
    const accountHref = accountCell.find('a').first().attr('href') || '';

    if (!title) return;

    rows.push({
      publishedDate: dateText,
      title,
      href,
      account,
      accountHref,
      reads: $(cells[3]).text().trim(),
      likes: $(cells[4]).text().trim(),
      shares: $(cells[5]).text().trim(),
      outlier: $(cells[6]).text().trim(),
      sequence: rows.length + 1,
      sourceMode: 'html-table',
      seedUrl,
    });
  });

  return rows.length > 0 ? rows : null;
}

function isTrustedHost(url: string, trustedHosts: string[]): boolean {
  if (!trustedHosts.length) return true;
  try {
    const { hostname } = new URL(url);
    return trustedHosts.some(
      (h) => hostname === h || hostname.endsWith(`.${h}`)
    );
  } catch {
    return false;
  }
}

async function resolveDetailLink(
  url: string,
  timeoutMs: number,
  trustedArticleHosts?: string[]
): Promise<string | null> {
  if (!url) return null;
  try {
    const html = await fetchText(url, timeoutMs);
    const $ = cheerio.load(html);
    let found: string | null = null;

    $('a').each((_, el) => {
      if (found) return false;
      const text = $(el).text().trim();
      const href = $(el).attr('href') || '';
      if (!href) return;
      if (text.includes('查看原文') || text.includes('原文')) {
        found = href;
      }
    });

    // fallback: first external link
    if (!found) {
      $('a').each((_, el) => {
        if (found) return false;
        const href = $(el).attr('href') || '';
        if (href && href !== url && href.startsWith('http')) found = href;
      });
    }

    if (!found) return null;
    if (trustedArticleHosts?.length && !isTrustedHost(found, trustedArticleHosts)) {
      return null;
    }
    return found;
  } catch {
    return null;
  }
}

export async function collectMpHotSnapshotSource(
  source: HotCollectorSourceConfig,
  limit = 30
): Promise<RawCollectItem[]> {
  const timeoutMs = (source.config.timeoutSeconds ?? 20) * 1000;
  let allRows: MpRow[] = [];

  for (const seedUrl of source.seedUrls) {
    const text = await fetchText(seedUrl, timeoutMs);

    const jsonRows = parseJsonRows(text, seedUrl);
    if (jsonRows && jsonRows.length > 0) {
      allRows = jsonRows;
      break;
    }

    const htmlRows = parseHtmlRows(text, seedUrl);
    if (htmlRows && htmlRows.length > 0) {
      allRows = htmlRows;
      break;
    }
  }

  const targetRows = allRows.slice(0, limit);
  const items: RawCollectItem[] = [];

  for (const row of targetRows) {
    let canonicalUrl = row.href || undefined;

    if (source.config.resolveDetailLinks && row.sourceMode === 'html-table' && row.href) {
      const resolved = await resolveDetailLink(
        row.href,
        timeoutMs,
        source.config.trustedArticleHosts
      );
      if (resolved) canonicalUrl = resolved;
    }

    const publishedAt = row.publishedDate
      ? (() => {
          const d = new Date(`${row.publishedDate}T08:00:00+08:00`);
          return isNaN(d.getTime()) ? undefined : d;
        })()
      : undefined;

    const externalId = `${row.publishedDate}::${row.account}::${row.title}`;
    const rawRef: Record<string, unknown> = {
      reads: row.reads,
      likes: row.likes,
      shares: row.shares,
      outlier: row.outlier,
      sequence: row.sequence,
      sourceMode: row.sourceMode,
      seedUrl: row.seedUrl,
      account: row.account,
      accountHref: row.accountHref,
      publishedDate: row.publishedDate,
      badge: '采集',
    };
    rawRef._contentHash = md5(`${source.sourceId}:${externalId}`);

    items.push({
      externalId,
      canonicalUrl,
      title: cleanText(row.title),
      summary: `${row.account} · 阅读 ${row.reads} · 点赞 ${row.likes} · 转发 ${row.shares}`,
      publishedAt,
      author: row.account,
      contentType: 'mp-article',
      tags: ['公众号爆文', '微信生态'],
      rawRef,
    });
  }

  return items;
}
