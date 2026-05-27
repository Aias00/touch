import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getHotBackendCollectRun,
  listHotBackendCollectSources,
  triggerHotBackendCollection,
} from '../src/shared/services/hot-backend';

test('hot backend source listing returns only enabled source ids', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (async (input: URL | RequestInfo) => {
    calls.push(String(input));
    return new Response(
      JSON.stringify({
        count: 2,
        items: [
          {
            source_id: 'openai-news-rss',
            enabled: true,
          },
          {
            source_id: 'disabled-rss',
            enabled: false,
          },
        ],
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  }) as typeof fetch;

  try {
    const items = await listHotBackendCollectSources('http://hot.example');
    assert.deepEqual(items, ['openai-news-rss']);
    assert.equal(calls[0], 'http://hot.example/api/collect/sources');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('hot backend collection trigger executes requested sources sequentially', async () => {
  const originalFetch = globalThis.fetch;
  const executeBodies: string[] = [];

  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/collect/sources')) {
      return new Response(
        JSON.stringify({
          count: 2,
          items: [
            { source_id: 'source-a', enabled: true },
            { source_id: 'source-b', enabled: true },
          ],
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }

    if (url.endsWith('/api/collect/execute')) {
      executeBodies.push(String(init?.body || ''));
      return new Response(
        JSON.stringify({
          workflow: 'hot-collect',
          run_id: `run-${executeBodies.length}`,
          status: 'completed',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }

    return new Response('not found', { status: 404 });
  }) as typeof fetch;

  try {
    const summary = await triggerHotBackendCollection({
      baseUrl: 'http://hot.example',
      limit: 25,
    });

    assert.equal(summary.requested, 2);
    assert.equal(summary.succeeded, 2);
    assert.equal(summary.failed, 0);
    assert.equal(executeBodies.length, 2);
    assert.match(executeBodies[0] || '', /"source_id":"source-a"/);
    assert.match(executeBodies[0] || '', /"dry_run":false/);
    assert.match(executeBodies[0] || '', /"limit":25/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('hot backend collect run detail exposes run and events payload', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () => {
    return new Response(
      JSON.stringify({
        run: {
          run_id: 'run-1',
          source_id: 'source-a',
          status: 'completed',
          summary: {
            discovered_count: 2,
          },
        },
        events: [
          {
            node: 'discover_candidates',
            message: 'discovered candidates',
            payload: { count: 2 },
            created_at: '2026-05-27T00:00:00+00:00',
          },
        ],
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  }) as typeof fetch;

  try {
    const detail = await getHotBackendCollectRun({
      baseUrl: 'http://hot.example',
      runId: 'run-1',
    });

    assert.equal(detail.run?.run_id, 'run-1');
    assert.equal(detail.events.length, 1);
    assert.equal(detail.events[0]?.node, 'discover_candidates');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
