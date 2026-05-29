import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAnyPermission, PERMISSIONS } from '@/core/rbac';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { FormCard } from '@/shared/blocks/form';
import { getUuid } from '@/shared/lib/hash';
import {
  addPricingPlan,
  findPricingPlan,
  type NewPricingPlan,
} from '@/shared/models/pricing-plan';
import { upsertPricingPlanLocale } from '@/shared/models/pricing-plan-locale';
import { Crumb } from '@/shared/types/blocks/common';
import { Form } from '@/shared/types/blocks/form';
import { ensurePricingPermissionsSeeded } from '@/shared/services/pricing-permissions';

export default async function PricingPlanAddPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await ensurePricingPermissionsSeeded();

  await requireAnyPermission({
    codes: [PERMISSIONS.PRICING_WRITE, PERMISSIONS.SETTINGS_WRITE],
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const t = await getTranslations('admin.pricing');

  const crumbs: Crumb[] = [
    { title: t('add.crumbs.admin'), url: '/admin' },
    { title: t('add.crumbs.pricing'), url: '/admin/pricing/plans' },
    { title: t('add.crumbs.add'), is_active: true },
  ];

  const form: Form = {
    fields: [
      {
        name: 'productId',
        title: t('fields.product_id'),
        type: 'text',
        tip: t('tips.product_id'),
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
        value: 'CNY',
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
        value: true,
      },
      {
        name: 'sort',
        title: t('fields.sort'),
        type: 'number',
        validation: { required: true, min: 0 },
      },
      { name: 'zhTitle', title: t('fields.zh_title'), type: 'text' },
      { name: 'zhLabel', title: t('fields.zh_label'), type: 'text' },
      { name: 'zhDescription', title: t('fields.zh_description'), type: 'textarea', attributes: { rows: 4 } },
      { name: 'zhFeaturesTitle', title: t('fields.zh_features_title'), type: 'text' },
      { name: 'zhFeaturesText', title: t('fields.zh_features_text'), type: 'textarea', attributes: { rows: 6 } },
      { name: 'zhTip', title: t('fields.zh_tip'), type: 'textarea', attributes: { rows: 3 } },
      { name: 'zhProductName', title: t('fields.zh_product_name'), type: 'text' },
      { name: 'zhPlanName', title: t('fields.zh_plan_name'), type: 'text' },
      { name: 'enTitle', title: t('fields.en_title'), type: 'text' },
      { name: 'enLabel', title: t('fields.en_label'), type: 'text' },
      { name: 'enDescription', title: t('fields.en_description'), type: 'textarea', attributes: { rows: 4 } },
      { name: 'enFeaturesTitle', title: t('fields.en_features_title'), type: 'text' },
      { name: 'enFeaturesText', title: t('fields.en_features_text'), type: 'textarea', attributes: { rows: 6 } },
      { name: 'enTip', title: t('fields.en_tip'), type: 'textarea', attributes: { rows: 3 } },
      { name: 'enProductName', title: t('fields.en_product_name'), type: 'text' },
      { name: 'enPlanName', title: t('fields.en_plan_name'), type: 'text' },
    ],
    data: {
      currency: 'CNY',
      enabled: true,
      paymentProviders: '[]',
    },
    submit: {
      button: {
        title: t('add.buttons.submit'),
      },
      handler: async (data) => {
        'use server';

        const productId = ((data.get('productId') as string) || '').trim();
        if (!productId) {
          throw new Error('productId is required');
        }

        const existing = await findPricingPlan({ productId });
        if (existing) {
          throw new Error('productId already exists');
        }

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

        const newPlan: NewPricingPlan = {
          id: getUuid(),
          productId,
          groupName: (data.get('groupName') as string) || 'one-time',
          interval: (data.get('interval') as string) || 'one-time',
          currency: ((data.get('currency') as string) || 'CNY').trim().toUpperCase(),
          amount: Math.round(
            Number.parseFloat((data.get('amountYuan') as string) || '0') * 100
          ),
          originalAmount: Math.round(
            Number.parseFloat((data.get('originalAmountYuan') as string) || '0') * 100
          ) || null,
          creditsAmount:
            Number.parseInt((data.get('creditsAmount') as string) || '0', 10) || 0,
          creditsValidDays:
            Number.parseInt((data.get('creditsValidDays') as string) || '0', 10) || 0,
          paymentProductId: (data.get('paymentProductId') as string) || '',
          paymentLink: (data.get('paymentLink') as string) || '',
          paymentProviders: JSON.stringify(providers),
          isFeatured: (data.get('isFeatured') as string) === 'true',
          enabled: (data.get('enabled') as string) === 'true',
          sort: Number.parseInt((data.get('sort') as string) || '0', 10) || 0,
        };

        const created = await addPricingPlan(newPlan);

        await upsertPricingPlanLocale({
          planId: created.id,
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
          planId: created.id,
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
          message: 'pricing plan created',
          redirect_url: '/admin/pricing/plans',
        };
      },
    },
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader title={t('add.title')} description={t('add.description')} />
        <FormCard form={form} className="md:max-w-2xl" />
      </Main>
    </>
  );
}
