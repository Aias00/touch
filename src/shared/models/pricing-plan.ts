import { and, count, desc, eq } from 'drizzle-orm';

import { pricingPlan } from '@/config/db/schema';
import { db } from '@/core/db';
import zhPricing from '@/config/locale/messages/zh/pages/pricing.json';
import { getUuid } from '@/shared/lib/hash';
import { Pricing, PricingItem } from '@/shared/types/blocks/pricing';

export type PricingPlan = typeof pricingPlan.$inferSelect;
export type NewPricingPlan = typeof pricingPlan.$inferInsert;
export type UpdatePricingPlan = Partial<
  Omit<NewPricingPlan, 'id' | 'createdAt' | 'updatedAt' | 'productId'>
>;

function getDefaultPricingItems(): PricingItem[] {
  const section = (zhPricing as { page: { sections: { pricing: Pricing } } }).page
    .sections.pricing;
  return section.items || [];
}

export function buildDefaultPricingPlanSeeds(): NewPricingPlan[] {
  return getDefaultPricingItems().map((item, index) => ({
    id: getUuid(),
    productId: item.product_id,
    groupName: item.group || 'one-time',
    interval: item.interval,
    currency: item.currency,
    amount: item.amount,
    originalAmount: parseCurrencyAmountToCents(item.original_price),
    creditsAmount: item.credits || 0,
    creditsValidDays: item.valid_days || 0,
    paymentProductId: item.payment_product_id || '',
    paymentProviders: JSON.stringify(item.payment_providers || []),
    isFeatured: item.is_featured || false,
    enabled: item.group !== 'yearly',
    archived: false,
    sort: index,
  }));
}

function parseCurrencyAmountToCents(price?: string): number | undefined {
  if (!price) {
    return undefined;
  }

  const normalized = price.replace(/[^\d.]/g, '');
  if (!normalized) {
    return undefined;
  }

  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value)) {
    return undefined;
  }

  return Math.round(value * 100);
}

export function buildNormalizedPricingPlanSeeds(): NewPricingPlan[] {
  return buildDefaultPricingPlanSeeds();
}

export async function ensurePricingPlansSeeded() {
  const existingCount = await getPricingPlansCount();
  if (existingCount > 0) {
    return;
  }

  const seeds = buildNormalizedPricingPlanSeeds();
  const database = db();

  await database.transaction(async (tx: any) => {
    for (const seed of seeds) {
      const [existing] = await tx
        .select()
        .from(pricingPlan)
        .where(eq(pricingPlan.productId, seed.productId))
        .limit(1);

      if (existing) {
        continue;
      }

      await tx.insert(pricingPlan).values(seed);
    }
  });
}

export async function addPricingPlan(data: NewPricingPlan) {
  const [result] = await db().insert(pricingPlan).values(data).returning();
  return result;
}

export async function updatePricingPlan(id: string, data: UpdatePricingPlan) {
  const [result] = await db()
    .update(pricingPlan)
    .set(data)
    .where(eq(pricingPlan.id, id))
    .returning();

  return result;
}

export async function archivePricingPlan(id: string) {
  const [result] = await db()
    .update(pricingPlan)
    .set({
      enabled: false,
      archived: true,
    })
    .where(eq(pricingPlan.id, id))
    .returning();

  return result;
}

export async function findPricingPlan({
  id,
  productId,
}: {
  id?: string;
  productId?: string;
}) {
  await ensurePricingPlansSeeded();

  const [result] = await db()
    .select()
    .from(pricingPlan)
    .where(
      and(
        id ? eq(pricingPlan.id, id) : undefined,
        productId ? eq(pricingPlan.productId, productId) : undefined,
        eq(pricingPlan.archived, false)
      )
    )
    .limit(1);

  return result;
}

export async function getPricingPlans({
  enabled,
  groupName,
  interval,
  archived,
  page = 1,
  limit = 50,
}: {
  enabled?: boolean;
  groupName?: string;
  interval?: string;
  archived?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<PricingPlan[]> {
  await ensurePricingPlansSeeded();

  return db()
    .select()
    .from(pricingPlan)
    .where(
      and(
        enabled === undefined ? undefined : eq(pricingPlan.enabled, enabled),
        groupName ? eq(pricingPlan.groupName, groupName) : undefined,
        interval ? eq(pricingPlan.interval, interval) : undefined,
        archived === undefined ? eq(pricingPlan.archived, false) : eq(pricingPlan.archived, archived)
      )
    )
    .orderBy(pricingPlan.sort, desc(pricingPlan.updatedAt))
    .limit(limit)
    .offset((page - 1) * limit);
}

export async function getPricingPlansCount({
  enabled,
  groupName,
  interval,
  archived,
}: {
  enabled?: boolean;
  groupName?: string;
  interval?: string;
  archived?: boolean;
} = {}): Promise<number> {
  const [result] = await db()
    .select({ count: count() })
    .from(pricingPlan)
    .where(
      and(
        enabled === undefined ? undefined : eq(pricingPlan.enabled, enabled),
        groupName ? eq(pricingPlan.groupName, groupName) : undefined,
        interval ? eq(pricingPlan.interval, interval) : undefined,
        archived === undefined ? eq(pricingPlan.archived, false) : eq(pricingPlan.archived, archived)
      )
    );

  return result?.count || 0;
}
