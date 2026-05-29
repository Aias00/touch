import { eq } from 'drizzle-orm';

import { db } from '@/core/db';
import { hotSource } from '@/config/db/schema';
import { canAccessAdmin } from '@/core/rbac/permission';
import { respData, respErr } from '@/shared/lib/resp';
import { findHotSourceById } from '@/shared/models/hot_source';
import { getSignUser } from '@/shared/models/user';

export async function PATCH(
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

  const [updated] = await db()
    .update(hotSource)
    .set({ enabled: !source.enabled, updatedAt: new Date() })
    .where(eq(hotSource.id, id))
    .returning();

  return respData(updated);
}
