import { eq } from 'drizzle-orm';

import { db } from '@/core/db';
import { pricingPlan } from '@/config/db/schema';
import { canAccessAdmin } from '@/core/rbac/permission';
import { respData, respErr } from '@/shared/lib/resp';
import { findPricingPlan } from '@/shared/models/pricing-plan';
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
  const plan = await findPricingPlan({ id });
  if (!plan) return respErr('plan not found');

  const [updated] = await db()
    .update(pricingPlan)
    .set({ enabled: !plan.enabled, updatedAt: new Date() })
    .where(eq(pricingPlan.id, id))
    .returning();

  return respData(updated);
}
