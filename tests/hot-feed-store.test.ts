import test, { before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_PROVIDER ??= 'sqlite';
process.env.DATABASE_URL ??= 'file:data/local.db';
process.env.DB_SCHEMA_FILE ??= './src/config/db/schema.sqlite.ts';
process.env.DB_SINGLETON_ENABLED ??= 'true';

import type { HotFeedItem } from '../src/shared/services/hot-feed';
let getHotRunEvents: typeof import('../src/shared/models/hot_run_event').getHotRunEvents;
let getHotRuns: typeof import('../src/shared/models/hot_run').getHotRuns;
let getStoredHotFeedItems: typeof import('../src/shared/services/hot-feed-store').getStoredHotFeedItems;
let importHotFeedSnapshotItems: typeof import('../src/shared/services/hot-feed-store').importHotFeedSnapshotItems;
let parseHotFeedPublishedAt: typeof import('../src/shared/services/hot-feed-store').parseHotFeedPublishedAt;
let cleanupHotTestArtifacts: typeof import('./fixtures/hot-test-cleanup').cleanupHotTestArtifacts;

before(async () => {
  ({ getHotRunEvents } = await import('../src/shared/models/hot_run_event'));
  ({ getHotRuns } = await import('../src/shared/models/hot_run'));
  ({
    getStoredHotFeedItems,
    importHotFeedSnapshotItems,
    parseHotFeedPublishedAt,
  } = await import('../src/shared/services/hot-feed-store'));
  ({ cleanupHotTestArtifacts } = await import('./fixtures/hot-test-cleanup'));
});

test('hot feed day/time labels can be normalized into sortable timestamps', () => {
  const now = new Date('2026-05-26T12:00:00+08:00');
  const publishedAt = parseHotFeedPublishedAt('5月7日', '20:43', now);

  assert.equal(!!publishedAt, true);
  const publishedDate = new Date(publishedAt as number);
  assert.equal(publishedDate.getUTCFullYear(), 2026);
  assert.equal(publishedDate.getUTCMonth(), 4);
  assert.equal(publishedDate.getUTCDate(), 7);
});

test('hot feed snapshot items can be imported and queried from touch storage', async () => {
  const uniqueSuffix = Date.now().toString();
  const sourceId = `snapshot-test-${uniqueSuffix}`;
  const items: HotFeedItem[] = [
    {
      day: '5月7日',
      time: '20:43',
      source: '向阳乔木',
      handle: '@vista8',
      badge: '精选',
      score: 74,
      title: '',
      body: 'Claude Code 实战与提示词仓库整理。',
      quoted: 'Claude Code 提示词合集',
      reason: '适合内容运营参考。',
      tags: ['AI', 'Claude'],
      hasMedia: true,
      link: `https://example.com/${uniqueSuffix}/1`,
    },
    {
      day: '5月8日',
      time: '10:20',
      source: 'IT之家（RSS）',
      handle: '',
      badge: '精选',
      score: 70,
      title: 'Google I/O 新动态',
      body: 'Gemini 和搜索体验更新。',
      quoted: '',
      reason: '适合跟进 Google 方向。',
      tags: ['Google', 'Gemini'],
      hasMedia: false,
      link: `https://example.com/${uniqueSuffix}/2`,
    },
  ];

  const summary = await importHotFeedSnapshotItems({
    sourceId,
    sourceTitle: 'Snapshot Test Source',
    items,
    triggerSummary: {
      requested: 2,
      succeeded: 2,
      failed: 0,
      sourceIds: ['source-a', 'source-b'],
      results: [
        { sourceId: 'source-a', ok: true, status: 'completed', runId: 'run-1' },
        { sourceId: 'source-b', ok: true, status: 'completed', runId: 'run-2' },
      ],
    },
    backendRunDetails: [
      {
        sourceId: 'source-a',
        runId: 'run-1',
        run: {
          run_id: 'run-1',
          source_id: 'source-a',
          status: 'completed',
          summary: { discovered_count: 1 },
        },
        events: [
          {
            node: 'discover_candidates',
            message: 'discovered candidates',
            payload: { count: 1 },
            created_at: '2026-05-27T00:00:00+00:00',
          },
        ],
      },
    ],
  });

  assert.equal(summary.total, 2);
  assert.equal(summary.inserted + summary.updated, 2);
  assert.equal(summary.backendTrigger?.succeeded, 2);

  const queried = await getStoredHotFeedItems({
    sourceId,
    query: 'claude',
    limit: 10,
  });

  assert.equal(queried.length, 1);
  assert.equal(queried[0]?.source, '向阳乔木');
  assert.equal(queried[0]?.tags.includes('Claude'), true);

  const runs = await getHotRuns({
    sourceId,
    limit: 5,
  });

  assert.equal(runs.length >= 1, true);
  assert.equal(runs[0]?.status, 'completed');
  assert.equal(runs[0]?.triggerType, 'manual');
  assert.equal(
    JSON.parse(runs[0]?.summaryJson || '{}').backendTrigger?.requested,
    2
  );

  const events = await getHotRunEvents({
    hotRunId: runs[0]!.id,
  });
  assert.equal(events.length, 1);
  assert.equal(events[0]?.backendRunId, 'run-1');
  assert.equal(events[0]?.node, 'discover_candidates');

  await cleanupHotTestArtifacts({
    sourceIds: [sourceId],
    runIds: runs.map((run: { id: string }) => run.id),
  });
});

test('hot feed import can skip unchanged snapshots by checkpoint hash', async () => {
  const uniqueSuffix = `skip-${Date.now()}`;
  const sourceId = `snapshot-test-${uniqueSuffix}`;
  const items: HotFeedItem[] = [
    {
      day: '5月9日',
      time: '09:30',
      source: 'Anthropic',
      handle: '@anthropicai',
      badge: '精选',
      score: 90,
      title: 'Claude 新动态',
      body: '新的模型更新与实践。',
      quoted: '',
      reason: '值得跟进。',
      tags: ['Claude'],
      hasMedia: false,
      link: `https://example.com/${uniqueSuffix}`,
    },
  ];

  const first = await importHotFeedSnapshotItems({
    sourceId,
    sourceTitle: 'Snapshot Skip Test',
    items,
    snapshotHash: 'same-hash-value',
  });
  const second = await importHotFeedSnapshotItems({
    sourceId,
    sourceTitle: 'Snapshot Skip Test',
    items,
    snapshotHash: 'same-hash-value',
  });

  assert.equal(first.skipped, false);
  assert.equal(second.skipped, true);

  const queried = await getStoredHotFeedItems({
    sourceId,
    query: 'Claude',
    limit: 10,
  });
  assert.equal(queried.length, 1);

  const runs = await getHotRuns({
    sourceId,
    limit: 5,
  });
  assert.equal(runs.length >= 2, true);
  assert.equal(JSON.parse(runs[0]?.summaryJson || '{}').skipped, true);

  await cleanupHotTestArtifacts({
    sourceIds: [sourceId],
    runIds: runs.map((run: { id: string }) => run.id),
  });
});
