import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAnyPermission, PERMISSIONS } from '@/core/rbac';
import { Empty } from '@/shared/blocks/common';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { FormCard } from '@/shared/blocks/form';
import { archivePricingPlan, findPricingPlan } from '@/shared/models/pricing-plan';
import { Crumb } from '@/shared/types/blocks/common';
import { Form } from '@/shared/types/blocks/form';
import { ensurePricingPermissionsSeeded } from '@/shared/services/pricing-permissions';

export default async function PricingPlanDeletePage({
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
    return <Empty message="Pricing plan not found" />;
  }

  const crumbs: Crumb[] = [
    { title: t('delete.crumbs.admin'), url: '/admin' },
    { title: t('delete.crumbs.pricing'), url: '/admin/pricing/plans' },
    { title: t('delete.crumbs.delete'), is_active: true },
  ];

  const form: Form = {
    fields: [
      {
        name: 'productId',
        type: 'text',
        title: t('fields.product_id'),
        attributes: { readOnly: true },
      },
      {
        name: 'confirm',
        type: 'text',
        title: t('delete.fields.confirm'),
        placeholder: plan.productId,
        validation: { required: true },
      },
    ],
    data: {
      productId: plan.productId,
    },
    submit: {
      button: {
        title: t('delete.buttons.submit'),
      },
      handler: async (data) => {
        'use server';
        const confirm = ((data.get('confirm') as string) || '').trim();
        if (confirm !== plan.productId) {
          throw new Error('confirm product id mismatch');
        }

        await archivePricingPlan(plan.id);

        return {
          status: 'success',
          message: 'pricing plan archived',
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
          title={t('delete.title')}
          description={`${t('delete.description')} ${plan.productId}`}
        />
        <FormCard form={form} className="md:max-w-xl" />
      </Main>
    </>
  );
}
