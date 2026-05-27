import test, { before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_PROVIDER ??= 'sqlite';
process.env.DATABASE_URL ??= 'file:data/local.db';
process.env.DB_SCHEMA_FILE ??= './src/config/db/schema.sqlite.ts';
process.env.DB_SINGLETON_ENABLED ??= 'true';

let md5: typeof import('../src/shared/lib/hash').md5;
let createHotRun: typeof import('../src/shared/models/hot_run').createHotRun;
let upsertHotSource: typeof import('../src/shared/models/hot_source').upsertHotSource;
let getHotSourceAudit: typeof import('../src/shared/services/hot-audit').getHotSourceAudit;
let cleanupHotTestArtifacts: typeof import('./fixtures/hot-test-cleanup').cleanupHotTestArtifacts;

before(async () => {
  ({ md5 } = await import('../src/shared/lib/hash'));
  ({ createHotRun } = await import('../src/shared/models/hot_run'));
  ({ upsertHotSource } = await import('../src/shared/models/hot_source'));
  ({ getHotSourceAudit } = await import('../src/shared/services/hot-audit'));
  ({ cleanupHotTestArtifacts } = await import('./fixtures/hot-test-cleanup'));
});

test('hot source audit summarizes recent source-level outcomes and error distribution', async () => {
  const uniqueSuffix = Date.now().toString();
  const sourceId = `source-audit-${uniqueSuffix}`;

  await upsertHotSource({
    id: sourceId,
    adapterKind: 'rss-generic',
    title: 'Audit Source',
    description: 'Audit Source Description',
    enabled: true,
    baseUrl: 'https://example.com',
    configJson: JSON.stringify({ category: 'official' }),
    sort: 0,
    deletedAt: null,
  });

  const now = Date.now();
  await createHotRun({
    id: md5(`${sourceId}:run-1`),
    sourceId: 'hot-feed-snapshot',
    status: 'completed',
    triggerType: 'scheduler',
    requestJson: '{}',
    summaryJson: JSON.stringify({
      total: 10,
      inserted: 2,
      updated: 8,
      skipped: false,
      backendTrigger: {
        requested: 2,
        succeeded: 1,
        failed: 1,
        sourceIds: [sourceId, 'other-source'],
        results: [
          {
            sourceId,
            ok: false,
            status: 'failed',
            error: 'SSL handshake failed',
          },
          {
            sourceId: 'other-source',
            ok: true,
            status: 'completed',
            runId: 'other-run-1',
          },
        ],
      },
    }),
    errorMessage: null,
    startedAt: new Date(now - 2000),
    finishedAt: new Date(now - 1000),
    deletedAt: null,
  });

  await createHotRun({
    id: md5(`${sourceId}:run-2`),
    sourceId: 'hot-feed-snapshot',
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
        sourceIds: [sourceId, 'other-source'],
        results: [
          {
            sourceId,
            ok: true,
            status: 'completed',
            runId: 'source-run-2',
          },
          {
            sourceId: 'other-source',
            ok: true,
            status: 'completed',
            runId: 'other-run-2',
          },
        ],
      },
    }),
    errorMessage: null,
    startedAt: new Date(now - 500),
    finishedAt: new Date(now - 100),
    deletedAt: null,
  });

  const audit = await getHotSourceAudit({
    sourceId,
    limit: 10,
  });

  assert.equal(audit.source?.id, sourceId);
  assert.equal(audit.totalRuns, 2);
  assert.equal(audit.succeededRuns, 1);
  assert.equal(audit.failedRuns, 1);
  assert.equal(audit.successRate, 50);
  assert.equal(audit.recentRuns.length, 2);
  assert.equal(audit.recentRuns[0]?.sourceResult?.runId, 'source-run-2');
  assert.equal(audit.recentRuns[1]?.sourceResult?.error, 'SSL handshake failed');
  assert.equal(audit.errorDistribution[0]?.label, 'SSL handshake failed');
  assert.equal(audit.errorDistribution[0]?.count, 1);

  await cleanupHotTestArtifacts({
    sourceIds: [sourceId],
    runIds: [md5(`${sourceId}:run-1`), md5(`${sourceId}:run-2`)],
  });
});
