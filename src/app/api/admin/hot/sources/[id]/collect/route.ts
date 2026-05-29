import { canAccessAdmin } from '@/core/rbac/permission';
import { respData, respErr } from '@/shared/lib/resp';
import { findHotSourceById } from '@/shared/models/hot_source';
import { executeCollect } from '@/shared/services/hot-collector/pipeline';
import { getSignUser } from '@/shared/models/user';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSignUser();
  if (!user || !(await canAccessAdmin(user.id))) {
    return respErr('no permission');
  }

  const { id } = await params;
  const source = await findHotSourceById(id);
  if (!source) return respErr('source not found');
  if (!source.enabled) return respErr('source is disabled');

  const body = await req.json().catch(() => ({}));
  const limit = typeof body?.limit === 'number' ? body.limit : 30;

  try {
    const summary = await executeCollect(id, { limit, triggerType: 'manual' });
    return respData(summary);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return respErr(message);
  }
}
