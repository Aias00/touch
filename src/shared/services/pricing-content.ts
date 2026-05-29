import enPricing from '@/config/locale/messages/en/pages/pricing.json';
import zhPricing from '@/config/locale/messages/zh/pages/pricing.json';
import {
  getPricingPlans,
  PricingPlan,
  findPricingPlan,
} from '@/shared/models/pricing-plan';
import {
  getPricingPlanLocales,
  PricingPlanLocale,
} from '@/shared/models/pricing-plan-locale';
import { getPricingGroupCopies } from '@/shared/models/pricing-group-copy';
import { getPricingSectionCopy } from '@/shared/models/pricing-section-copy';
import {
  Pricing,
  PricingCurrency,
  PricingItem,
} from '@/shared/types/blocks/pricing';

const PRICING_BY_LOCALE = {
  zh: zhPricing,
  en: enPricing,
} as const;

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getPricingSource(locale: string) {
  return PRICING_BY_LOCALE[locale === 'zh' ? 'zh' : 'en'];
}

export function getStaticPricingSection(locale: string): Pricing {
  const source = getPricingSource(locale);
  return deepClone(source.page.sections.pricing as Pricing);
}

export function getStaticPricingItem(
  locale: string,
  productId: string
): PricingItem | undefined {
  const section = getStaticPricingSection(locale);
  return section.items?.find((item) => item.product_id === productId);
}

function formatMoney(
  amountInCents: number,
  currency: string,
  locale: string
): string {
  const normalizedLocale = locale === 'zh' ? 'zh-CN' : 'en-US';
  const amount = amountInCents / 100;

  return new Intl.NumberFormat(normalizedLocale, {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

function getIntervalUnit(interval: PricingItem['interval'], locale: string) {
  if (interval === 'month') {
    return locale === 'zh' ? '/ 月' : '/ month';
  }
  if (interval === 'year') {
    return locale === 'zh' ? '/ 年' : '/ year';
  }
  return '';
}

function deserializeProviders(raw: string): string[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function deserializeFeatures(raw: string): string[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((item) => String(item).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function mergePricingItemWithPlan({
  item,
  plan,
  localeRow,
  locale,
}: {
  item: PricingItem;
  plan: PricingPlan;
  localeRow?: PricingPlanLocale | null;
  locale: string;
}): PricingItem {
  return {
    ...item,
    title: localeRow?.title || item.title,
    description: localeRow?.description || item.description,
    label: localeRow?.label || item.label,
    features_title: localeRow?.featuresTitle || item.features_title,
    features:
      (localeRow?.features && deserializeFeatures(localeRow.features)) ||
      item.features,
    tip: localeRow?.tip || item.tip,
    product_name: localeRow?.productName || item.product_name,
    plan_name: localeRow?.planName || item.plan_name,
    group: plan.groupName,
    interval: plan.interval as PricingItem['interval'],
    currency: plan.currency,
    amount: plan.amount,
    price: formatMoney(plan.amount, plan.currency, locale),
    original_price: plan.originalAmount
      ? formatMoney(plan.originalAmount, plan.currency, locale)
      : '',
    unit: getIntervalUnit(plan.interval as PricingItem['interval'], locale),
    credits: plan.creditsAmount,
    valid_days: plan.creditsValidDays,
    payment_product_id: plan.paymentProductId || '',
    payment_link: plan.paymentLink || '',
    payment_providers: deserializeProviders(plan.paymentProviders),
    is_featured: plan.isFeatured,
  };
}

export async function getPricingSectionForLocale(locale: string): Promise<Pricing> {
  const section = getStaticPricingSection(locale);
  const plans = await getPricingPlans({ enabled: true, limit: 100 });
  const localeRows = await getPricingPlanLocales({ locale });
  const groupRows = await getPricingGroupCopies({ locale });
  const sectionCopy = await getPricingSectionCopy(locale);
  const planMap = new Map(plans.map((plan) => [plan.productId, plan]));
  const localeMap = new Map(localeRows.map((row) => [row.planId, row]));
  const groupOrder = new Map(
    (section.groups || []).map((group, index) => [group.name, index])
  );
  const groupMap = new Map(groupRows.map((row) => [row.groupName, row]));

  if (sectionCopy?.title) {
    section.title = sectionCopy.title;
  }

  if (sectionCopy?.description) {
    section.description = sectionCopy.description;
  }

  section.groups = (section.groups || []).map((group) => {
    const override = group.name ? groupMap.get(group.name) : undefined;
    return override
      ? {
          ...group,
          title: override.title || group.title,
          label: override.label || group.label,
          description: override.description || group.description,
        }
      : group;
  });

  const mergedItems = (section.items || [])
    .map((item) => {
      const plan = planMap.get(item.product_id);
      if (!plan || !plan.enabled) {
        return null;
      }

      return mergePricingItemWithPlan({
        item,
        plan,
        localeRow: localeMap.get(plan.id),
        locale,
      });
    })
    .filter((item): item is PricingItem => Boolean(item))
    .sort((left, right) => {
      const leftPlan = planMap.get(left.product_id);
      const rightPlan = planMap.get(right.product_id);
      const leftGroupOrder = groupOrder.get(left.group) ?? 999;
      const rightGroupOrder = groupOrder.get(right.group) ?? 999;

      if (leftGroupOrder !== rightGroupOrder) {
        return leftGroupOrder - rightGroupOrder;
      }

      return (leftPlan?.sort || 0) - (rightPlan?.sort || 0);
    });

  const visibleGroups = new Set(
    mergedItems.map((item) => item.group).filter(Boolean)
  );

  section.groups = (section.groups || []).filter((group) =>
    group.name ? visibleGroups.has(group.name) : true
  );

  return {
    ...section,
    items: mergedItems,
  };
}

export async function findPricingItemForCheckout({
  locale,
  productId,
}: {
  locale: string;
  productId: string;
}): Promise<PricingItem | null> {
  const item = getStaticPricingItem(locale, productId);
  if (!item) {
    return null;
  }

  const plan = await findPricingPlan({ productId });
  if (!plan || !plan.enabled) {
    return null;
  }

  const localeRows = await getPricingPlanLocales({ planId: plan.id, locale });
  const localeRow = localeRows[0] || null;

  return mergePricingItemWithPlan({ item, plan, localeRow, locale });
}
