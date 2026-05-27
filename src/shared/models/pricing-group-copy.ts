import { and, eq } from 'drizzle-orm';

import { pricingGroupCopy } from '@/config/db/schema';
import { db } from '@/core/db';
import enPricing from '@/config/locale/messages/en/pages/pricing.json';
import zhPricing from '@/config/locale/messages/zh/pages/pricing.json';
import { getUuid } from '@/shared/lib/hash';
import { Pricing } from '@/shared/types/blocks/pricing';

export type PricingGroupCopy = typeof pricingGroupCopy.$inferSelect;
export type NewPricingGroupCopy = typeof pricingGroupCopy.$inferInsert;
export type UpdatePricingGroupCopy = Partial<
  Omit<NewPricingGroupCopy, 'id' | 'createdAt' | 'updatedAt' | 'locale' | 'groupName'>
>;

const PRICING_BY_LOCALE = {
  zh: zhPricing,
  en: enPricing,
} as const;

function getStaticGroups(locale: 'zh' | 'en') {
  const section = (PRICING_BY_LOCALE[locale] as {
    page: { sections: { pricing: Pricing } };
  }).page.sections.pricing;
  return section.groups || [];
}

export async function ensurePricingGroupCopiesSeeded() {
  const database = db();

  await database.transaction(async (tx: any) => {
    for (const locale of ['zh', 'en'] as const) {
      const groups = getStaticGroups(locale);

      for (const [index, group] of groups.entries()) {
        if (!group.name) {
          continue;
        }

        const [existing] = await tx
          .select()
          .from(pricingGroupCopy)
          .where(
            and(
              eq(pricingGroupCopy.locale, locale),
              eq(pricingGroupCopy.groupName, group.name)
            )
          )
          .limit(1);

        if (existing) {
          continue;
        }

        await tx.insert(pricingGroupCopy).values({
          id: getUuid(),
          locale,
          groupName: group.name,
          title: group.title || '',
          label: group.label || '',
          description: group.description || '',
          sort: index,
        });
      }
    }
  });
}

export async function getPricingGroupCopies({
  locale,
}: {
  locale: string;
}): Promise<PricingGroupCopy[]> {
  await ensurePricingGroupCopiesSeeded();

  return db()
    .select()
    .from(pricingGroupCopy)
    .where(eq(pricingGroupCopy.locale, locale));
}

export async function upsertPricingGroupCopy({
  locale,
  groupName,
  data,
}: {
  locale: string;
  groupName: string;
  data: UpdatePricingGroupCopy;
}) {
  await ensurePricingGroupCopiesSeeded();

  const [existing] = await db()
    .select()
    .from(pricingGroupCopy)
    .where(
      and(
        eq(pricingGroupCopy.locale, locale),
        eq(pricingGroupCopy.groupName, groupName)
      )
    )
    .limit(1);

  if (existing) {
    const [updated] = await db()
      .update(pricingGroupCopy)
      .set(data)
      .where(eq(pricingGroupCopy.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db()
    .insert(pricingGroupCopy)
    .values({
      id: getUuid(),
      locale,
      groupName,
      title: data.title || '',
      label: data.label || '',
      description: data.description || '',
      sort: data.sort || 0,
    })
    .returning();

  return created;
}
