export interface HotBackendTriggerSummary {
  requested: number;
  succeeded: number;
  failed: number;
  sourceIds: string[];
  results: Array<{
    sourceId: string;
    ok: boolean;
    status: string;
    runId?: string;
    error?: string;
  }>;
}

export interface HotBackendCollectSourceConfig {
  sourceId: string;
  adapterKind: string;
  title: string;
  description: string;
  enabled: boolean;
  baseUrl: string | null;
  seedUrls: string[];
  configJson: Record<string, unknown>;
}

export interface HotBackendCollectRunDetail {
  run: {
    run_id: string;
    source_id: string;
    status: string;
    request?: Record<string, unknown>;
    summary?: Record<string, unknown>;
    error?: string | null;
    created_at?: string;
    updated_at?: string;
    started_at?: string;
    finished_at?: string | null;
  } | null;
  events: Array<{
    node: string;
    message: string;
    payload?: Record<string, unknown>;
    created_at?: string;
  }>;
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function parseJsonResponse(response: Response) {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function listHotBackendCollectSources(baseUrl: string) {
  const sources = await getHotBackendCollectSourceConfigs(baseUrl);

  return sources
    .filter((item) => item.enabled !== false && !!item.sourceId)
    .map((item) => item.sourceId);
}

export async function getHotBackendCollectSourceConfigs(
  baseUrl: string
): Promise<HotBackendCollectSourceConfig[]> {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/api/collect/sources`, {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`hot backend sources returned ${response.status}`);
  }

  const payload = await parseJsonResponse(response);
  const items = Array.isArray(payload?.items) ? payload.items : [];

  return items
    .filter((item: Record<string, unknown> | null | undefined) => !!item)
    .map((item: Record<string, unknown>) => ({
      sourceId: String(item.source_id || ''),
      adapterKind: String(item.adapter_kind || ''),
      title: String(item.title || item.source_id || ''),
      description: String(item.description || ''),
      enabled: item.enabled !== false,
      baseUrl: item.base_url ? String(item.base_url) : null,
      seedUrls: Array.isArray(item.seed_urls)
        ? item.seed_urls.map((seed) => String(seed || '')).filter(Boolean)
        : [],
      configJson:
        item.config_json && typeof item.config_json === 'object'
          ? (item.config_json as Record<string, unknown>)
          : {},
    }))
    .filter((item: HotBackendCollectSourceConfig) => !!item.sourceId);
}

export async function triggerHotBackendCollection({
  baseUrl,
  limit = 20,
  sourceIds,
}: {
  baseUrl: string;
  limit?: number;
  sourceIds?: string[];
}): Promise<HotBackendTriggerSummary> {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  const selectedSourceIds =
    sourceIds && sourceIds.length > 0
      ? sourceIds
      : await listHotBackendCollectSources(normalizedBaseUrl);

  const results: HotBackendTriggerSummary['results'] = [];

  for (const sourceId of selectedSourceIds) {
    try {
      const response = await fetch(`${normalizedBaseUrl}/api/collect/execute`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source_id: sourceId,
          limit,
          dry_run: false,
          resume: true,
        }),
      });

      const payload = await parseJsonResponse(response);
      if (!response.ok) {
        results.push({
          sourceId,
          ok: false,
          status: 'failed',
          error:
            typeof payload === 'string'
              ? payload
              : payload?.detail || `http ${response.status}`,
        });
        continue;
      }

      results.push({
        sourceId,
        ok: true,
        status: String(payload?.status || 'completed'),
        runId: payload?.run_id ? String(payload.run_id) : undefined,
      });
    } catch (error) {
      results.push({
        sourceId,
        ok: false,
        status: 'failed',
        error: error instanceof Error ? error.message : 'unknown error',
      });
    }
  }

  return {
    requested: selectedSourceIds.length,
    succeeded: results.filter((item) => item.ok).length,
    failed: results.filter((item) => !item.ok).length,
    sourceIds: selectedSourceIds,
    results,
  };
}

export async function getHotBackendCollectRun({
  baseUrl,
  runId,
}: {
  baseUrl: string;
  runId: string;
}): Promise<HotBackendCollectRunDetail> {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  const response = await fetch(
    `${normalizedBaseUrl}/api/collect/runs/${encodeURIComponent(runId)}`,
    {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    }
  );

  if (!response.ok) {
    throw new Error(`hot backend run detail returned ${response.status}`);
  }

  const payload = await parseJsonResponse(response);
  return {
    run: payload?.run || null,
    events: Array.isArray(payload?.events) ? payload.events : [],
  };
}
