import test, { before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_PROVIDER ??= 'sqlite';
process.env.DATABASE_URL ??= 'file:data/local.db';
process.env.DB_SCHEMA_FILE ??= './src/config/db/schema.sqlite.ts';
process.env.DB_SINGLETON_ENABLED ??= 'true';

let md5: typeof import('../src/shared/lib/hash').md5;
let createHotRun: typeof import('../src/shared/models/hot_run').createHotRun;
let createHotRunEvents: typeof import('../src/shared/models/hot_run_event').createHotRunEvents;
let upsertHotSource: typeof import('../src/shared/models/hot_source').upsertHotSource;
let getHotSourcesOverview: typeof import('../src/shared/models/hot_source').getHotSourcesOverview;
let db: typeof import('../src/core/db').db;
let hotItem: typeof import('../src/config/db/schema').hotItem;
let cleanupHotTestArtifacts: typeof import('./fixtures/hot-test-cleanup').cleanupHotTestArtifacts;

before(async () => {
  ({ md5 } = await import('../src/shared/lib/hash'));
  ({ createHotRun } = await import('../src/shared/models/hot_run'));
  ({ createHotRunEvents } = await import('../src/shared/models/hot_run_event'));
  ({ upsertHotSource, getHotSourcesOverview } = await import('../src/shared/models/hot_source'));
  ({ db } = await import('../src/core/db'));
  ({ hotItem } = await import('../src/config/db/schema'));
  ({ cleanupHotTestArtifacts } = await import('./fixtures/hot-test-cleanup'));
});

test('hot source overview supports query, filters, and failure-first sorting', async () => {
  const suffix = Date.now().toString();
  const sourceA = `hot-source-alpha-${suffix}`;
  const sourceB = `hot-source-beta-${suffix}`;
  const sourceC = `hot-source-gamma-${suffix}`;

  await upsertHotSource({
    id: sourceA,
    adapterKind: 'rss-generic',
    title: `Alpha Claude Source ${suffix}`,
    description: 'Primary source',
    enabled: true,
    baseUrl: 'https://alpha.example.com',
    configJson: '{}',
    sort: 1,
    deletedAt: null,
  });
  await upsertHotSource({
    id: sourceB,
    adapterKind: 'rss-generic',
    title: `Beta Disabled Source ${suffix}`,
    description: 'Secondary source',
    enabled: false,
    baseUrl: 'https://beta.example.com',
    configJson: '{}',
    sort: 2,
    deletedAt: null,
  });
  await upsertHotSource({
    id: sourceC,
    adapterKind: 'rss-generic',
    title: `Gamma Healthy Source ${suffix}`,
    description: 'Healthy source',
    enabled: true,
    baseUrl: 'https://gamma.example.com',
    configJson: '{}',
    sort: 3,
    deletedAt: null,
  });

  await db()
    .insert(hotItem)
    .values([
      {
        id: md5(`${sourceA}:item-1`),
        sourceId: sourceA,
        externalId: 'item-1',
        canonicalUrl: 'https://alpha.example.com/item-1',
        dayLabel: '5月1日',
        timeLabel: '10:00',
        title: 'Alpha item',
        summary: 'Alpha summary',
        body: 'Alpha body',
        quoted: null,
        reason: null,
        publishedAt: new Date(),
        author: 'Alpha',
        sourceName: 'Alpha',
        sourceHandle: '@alpha',
        badge: '采集',
        score: 80,
        contentType: 'feed_item',
        tagsJson: '[]',
        metricsJson: '{}',
        rawRefJson: '{}',
        contentHash: md5('alpha-item-1'),
        hasMedia: false,
        status: 'published',
        deletedAt: null,
      },
      {
        id: md5(`${sourceA}:item-2`),
        sourceId: sourceA,
        externalId: 'item-2',
        canonicalUrl: 'https://alpha.example.com/item-2',
        dayLabel: '5月1日',
        timeLabel: '11:00',
        title: 'Alpha item 2',
        summary: 'Alpha summary 2',
        body: 'Alpha body 2',
        quoted: null,
        reason: null,
        publishedAt: new Date(),
        author: 'Alpha',
        sourceName: 'Alpha',
        sourceHandle: '@alpha',
        badge: '采集',
        score: 70,
        contentType: 'feed_item',
        tagsJson: '[]',
        metricsJson: '{}',
        rawRefJson: '{}',
        contentHash: md5('alpha-item-2'),
        hasMedia: false,
        status: 'published',
        deletedAt: null,
      },
      {
        id: md5(`${sourceC}:item-1`),
        sourceId: sourceC,
        externalId: 'item-1',
        canonicalUrl: 'https://gamma.example.com/item-1',
        dayLabel: '5月1日',
        timeLabel: '12:00',
        title: 'Gamma item',
        summary: 'Gamma summary',
        body: 'Gamma body',
        quoted: null,
        reason: null,
        publishedAt: new Date(),
        author: 'Gamma',
        sourceName: 'Gamma',
        sourceHandle: '@gamma',
        badge: '采集',
        score: 90,
        contentType: 'feed_item',
        tagsJson: '[]',
        metricsJson: '{}',
        rawRefJson: '{}',
        contentHash: md5('gamma-item-1'),
        hasMedia: false,
        status: 'published',
        deletedAt: null,
      },
    ])
    .onConflictDoNothing();

  const failedRunId = md5(`${sourceA}:run`);
  const healthyRunId = md5(`${sourceC}:run`);

  await createHotRun({
    id: failedRunId,
    sourceId: sourceA,
    status: 'completed',
    triggerType: 'scheduler',
    requestJson: '{}',
    summaryJson: JSON.stringify({
      total: 10,
      inserted: 2,
      updated: 8,
      skipped: false,
      backendTrigger: {
        requested: 3,
        succeeded: 2,
        failed: 1,
        sourceIds: [sourceA],
        results: [
          {
            sourceId: sourceA,
            ok: false,
            status: 'failed',
            error: 'SSL handshake failed',
          },
        ],
      },
    }),
    errorMessage: null,
    startedAt: new Date(Date.now() - 5000),
    finishedAt: new Date(Date.now() - 4000),
    deletedAt: null,
  });

  await createHotRun({
    id: healthyRunId,
    sourceId: sourceC,
    status: 'completed',
    triggerType: 'scheduler',
    requestJson: '{}',
    summaryJson: JSON.stringify({
      total: 12,
      inserted: 3,
      updated: 9,
      skipped: false,
      backendTrigger: {
        requested: 2,
        succeeded: 2,
        failed: 0,
        sourceIds: [sourceC],
        results: [
          {
            sourceId: sourceC,
            ok: true,
            status: 'completed',
            runId: 'gamma-run',
          },
        ],
      },
    }),
    errorMessage: null,
    startedAt: new Date(Date.now() - 3000),
    finishedAt: new Date(Date.now() - 2000),
    deletedAt: null,
  });

  await createHotRunEvents([
    {
      id: md5(`${failedRunId}:event`),
      hotRunId: failedRunId,
      sourceId: sourceA,
      backendRunId: 'backend-alpha',
      node: 'discover_candidates',
      message: 'failed on ssl',
      payloadJson: JSON.stringify({ detail: 'SSL handshake failed' }),
      occurredAt: new Date(),
      deletedAt: null,
    },
  ]);

  const queried = await getHotSourcesOverview({
    query: `Alpha Claude Source ${suffix}`,
  });
  assert.equal(queried.length, 1);
  assert.equal(queried[0]?.id, sourceA);

  const enabledOnly = await getHotSourcesOverview({
    enabled: 'enabled',
  });
  assert.equal(
    enabledOnly.some((item: { id: string }) => item.id === sourceB),
    false
  );

  const disabledOnly = await getHotSourcesOverview({
    enabled: 'disabled',
  });
  assert.equal(disabledOnly.length >= 1, true);
  assert.equal(disabledOnly[0]?.id, sourceB);

  const failedOnly = await getHotSourcesOverview({
    runState: 'failed',
  });
  assert.equal(
    failedOnly.some((item: { id: string }) => item.id === sourceA),
    true
  );
  assert.equal(
    failedOnly.some((item: { id: string }) => item.id === sourceC),
    false
  );

  const failureFirst = await getHotSourcesOverview({
    query: suffix,
    sort: 'failure_first',
  });
  assert.equal(failureFirst[0]?.id, sourceA);
  assert.equal(
    failureFirst.find((item: { id: string }) => item.id === sourceA)
      ?.latestRunFailedCount,
    1
  );

  const itemCountSort = await getHotSourcesOverview({
    query: suffix,
    sort: 'item_count_desc',
  });
  assert.equal(itemCountSort[0]?.id, sourceA);

  await cleanupHotTestArtifacts({
    sourceIds: [sourceA, sourceB, sourceC],
    runIds: [failedRunId, healthyRunId],
  });
});
