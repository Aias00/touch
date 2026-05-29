import { canAccessAdmin } from '@/core/rbac/permission';
import { getUuid } from '@/shared/lib/hash';
import { respData, respErr } from '@/shared/lib/resp';
import { getHotSources, upsertHotSource } from '@/shared/models/hot_source';
import { getSignUser } from '@/shared/models/user';

export async function GET() {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const sources = await getHotSources();
  return respData(sources);
}

export async function POST(req: Request) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const body = await req.json();
  const { title, adapterKind, description, baseUrl, configJson, enabled, sort } = body;

  if (!title?.trim() || !adapterKind?.trim()) {
    return respErr('title and adapterKind are required');
  }

  if (!['rss-generic', 'mp-hot-snapshot'].includes(adapterKind)) {
    return respErr('invalid adapterKind');
  }

  let parsedConfig: Record<string, unknown> = {};
  if (configJson) {
    try {
      parsedConfig = JSON.parse(configJson);
    } catch {
      return respErr('configJson must be valid JSON');
    }
  }

  const id = getUuid();
  const result = await upsertHotSource({
    id,
    adapterKind,
    title: title.trim(),
    description: description?.trim() ?? null,
    enabled: enabled !== false,
    baseUrl: baseUrl?.trim() ?? null,
    configJson: JSON.stringify(parsedConfig),
    sort: typeof sort === 'number' ? sort : 0,
    deletedAt: null,
  });

  return respData(result);
}
