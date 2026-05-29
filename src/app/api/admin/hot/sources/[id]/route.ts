import { eq } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotSource } from '@/config/db/schema';
import { canAccessAdmin } from '@/core/rbac/permission';
import { respData, respErr } from '@/shared/lib/resp';
import { findHotSourceById, upsertHotSource } from '@/shared/models/hot_source';
import { getSignUser } from '@/shared/models/user';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const { id } = await params;
  const source = await findHotSourceById(id);
  if (!source) return respErr('source not found');

  return respData(source);
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const { id } = await params;
  const existing = await findHotSourceById(id);
  if (!existing) return respErr('source not found');

  const body = await req.json();
  const { title, adapterKind, description, baseUrl, configJson, enabled, sort } = body;

  if (adapterKind && !['rss-generic', 'mp-hot-snapshot'].includes(adapterKind)) {
    return respErr('invalid adapterKind');
  }

  if (configJson !== undefined) {
    try {
      JSON.parse(configJson);
    } catch {
      return respErr('configJson must be valid JSON');
    }
  }

  const result = await upsertHotSource({
    id,
    adapterKind: adapterKind ?? existing.adapterKind,
    title: title?.trim() ?? existing.title,
    description: description?.trim() ?? existing.description ?? null,
    enabled: enabled !== undefined ? Boolean(enabled) : existing.enabled,
    baseUrl: baseUrl?.trim() ?? existing.baseUrl ?? null,
    configJson: configJson ?? existing.configJson,
    sort: typeof sort === 'number' ? sort : existing.sort,
    deletedAt: null,
  });

  return respData(result);
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const { id } = await params;
  const existing = await findHotSourceById(id);
  if (!existing) return respErr('source not found');

  await db()
    .update(hotSource)
    .set({ deletedAt: new Date() })
    .where(eq(hotSource.id, id));

  return respData({ id });
}
