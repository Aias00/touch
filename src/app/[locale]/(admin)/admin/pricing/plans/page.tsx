import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAnyPermission, PERMISSIONS } from '@/core/rbac';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { FormCard } from '@/shared/blocks/form';
import { TableCard } from '@/shared/blocks/table';
import { Crumb, Filter } from '@/shared/types/blocks/common';
import { Form } from '@/shared/types/blocks/form';
import { Table } from '@/shared/types/blocks/table';
import { getPricingPlans } from '@/shared/models/pricing-plan';
import { getStaticPricingItem } from '@/shared/services/pricing-content';
import { getPricingPlanLocales } from '@/shared/models/pricing-plan-locale';
import { ensurePricingPermissionsSeeded } from '@/shared/services/pricing-permissions';
import { ToggleButton } from '@/shared/blocks/pricing/toggle-button';
import {
  getPricingGroupCopies,
  upsertPricingGroupCopy,
} from '@/shared/models/pricing-group-copy';
import {
  getPricingSectionCopy,
  upsertPricingSectionCopy,
} from '@/shared/models/pricing-section-copy';

function formatAmount(amount: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount / 100);
}

export default async function PricingPlansPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    view?: 'active' | 'archived';
    group?: 'one-time' | 'monthly' | 'yearly';
    enabled?: 'enabled' | 'disabled';
    localeStatus?: 'complete' | 'missing_zh' | 'missing_en' | 'missing_both';
  }>;
}) {
  const { locale } = await params;
  const {
    view = 'active',
    group,
    enabled,
    localeStatus,
  } = await searchParams;
  setRequestLocale(locale);
  await ensurePricingPermissionsSeeded();

  await requireAnyPermission({
    codes: [PERMISSIONS.PRICING_READ, PERMISSIONS.SETTINGS_READ],
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const t = await getTranslations('admin.pricing');
  const zhSection = await getPricingSectionCopy('zh');
  const enSection = await getPricingSectionCopy('en');
  const zhGroups = await getPricingGroupCopies({ locale: 'zh' });
  const enGroups = await getPricingGroupCopies({ locale: 'en' });
  const zhGroupMap = new Map(zhGroups.map((row) => [row.groupName, row]));
  const enGroupMap = new Map(enGroups.map((row) => [row.groupName, row]));

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.pricing'), is_active: true },
  ];

  const plans = await getPricingPlans({
    limit: 100,
    enabled:
      enabled === 'enabled'
        ? true
        : enabled === 'disabled'
          ? false
          : undefined,
    groupName: group,
    archived: view === 'archived',
  });
  const locales = await getPricingPlanLocales();
  const localeMap = new Map<string, Set<string>>();
  for (const row of locales) {
    const existing = localeMap.get(row.planId) || new Set<string>();
    const hasCoreCopy =
      Boolean(row.title?.trim()) &&
      Boolean(row.description?.trim()) &&
      Boolean(row.featuresTitle?.trim()) &&
      row.features !== '[]';
    if (hasCoreCopy) {
      existing.add(row.locale);
    }
    localeMap.set(row.planId, existing);
  }
  const rows = plans.map((plan) => {
    const localized = getStaticPricingItem(locale, plan.productId);
    const providers = (() => {
      try {
        const parsed = JSON.parse(plan.paymentProviders || '[]');
        return Array.isArray(parsed) && parsed.length > 0
          ? parsed.join(', ')
          : '-';
      } catch {
        return '-';
      }
    })();

    const localesForPlan = localeMap.get(plan.id) || new Set<string>();
    let localeStatus = t('options.locale_status.complete');
    if (!localesForPlan.has('zh') && !localesForPlan.has('en')) {
      localeStatus = t('options.locale_status.missing_both');
    } else if (!localesForPlan.has('zh')) {
      localeStatus = t('options.locale_status.missing_zh');
    } else if (!localesForPlan.has('en')) {
      localeStatus = t('options.locale_status.missing_en');
    }

    return {
      ...plan,
      title: localized?.title || plan.productId,
      amountDisplay: formatAmount(plan.amount, plan.currency, locale),
      originalAmountDisplay: plan.originalAmount
        ? formatAmount(plan.originalAmount, plan.currency, locale)
        : '-',
      creditsDisplay: `${plan.creditsAmount}`,
      validDaysDisplay: `${plan.creditsValidDays}`,
      groupDisplay: t(`options.group.${plan.groupName}` as any),
      intervalDisplay: t(`options.interval.${plan.interval}` as any),
      providersDisplay: providers,
      featuredDisplay: plan.isFeatured
        ? t('options.featured.yes')
        : t('options.featured.no'),
      enabledDisplay: plan.enabled
        ? t('options.status.enabled')
        : t('options.status.disabled'),
      localeStatus,
    };
  }).filter((plan) => {
    if (!localeStatus) {
      return true;
    }
    return plan.localeStatus === t(`options.locale_status.${localeStatus}` as any);
  });

  const tabs = [
    {
      name: 'active',
      title: t('list.views.active'),
      url: '/admin/pricing/plans',
      is_active: view !== 'archived',
    },
    {
      name: 'archived',
      title: t('list.views.archived'),
      url: '/admin/pricing/plans?view=archived',
      is_active: view === 'archived',
    },
  ];

  const filters: Filter[] = [
    {
      name: 'group',
      title: t('fields.group'),
      value: group,
      options: [
        { value: 'one-time', label: t('options.group.one-time') },
        { value: 'monthly', label: t('options.group.monthly') },
        { value: 'yearly', label: t('options.group.yearly') },
      ],
    },
    {
      name: 'enabled',
      title: t('fields.enabled'),
      value: enabled,
      options: [
        { value: 'enabled', label: t('options.status.enabled') },
        { value: 'disabled', label: t('options.status.disabled') },
      ],
    },
    {
      name: 'localeStatus',
      title: t('fields.locale_status'),
      value: localeStatus,
      options: [
        { value: 'complete', label: t('options.locale_status.complete') },
        { value: 'missing_zh', label: t('options.locale_status.missing_zh') },
        { value: 'missing_en', label: t('options.locale_status.missing_en') },
        { value: 'missing_both', label: t('options.locale_status.missing_both') },
      ],
    },
  ];

  const copyForm: Form = {
    fields: [
      {
        name: 'sectionTitleZh',
        title: t('copy.fields.section_title_zh'),
        type: 'text',
      },
      {
        name: 'sectionDescriptionZh',
        title: t('copy.fields.section_description_zh'),
        type: 'textarea',
        attributes: { rows: 4 },
      },
      {
        name: 'groupOneTimeTitleZh',
        title: t('copy.fields.group_one_time_title_zh'),
        type: 'text',
      },
      {
        name: 'groupMonthlyTitleZh',
        title: t('copy.fields.group_monthly_title_zh'),
        type: 'text',
      },
      {
        name: 'groupMonthlyLabelZh',
        title: t('copy.fields.group_monthly_label_zh'),
        type: 'text',
      },
      {
        name: 'groupYearlyTitleZh',
        title: t('copy.fields.group_yearly_title_zh'),
        type: 'text',
      },
      {
        name: 'sectionTitleEn',
        title: t('copy.fields.section_title_en'),
        type: 'text',
      },
      {
        name: 'sectionDescriptionEn',
        title: t('copy.fields.section_description_en'),
        type: 'textarea',
        attributes: { rows: 4 },
      },
      {
        name: 'groupOneTimeTitleEn',
        title: t('copy.fields.group_one_time_title_en'),
        type: 'text',
      },
      {
        name: 'groupMonthlyTitleEn',
        title: t('copy.fields.group_monthly_title_en'),
        type: 'text',
      },
      {
        name: 'groupMonthlyLabelEn',
        title: t('copy.fields.group_monthly_label_en'),
        type: 'text',
      },
      {
        name: 'groupYearlyTitleEn',
        title: t('copy.fields.group_yearly_title_en'),
        type: 'text',
      },
    ],
    data: {
      sectionTitleZh: zhSection?.title || '',
      sectionDescriptionZh: zhSection?.description || '',
      groupOneTimeTitleZh: zhGroupMap.get('one-time')?.title || '',
      groupMonthlyTitleZh: zhGroupMap.get('monthly')?.title || '',
      groupMonthlyLabelZh: zhGroupMap.get('monthly')?.label || '',
      groupYearlyTitleZh: zhGroupMap.get('yearly')?.title || '',
      sectionTitleEn: enSection?.title || '',
      sectionDescriptionEn: enSection?.description || '',
      groupOneTimeTitleEn: enGroupMap.get('one-time')?.title || '',
      groupMonthlyTitleEn: enGroupMap.get('monthly')?.title || '',
      groupMonthlyLabelEn: enGroupMap.get('monthly')?.label || '',
      groupYearlyTitleEn: enGroupMap.get('yearly')?.title || '',
    },
    submit: {
      button: {
        title: t('copy.buttons.submit'),
      },
      handler: async (data) => {
        'use server';

        const groupsZh = {
          'one-time': {
            title: (data.get('groupOneTimeTitleZh') as string) || '',
          },
          monthly: {
            title: (data.get('groupMonthlyTitleZh') as string) || '',
            label: (data.get('groupMonthlyLabelZh') as string) || '',
          },
          yearly: {
            title: (data.get('groupYearlyTitleZh') as string) || '',
          },
        };

        const groupsEn = {
          'one-time': {
            title: (data.get('groupOneTimeTitleEn') as string) || '',
          },
          monthly: {
            title: (data.get('groupMonthlyTitleEn') as string) || '',
            label: (data.get('groupMonthlyLabelEn') as string) || '',
          },
          yearly: {
            title: (data.get('groupYearlyTitleEn') as string) || '',
          },
        };

        await upsertPricingSectionCopy({
          locale: 'zh',
          data: {
            title: (data.get('sectionTitleZh') as string) || '',
            description: (data.get('sectionDescriptionZh') as string) || '',
          },
        });
        await upsertPricingSectionCopy({
          locale: 'en',
          data: {
            title: (data.get('sectionTitleEn') as string) || '',
            description: (data.get('sectionDescriptionEn') as string) || '',
          },
        });

        await upsertPricingGroupCopy({
          locale: 'zh',
          groupName: 'one-time',
          data: { title: groupsZh['one-time'].title || '', label: '', sort: 0 },
        });
        await upsertPricingGroupCopy({
          locale: 'zh',
          groupName: 'monthly',
          data: {
            title: groupsZh.monthly.title || '',
            label: groupsZh.monthly.label || '',
            sort: 1,
          },
        });
        await upsertPricingGroupCopy({
          locale: 'zh',
          groupName: 'yearly',
          data: { title: groupsZh.yearly.title || '', label: '', sort: 2 },
        });
        await upsertPricingGroupCopy({
          locale: 'en',
          groupName: 'one-time',
          data: { title: groupsEn['one-time'].title || '', label: '', sort: 0 },
        });
        await upsertPricingGroupCopy({
          locale: 'en',
          groupName: 'monthly',
          data: {
            title: groupsEn.monthly.title || '',
            label: groupsEn.monthly.label || '',
            sort: 1,
          },
        });
        await upsertPricingGroupCopy({
          locale: 'en',
          groupName: 'yearly',
          data: { title: groupsEn.yearly.title || '', label: '', sort: 2 },
        });

        return {
          status: 'success',
          message: 'pricing page copy updated',
        };
      },
    },
  };

  const table: Table = {
    columns: [
      { name: 'productId', title: t('fields.product_id'), type: 'copy' },
      { name: 'title', title: t('fields.title') },
      { name: 'groupDisplay', title: t('fields.group'), type: 'label' },
      { name: 'intervalDisplay', title: t('fields.interval'), type: 'label' },
      { name: 'amountDisplay', title: t('fields.amount') },
      { name: 'originalAmountDisplay', title: t('fields.original_amount') },
      { name: 'creditsDisplay', title: t('fields.credits') },
      { name: 'validDaysDisplay', title: t('fields.valid_days') },
      { name: 'providersDisplay', title: t('fields.providers') },
      { name: 'featuredDisplay', title: t('fields.featured'), type: 'label' },
      {
        name: 'enabled',
        title: t('fields.enabled'),
        callback: (item: any) => (
          <ToggleButton planId={item.id} enabled={item.enabled} />
        ),
      },
      { name: 'localeStatus', title: t('fields.locale_status'), type: 'label' },
      { name: 'sort', title: t('fields.sort') },
      { name: 'updatedAt', title: t('fields.updated_at'), type: 'time' },
      {
        name: 'action',
        title: '',
        type: 'dropdown',
        callback: (item: any) => [
          {
            id: 'delete',
            title: t('list.buttons.delete'),
            icon: 'RiDeleteBinLine',
            url: `/admin/pricing/plans/${item.id}/delete`,
          },
          {
            id: 'edit',
            title: t('list.buttons.edit'),
            icon: 'RiEditLine',
            url: `/admin/pricing/plans/${item.id}/edit`,
          },
        ],
      },
    ],
    data: rows,
    emptyMessage: t('list.empty_message'),
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={t('list.title')}
          description={t('list.description')}
          tabs={tabs}
          filters={filters}
          actions={[
            {
              id: 'add',
              title: t('list.buttons.add'),
              icon: 'RiAddLine',
              url: '/admin/pricing/plans/add',
            },
          ]}
        />
        <FormCard
          title={t('copy.title')}
          description={t('copy.description')}
          form={copyForm}
          className="mb-8 md:max-w-3xl"
        />
        <TableCard table={table} />
      </Main>
    </>
  );
}
