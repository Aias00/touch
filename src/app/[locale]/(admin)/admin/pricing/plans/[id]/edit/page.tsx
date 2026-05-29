import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAnyPermission, PERMISSIONS } from '@/core/rbac';
import { Empty } from '@/shared/blocks/common';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { FormCard } from '@/shared/blocks/form';
import {
  findPricingPlan,
  updatePricingPlan,
  type UpdatePricingPlan,
} from '@/shared/models/pricing-plan';
import {
  findPricingPlanLocale,
  upsertPricingPlanLocale,
} from '@/shared/models/pricing-plan-locale';
import { Crumb } from '@/shared/types/blocks/common';
import { Form } from '@/shared/types/blocks/form';
import { getStaticPricingItem } from '@/shared/services/pricing-content';
import { ensurePricingPermissionsSeeded } from '@/shared/services/pricing-permissions';

export default async function PricingPlanEditPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await ensurePricingPermissionsSeeded();

  await requireAnyPermission({
    codes: [PERMISSIONS.PRICING_WRITE, PERMISSIONS.SETTINGS_WRITE],
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const t = await getTranslations('admin.pricing');
  const plan = await findPricingPlan({ id });

  if (!plan) {
    return <Empty message={t('edit.messages.not_found')} />;
  }

  const localized = getStaticPricingItem(locale, plan.productId);
  const zhLocale = await findPricingPlanLocale({ planId: plan.id, locale: 'zh' });
  const enLocale = await findPricingPlanLocale({ planId: plan.id, locale: 'en' });

  const crumbs: Crumb[] = [
    { title: t('edit.crumbs.admin'), url: '/admin' },
    { title: t('edit.crumbs.pricing'), url: '/admin/pricing/plans' },
    { title: t('edit.crumbs.edit'), is_active: true },
  ];

  const form: Form = {
    fields: [
      {
        name: 'productId',
        title: t('fields.product_id'),
        type: 'text',
        tip: t('tips.product_id'),
        attributes: { readOnly: true },
        validation: { required: true },
      },
      {
        name: 'groupName',
        title: t('fields.group'),
        type: 'select',
        options: [
          { title: t('options.group.one-time'), value: 'one-time' },
          { title: t('options.group.monthly'), value: 'monthly' },
          { title: t('options.group.yearly'), value: 'yearly' },
        ],
        validation: { required: true },
      },
      {
        name: 'interval',
        title: t('fields.interval'),
        type: 'select',
        options: [
          { title: t('options.interval.one-time'), value: 'one-time' },
          { title: t('options.interval.month'), value: 'month' },
          { title: t('options.interval.year'), value: 'year' },
        ],
        validation: { required: true },
      },
      {
        name: 'currency',
        title: t('fields.currency'),
        type: 'text',
        validation: { required: true },
      },
      {
        name: 'amountYuan',
        title: t('fields.amount_yuan'),
        type: 'number',
        validation: { required: true, min: 0 },
      },
      {
        name: 'originalAmountYuan',
        title: t('fields.original_amount_yuan'),
        type: 'number',
        validation: { min: 0 },
      },
      {
        name: 'creditsAmount',
        title: t('fields.credits'),
        type: 'number',
        validation: { required: true, min: 0 },
      },
      {
        name: 'creditsValidDays',
        title: t('fields.valid_days'),
        type: 'number',
        validation: { required: true, min: 0 },
      },
      {
        name: 'paymentProviders',
        title: t('fields.providers'),
        type: 'checkbox',
        tip: t('tips.payment_providers'),
        options: [
          { title: t('options.providers.stripe'), value: 'stripe' },
          { title: t('options.providers.creem'), value: 'creem' },
          { title: t('options.providers.paypal'), value: 'paypal' },
        ],
      },
      {
        name: 'paymentLink',
        title: t('fields.payment_link'),
        type: 'text',
        tip: t('tips.payment_link'),
      },
      {
        name: 'paymentProductId',
        title: t('fields.payment_product_id'),
        type: 'text',
        tip: t('tips.payment_product_id'),
      },
      {
        name: 'isFeatured',
        title: t('fields.featured'),
        type: 'switch',
      },
      {
        name: 'enabled',
        title: t('fields.enabled'),
        type: 'switch',
      },
      {
        name: 'sort',
        title: t('fields.sort'),
        type: 'number',
        validation: { required: true, min: 0 },
      },
      {
        name: 'zhTitle',
        title: t('fields.zh_title'),
        type: 'text',
      },
      {
        name: 'zhLabel',
        title: t('fields.zh_label'),
        type: 'text',
      },
      {
        name: 'zhDescription',
        title: t('fields.zh_description'),
        type: 'textarea',
        attributes: { rows: 4 },
      },
      {
        name: 'zhFeaturesTitle',
        title: t('fields.zh_features_title'),
        type: 'text',
      },
      {
        name: 'zhFeaturesText',
        title: t('fields.zh_features_text'),
        type: 'textarea',
        attributes: { rows: 6 },
      },
      {
        name: 'zhTip',
        title: t('fields.zh_tip'),
        type: 'textarea',
        attributes: { rows: 3 },
      },
      {
        name: 'zhProductName',
        title: t('fields.zh_product_name'),
        type: 'text',
      },
      {
        name: 'zhPlanName',
        title: t('fields.zh_plan_name'),
        type: 'text',
      },
      {
        name: 'enTitle',
        title: t('fields.en_title'),
        type: 'text',
      },
      {
        name: 'enLabel',
        title: t('fields.en_label'),
        type: 'text',
      },
      {
        name: 'enDescription',
        title: t('fields.en_description'),
        type: 'textarea',
        attributes: { rows: 4 },
      },
      {
        name: 'enFeaturesTitle',
        title: t('fields.en_features_title'),
        type: 'text',
      },
      {
        name: 'enFeaturesText',
        title: t('fields.en_features_text'),
        type: 'textarea',
        attributes: { rows: 6 },
      },
      {
        name: 'enTip',
        title: t('fields.en_tip'),
        type: 'textarea',
        attributes: { rows: 3 },
      },
      {
        name: 'enProductName',
        title: t('fields.en_product_name'),
        type: 'text',
      },
      {
        name: 'enPlanName',
        title: t('fields.en_plan_name'),
        type: 'text',
      },
    ],
    data: {
      ...plan,
      amountYuan: (plan.amount / 100).toString(),
      originalAmountYuan: plan.originalAmount
        ? (plan.originalAmount / 100).toString()
        : '',
      paymentProviders: plan.paymentProviders || '[]',
      zhTitle: zhLocale?.title || '',
      zhLabel: zhLocale?.label || '',
      zhDescription: zhLocale?.description || '',
      zhFeaturesTitle: zhLocale?.featuresTitle || '',
      zhFeaturesText: (() => {
        try {
          const parsed = JSON.parse(zhLocale?.features || '[]');
          return Array.isArray(parsed) ? parsed.join('\n') : '';
        } catch {
          return '';
        }
      })(),
      zhTip: zhLocale?.tip || '',
      zhProductName: zhLocale?.productName || '',
      zhPlanName: zhLocale?.planName || '',
      enTitle: enLocale?.title || '',
      enLabel: enLocale?.label || '',
      enDescription: enLocale?.description || '',
      enFeaturesTitle: enLocale?.featuresTitle || '',
      enFeaturesText: (() => {
        try {
          const parsed = JSON.parse(enLocale?.features || '[]');
          return Array.isArray(parsed) ? parsed.join('\n') : '';
        } catch {
          return '';
        }
      })(),
      enTip: enLocale?.tip || '',
      enProductName: enLocale?.productName || '',
      enPlanName: enLocale?.planName || '',
    },
    passby: { planId: plan.id },
    submit: {
      button: {
        title: t('edit.buttons.submit'),
      },
      handler: async (data, passby) => {
        'use server';

        const amountYuan = Number.parseFloat((data.get('amountYuan') as string) || '0');
        const originalAmountYuan = Number.parseFloat(
          (data.get('originalAmountYuan') as string) || '0'
        );
        const providersRaw = (data.get('paymentProviders') as string) || '[]';

        let providers: string[] = [];
        try {
          const parsed = JSON.parse(providersRaw);
          if (Array.isArray(parsed)) {
            providers = parsed;
          }
        } catch {
          providers = [];
        }

        const update: UpdatePricingPlan = {
          groupName: (data.get('groupName') as string) || 'one-time',
          interval: (data.get('interval') as string) || 'one-time',
          currency: ((data.get('currency') as string) || 'CNY').trim().toUpperCase(),
          amount: Math.round(amountYuan * 100),
          originalAmount: originalAmountYuan > 0 ? Math.round(originalAmountYuan * 100) : null,
          creditsAmount: Number.parseInt((data.get('creditsAmount') as string) || '0', 10) || 0,
          creditsValidDays:
            Number.parseInt((data.get('creditsValidDays') as string) || '0', 10) || 0,
          paymentProductId: (data.get('paymentProductId') as string) || '',
          paymentLink: (data.get('paymentLink') as string) || '',
          paymentProviders: JSON.stringify(providers),
          isFeatured: (data.get('isFeatured') as string) === 'true',
          enabled: (data.get('enabled') as string) === 'true',
          sort: Number.parseInt((data.get('sort') as string) || '0', 10) || 0,
        };

        await updatePricingPlan(passby.planId, update);
        await upsertPricingPlanLocale({
          planId: passby.planId,
          locale: 'zh',
          data: {
            title: (data.get('zhTitle') as string) || '',
            label: (data.get('zhLabel') as string) || '',
            description: (data.get('zhDescription') as string) || '',
            featuresTitle: (data.get('zhFeaturesTitle') as string) || '',
            features: JSON.stringify(
              ((data.get('zhFeaturesText') as string) || '')
                .split('\n')
                .map((item) => item.trim())
                .filter(Boolean)
            ),
            tip: (data.get('zhTip') as string) || '',
            productName: (data.get('zhProductName') as string) || '',
            planName: (data.get('zhPlanName') as string) || '',
          },
        });
        await upsertPricingPlanLocale({
          planId: passby.planId,
          locale: 'en',
          data: {
            title: (data.get('enTitle') as string) || '',
            label: (data.get('enLabel') as string) || '',
            description: (data.get('enDescription') as string) || '',
            featuresTitle: (data.get('enFeaturesTitle') as string) || '',
            features: JSON.stringify(
              ((data.get('enFeaturesText') as string) || '')
                .split('\n')
                .map((item) => item.trim())
                .filter(Boolean)
            ),
            tip: (data.get('enTip') as string) || '',
            productName: (data.get('enProductName') as string) || '',
            planName: (data.get('enPlanName') as string) || '',
          },
        });

        return {
          status: 'success',
          message: 'pricing plan updated',
          redirect_url: '/admin/pricing/plans',
        };
      },
    },
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={t('edit.title')}
          description={`${t('edit.description')}${localized?.title ? ` ${t('edit.current_copy', { title: localized.title })}` : ''}`}
        />
        <FormCard form={form} className="md:max-w-2xl" />
      </Main>
    </>
  );
}
