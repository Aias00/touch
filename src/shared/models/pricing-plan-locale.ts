import { and, count, eq } from 'drizzle-orm';

import { pricingPlan, pricingPlanLocale } from '@/config/db/schema';
import { db } from '@/core/db';
import enPricing from '@/config/locale/messages/en/pages/pricing.json';
import zhPricing from '@/config/locale/messages/zh/pages/pricing.json';
import { getUuid } from '@/shared/lib/hash';
import { Pricing, PricingItem } from '@/shared/types/blocks/pricing';

import { ensurePricingPlansSeeded, getPricingPlans } from './pricing-plan';

export type PricingPlanLocale = typeof pricingPlanLocale.$inferSelect;
export type NewPricingPlanLocale = typeof pricingPlanLocale.$inferInsert;
export type UpdatePricingPlanLocale = Partial<
  Omit<NewPricingPlanLocale, 'id' | 'createdAt' | 'updatedAt' | 'planId' | 'locale'>
>;

const LOCALE_PRICING = {
  zh: zhPricing,
  en: enPricing,
} as const;

function getLocalePricingItems(locale: 'zh' | 'en'): PricingItem[] {
  const section = (LOCALE_PRICING[locale] as {
    page: { sections: { pricing: Pricing } };
  }).page.sections.pricing;
  return section.items || [];
}

function normalizeString(value?: string) {
  return value?.trim() || '';
}

function normalizeFeatures(value?: string[]) {
  return JSON.stringify((value || []).map((item) => item.trim()).filter(Boolean));
}

export async function ensurePricingPlanLocalesSeeded() {
  await ensurePricingPlansSeeded();

  const plans = await getPricingPlans({ limit: 100 });
  const planMap = new Map(plans.map((plan) => [plan.productId, plan]));
  const database = db();

  await database.transaction(async (tx: any) => {
    for (const locale of ['zh', 'en'] as const) {
      const items = getLocalePricingItems(locale);

      for (const item of items) {
        const plan = planMap.get(item.product_id);
        if (!plan) {
          continue;
        }

        const [existing] = await tx
          .select()
          .from(pricingPlanLocale)
          .where(
            and(
              eq(pricingPlanLocale.planId, plan.id),
              eq(pricingPlanLocale.locale, locale)
            )
          )
          .limit(1);

        if (existing) {
          continue;
        }

        await tx.insert(pricingPlanLocale).values({
          id: getUuid(),
          planId: plan.id,
          locale,
          title: normalizeString(item.title),
          description: normalizeString(item.description),
          label: normalizeString(item.label),
          featuresTitle: normalizeString(item.features_title),
          features: normalizeFeatures(item.features),
          tip: normalizeString(item.tip),
          productName: normalizeString(item.product_name),
          planName: normalizeString(item.plan_name),
        });
      }
    }
  });
}

export async function getPricingPlanLocales({
  planId,
  locale,
}: {
  planId?: string;
  locale?: string;
} = {}): Promise<PricingPlanLocale[]> {
  await ensurePricingPlanLocalesSeeded();

  return db()
    .select()
    .from(pricingPlanLocale)
    .where(
      and(
        planId ? eq(pricingPlanLocale.planId, planId) : undefined,
        locale ? eq(pricingPlanLocale.locale, locale) : undefined
      )
    );
}

export async function getPricingPlanLocalesCount() {
  const [result] = await db()
    .select({ count: count() })
    .from(pricingPlanLocale);
  return result?.count || 0;
}

export async function findPricingPlanLocale({
  planId,
  locale,
}: {
  planId: string;
  locale: string;
}): Promise<PricingPlanLocale | undefined> {
  await ensurePricingPlanLocalesSeeded();

  const [result] = await db()
    .select()
    .from(pricingPlanLocale)
    .where(
      and(
        eq(pricingPlanLocale.planId, planId),
        eq(pricingPlanLocale.locale, locale)
      )
    )
    .limit(1);

  return result;
}

export async function upsertPricingPlanLocale({
  planId,
  locale,
  data,
}: {
  planId: string;
  locale: string;
  data: UpdatePricingPlanLocale;
}) {
  const existing = await findPricingPlanLocale({ planId, locale });

  if (existing) {
    const [updated] = await db()
      .update(pricingPlanLocale)
      .set(data)
      .where(eq(pricingPlanLocale.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db()
    .insert(pricingPlanLocale)
    .values({
      id: getUuid(),
      planId,
      locale,
      title: data.title || '',
      description: data.description || '',
      label: data.label || '',
      featuresTitle: data.featuresTitle || '',
      features: data.features || '[]',
      tip: data.tip || '',
      productName: data.productName || '',
      planName: data.planName || '',
    })
    .returning();

  return created;
}
