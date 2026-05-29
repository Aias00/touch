import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAdminAccess } from '@/core/rbac/permission';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { FormCard } from '@/shared/blocks/form';
import { findHotSourceById, upsertHotSource } from '@/shared/models/hot_source';
import { Crumb } from '@/shared/types/blocks/common';
import { Form } from '@/shared/types/blocks/form';

export default async function AdminHotSourceEditPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  await requireAdminAccess({
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const source = await findHotSourceById(id);
  if (!source) notFound();

  const t = await getTranslations('admin.hot');

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.hot'), url: '/admin/hot/sources' },
    { title: t('list.crumbs.sources'), url: '/admin/hot/sources' },
    { title: source.title, url: `/admin/hot/sources/${id}` },
    { title: t('form.crumbs.edit'), is_active: true },
  ];

  const form: Form = {
    fields: [
      {
        name: 'title',
        type: 'text',
        title: t('fields.title'),
        validation: { required: true },
      },
      {
        name: 'adapterKind',
        type: 'select',
        title: t('fields.adapter_kind'),
        validation: { required: true },
        options: [
          { title: 'RSS / Atom', value: 'rss-generic' },
          { title: 'MP Hot Snapshot', value: 'mp-hot-snapshot' },
        ],
      },
      {
        name: 'description',
        type: 'textarea',
        title: t('fields.description'),
      },
      {
        name: 'baseUrl',
        type: 'text',
        title: t('fields.base_url'),
      },
      {
        name: 'configJson',
        type: 'textarea',
        title: t('fields.config_json'),
        tip: t('form.config_json_tip'),
      },
      {
        name: 'enabled',
        type: 'select',
        title: t('fields.enabled'),
        options: [
          { title: t('values.enabled'), value: 'true' },
          { title: t('values.disabled'), value: 'false' },
        ],
      },
      {
        name: 'sort',
        type: 'number',
        title: t('fields.sort'),
      },
    ],
    passby: { source },
    data: {
      title: source.title,
      adapterKind: source.adapterKind,
      description: source.description ?? '',
      baseUrl: source.baseUrl ?? '',
      configJson: source.configJson ?? '{}',
      enabled: source.enabled ? 'true' : 'false',
      sort: source.sort,
    },
    submit: {
      button: { title: t('form.submit_save') },
      handler: async (data, passby) => {
        'use server';

        const { source } = passby;
        const title = (data.get('title') as string)?.trim();
        const adapterKind = (data.get('adapterKind') as string)?.trim();
        const description = (data.get('description') as string)?.trim() || null;
        const baseUrl = (data.get('baseUrl') as string)?.trim() || null;
        const configJsonRaw = (data.get('configJson') as string)?.trim() || '{}';
        const enabledRaw = data.get('enabled') as string;
        const sortRaw = data.get('sort') as string;

        if (!title || !adapterKind) {
          throw new Error('title and adapterKind are required');
        }

        if (!['rss-generic', 'mp-hot-snapshot'].includes(adapterKind)) {
          throw new Error('invalid adapterKind');
        }

        try {
          JSON.parse(configJsonRaw);
        } catch {
          throw new Error('configJson must be valid JSON');
        }

        await upsertHotSource({
          id: source.id,
          adapterKind,
          title,
          description,
          enabled: enabledRaw !== 'false',
          baseUrl,
          configJson: configJsonRaw,
          sort: Number.isFinite(Number(sortRaw)) ? Number(sortRaw) : source.sort,
          deletedAt: null,
        });

        return {
          status: 'success',
          message: 'source updated',
          redirect_url: '/admin/hot/sources',
        };
      },
    },
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader title={t('form.edit_title')} description={source.title} />
        <FormCard form={form} className="md:max-w-xl" />
      </Main>
    </>
  );
}
