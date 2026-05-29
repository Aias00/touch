import { canAccessAdmin } from '@/core/rbac/permission';
import { respData, respErr } from '@/shared/lib/resp';
import { getHotSources, type HotSource } from '@/shared/models/hot_source';
import { executeCollect } from '@/shared/services/hot-collector/pipeline';
import { getSignUser } from '@/shared/models/user';

export async function POST(req: Request) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const body = await req.json().catch(() => ({}));
  const sourceIds: string[] | undefined = Array.isArray(body?.sourceIds) ? body.sourceIds : undefined;
  const limit = typeof body?.limit === 'number' ? body.limit : 30;

  const allSources = await getHotSources();
  const targets = allSources.filter(
    (s: HotSource) =>
      s.enabled &&
      (s.adapterKind === 'rss-generic' || s.adapterKind === 'mp-hot-snapshot') &&
      (!sourceIds || sourceIds.includes(s.id))
  );

  if (targets.length === 0) {
    return respErr('no enabled collector sources found');
  }

  const results: Array<{ sourceId: string; ok: boolean; summary?: unknown; error?: string }> = [];

  for (const source of targets) {
    try {
      const summary = await executeCollect(source.id, { limit, triggerType: 'manual' });
      results.push({ sourceId: source.id, ok: true, summary });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({ sourceId: source.id, ok: false, error: message });
    }
  }

  return respData({
    requested: results.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  });
}
