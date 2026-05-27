import { eq } from 'drizzle-orm';

import { pricingSectionCopy } from '@/config/db/schema';
import { db } from '@/core/db';
import enPricing from '@/config/locale/messages/en/pages/pricing.json';
import zhPricing from '@/config/locale/messages/zh/pages/pricing.json';
import { getUuid } from '@/shared/lib/hash';
import { Pricing } from '@/shared/types/blocks/pricing';

export type PricingSectionCopy = typeof pricingSectionCopy.$inferSelect;
export type NewPricingSectionCopy = typeof pricingSectionCopy.$inferInsert;
export type UpdatePricingSectionCopy = Partial<
  Omit<NewPricingSectionCopy, 'id' | 'createdAt' | 'updatedAt' | 'locale'>
>;

const PRICING_BY_LOCALE = {
  zh: zhPricing,
  en: enPricing,
} as const;

function getStaticSection(locale: 'zh' | 'en') {
  return (PRICING_BY_LOCALE[locale] as {
    page: { sections: { pricing: Pricing } };
  }).page.sections.pricing;
}

export async function ensurePricingSectionCopiesSeeded() {
  const database = db();

  await database.transaction(async (tx: any) => {
    for (const locale of ['zh', 'en'] as const) {
      const section = getStaticSection(locale);

      const [existing] = await tx
        .select()
        .from(pricingSectionCopy)
        .where(eq(pricingSectionCopy.locale, locale))
        .limit(1);

      if (existing) {
        continue;
      }

      await tx.insert(pricingSectionCopy).values({
        id: getUuid(),
        locale,
        title: section.title || '',
        description: section.description || '',
      });
    }
  });
}

export async function getPricingSectionCopy(locale: string) {
  await ensurePricingSectionCopiesSeeded();

  const [result] = await db()
    .select()
    .from(pricingSectionCopy)
    .where(eq(pricingSectionCopy.locale, locale))
    .limit(1);

  return result;
}

export async function upsertPricingSectionCopy({
  locale,
  data,
}: {
  locale: string;
  data: UpdatePricingSectionCopy;
}) {
  await ensurePricingSectionCopiesSeeded();

  const [existing] = await db()
    .select()
    .from(pricingSectionCopy)
    .where(eq(pricingSectionCopy.locale, locale))
    .limit(1);

  if (existing) {
    const [updated] = await db()
      .update(pricingSectionCopy)
      .set(data)
      .where(eq(pricingSectionCopy.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db()
    .insert(pricingSectionCopy)
    .values({
      id: getUuid(),
      locale,
      title: data.title || '',
      description: data.description || '',
    })
    .returning();

  return created;
}
