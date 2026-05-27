import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { md5 } from '@/shared/lib/hash';

export interface HotFeedItem {
  day: string;
  time: string;
  source: string;
  handle: string;
  collectedAt?: string;
  badge: string;
  score: number | null;
  title: string;
  body: string;
  quoted: string;
  reason: string;
  tags: string[];
  hasMedia: boolean;
  link: string;
}

function getHotSnapshotCandidatePaths() {
  const configuredPath = process.env.HOT_FEED_SNAPSHOT_PATH || '';

  return [
    configuredPath,
    path.resolve(process.cwd(), '../hot/dist/feed-snapshot.json'),
    path.resolve(process.cwd(), '../hot/public/feed-snapshot.json'),
  ].filter(Boolean);
}

export interface HotFeedSnapshotDocument {
  sourceKind: 'snapshot' | 'api';
  sourcePath: string;
  raw: string;
  contentHash: string;
  items: HotFeedItem[];
}

function normalizeHotFeedItem(raw: any): HotFeedItem {
  const numericScore = Number.parseInt(String(raw?.score ?? ''), 10);

  return {
    day: String(raw?.day || '').trim(),
    time: String(raw?.time || '').trim(),
    source: String(raw?.source || '').trim(),
    handle: String(raw?.handle || '').trim(),
    collectedAt: String(raw?.collectedAt || raw?.createdAt || '').trim(),
    badge: String(raw?.badge || '精选').trim(),
    score: Number.isFinite(numericScore) ? numericScore : null,
    title: String(raw?.title || '').trim(),
    body: String(raw?.body || '').trim(),
    quoted: String(raw?.quoted || '').trim(),
    reason: String(raw?.reason || '').trim(),
    tags: Array.isArray(raw?.tags)
      ? raw.tags.map((tag: unknown) => String(tag || '').trim()).filter(Boolean)
      : [],
    hasMedia: Boolean(raw?.hasMedia),
    link: String(raw?.link || '').trim(),
  };
}

export function normalizeHotFeedItemsPayload(payload: any): HotFeedItem[] {
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.items)
      ? payload.items
      : [];

  return rawItems.map(normalizeHotFeedItem);
}

function getHotFeedSearchText(item: HotFeedItem) {
  return [
    item.day,
    item.time,
    item.source,
    item.handle,
    item.title,
    item.body,
    item.quoted,
    item.reason,
    ...item.tags,
  ]
    .join(' ')
    .toLowerCase();
}

export function filterHotFeedItemsByQuery(items: HotFeedItem[], query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return items;
  }

  return items.filter((item) => getHotFeedSearchText(item).includes(normalizedQuery));
}

export function groupHotFeedItemsByDay(items: HotFeedItem[]) {
  const groups = new Map<string, HotFeedItem[]>();

  for (const item of items) {
    const key = item.day || '未分组';
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  return [...groups.entries()];
}

export async function loadHotFeedSnapshot() {
  const document = await loadDefaultHotFeedDocument();
  return document?.items || ([] as HotFeedItem[]);
}

export async function loadHotFeedSnapshotDocument() {
  const candidatePaths = getHotSnapshotCandidatePaths();

  for (const candidatePath of candidatePaths) {
    try {
      const raw = await readFile(candidatePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        continue;
      }

      const items = normalizeHotFeedItemsPayload(parsed);
      return {
        sourceKind: 'snapshot',
        sourcePath: candidatePath,
        raw,
        contentHash: md5(raw),
        items,
      } as HotFeedSnapshotDocument;
    } catch {
      // Try next candidate.
    }
  }

  return null;
}

export async function loadHotFeedApiDocument() {
  const baseUrl = (process.env.HOT_BACKEND_API_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return null;
  }

  try {
    const aggregatedItems: HotFeedItem[] = [];
    let page = 1;
    let hasNext = false;

    do {
      const response = await fetch(
        `${baseUrl}/api/feed?page=${page}&limit=200`,
        {
          headers: {
            Accept: 'application/json',
          },
          cache: 'no-store',
        }
      );
      if (!response.ok) {
        throw new Error(`hot backend returned ${response.status}`);
      }

      const payload = await response.json();
      aggregatedItems.push(...normalizeHotFeedItemsPayload(payload));
      hasNext = Boolean(payload?.has_next);
      page += 1;
    } while (hasNext && page <= 20);

    const raw = JSON.stringify(aggregatedItems);
    return {
      sourceKind: 'api',
      sourcePath: `${baseUrl}/api/feed`,
      raw,
      contentHash: md5(raw),
      items: aggregatedItems,
    } as HotFeedSnapshotDocument;
  } catch {
    return null;
  }
}

export async function loadDefaultHotFeedDocument() {
  const apiDocument = await loadHotFeedApiDocument();
  if (apiDocument && apiDocument.items.length > 0) {
    return apiDocument;
  }

  return loadHotFeedSnapshotDocument();
}
