import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAdminAccess } from '@/core/rbac/permission';
import { Link } from '@/core/i18n/navigation';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { TableCard } from '@/shared/blocks/table';
import { Badge } from '@/shared/components/ui/badge';
import { Card, CardContent } from '@/shared/components/ui/card';
import { Button } from '@/shared/components/ui/button';
import { getHotSourcesOverview } from '@/shared/models/hot_source';
import { Crumb, Filter, Search } from '@/shared/types/blocks/common';
import { type Table } from '@/shared/types/blocks/table';

export default async function AdminHotSourcesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    view?: 'default' | 'failure_first';
    query?: string;
    enabled?: 'enabled' | 'disabled';
    runState?: 'all' | 'failed' | 'healthy' | 'no_runs';
    sort?:
      | 'updated_desc'
      | 'title_asc'
      | 'item_count_desc'
      | 'latest_run_desc'
      | 'failure_first';
  }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  await requireAdminAccess({
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const t = await getTranslations('admin.hot');
  const { view, query, enabled, runState, sort } = await searchParams;
  const currentView = view === 'failure_first' ? 'failure_first' : 'default';
  const effectiveSort =
    sort || (currentView === 'failure_first' ? 'failure_first' : 'updated_desc');
  const sources = await getHotSourcesOverview({
    query,
    enabled,
    runState,
    sort: effectiveSort,
  });

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.hot'), url: '/admin/hot/sources' },
    { title: t('list.crumbs.sources'), is_active: true },
  ];

  const search: Search = {
    name: 'query',
    title: t('list.search.query.title'),
    placeholder: t('list.search.query.placeholder'),
    value: query,
  };

  const buildViewUrl = (nextView: 'default' | 'failure_first') => {
    const params = new URLSearchParams();
    if (nextView !== 'default') {
      params.set('view', nextView);
    }
    if (query) {
      params.set('query', query);
    }
    if (enabled) {
      params.set('enabled', enabled);
    }
    if (runState) {
      params.set('runState', runState);
    }

    const queryString = params.toString();
    return queryString ? `/admin/hot/sources?${queryString}` : '/admin/hot/sources';
  };

  const tabs = [
    {
      name: 'default',
      title: t('list.views.default'),
      url: buildViewUrl('default'),
      is_active: currentView === 'default',
    },
    {
      name: 'failure_first',
      title: t('list.views.failure_first'),
      url: buildViewUrl('failure_first'),
      is_active: currentView === 'failure_first',
    },
  ];

  const filters: Filter[] = [
    {
      name: 'enabled',
      title: t('list.filters.enabled.title'),
      value: enabled,
      options: [
        { value: 'enabled', label: t('list.filters.enabled.options.enabled') },
        { value: 'disabled', label: t('list.filters.enabled.options.disabled') },
      ],
    },
    {
      name: 'runState',
      title: t('list.filters.run_state.title'),
      value: runState,
      options: [
        { value: 'failed', label: t('list.filters.run_state.options.failed') },
        { value: 'healthy', label: t('list.filters.run_state.options.healthy') },
        { value: 'no_runs', label: t('list.filters.run_state.options.no_runs') },
      ],
    },
    {
      name: 'sort',
      title: t('list.filters.sort.title'),
      value: sort,
      options: [
        { value: 'updated_desc', label: t('list.filters.sort.options.updated_desc') },
        { value: 'failure_first', label: t('list.filters.sort.options.failure_first') },
        { value: 'item_count_desc', label: t('list.filters.sort.options.item_count_desc') },
        { value: 'latest_run_desc', label: t('list.filters.sort.options.latest_run_desc') },
        { value: 'title_asc', label: t('list.filters.sort.options.title_asc') },
      ],
    },
  ];

  const table: Table = {
    columns: [
      { name: 'title', title: t('fields.title') },
      { name: 'id', title: t('fields.source_id'), type: 'copy' },
      { name: 'adapterKind', title: t('fields.adapter_kind') },
      {
        name: 'enabled',
        title: t('fields.enabled'),
        type: 'label',
        callback: (item) => (item.enabled ? t('values.enabled') : t('values.disabled')),
        metadata: { variant: 'outline' },
      },
      { name: 'itemCount', title: t('fields.item_count') },
      {
        name: 'health',
        title: t('fields.health'),
        callback: (item) => (
          <div className="flex flex-wrap gap-2">
            <Badge variant={item.hasFailures ? 'destructive' : item.hasRuns ? 'secondary' : 'outline'}>
              {item.hasFailures
                ? t('values.has_failures')
                : item.hasRuns
                  ? t('values.healthy')
                  : t('values.no_runs')}
            </Badge>
            {item.hasRuns ? (
              <Badge variant="outline">
                {t('fields.failed')}: {item.latestRunFailedCount}
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        name: 'latestRunStatus',
        title: t('fields.latest_run_status'),
        type: 'label',
        callback: (item) =>
          item.latestRun ? item.latestRun.status : t('values.no_runs'),
        metadata: { variant: 'outline' },
      },
      {
        name: 'latestRunFinishedAt',
        title: t('fields.latest_run_finished_at'),
        type: 'time',
        callback: (item) => item.latestRun?.finishedAt || null,
        placeholder: '-',
      },
      {
        name: 'detail',
        title: t('fields.detail'),
        callback: (item) => (
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/hot/sources/${item.id}`}>{t('values.view_detail')}</Link>
          </Button>
        ),
      },
      { name: 'updatedAt', title: t('fields.updated_at'), type: 'time' },
    ],
    data: sources,
    emptyMessage: t('messages.no_sources'),
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={t('list.sources_title')}
          description={t('list.sources_description')}
          tabs={tabs}
          search={search}
          filters={filters}
        />
        <Card className="mb-6">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
            <div className="space-y-1">
              <p className="font-medium">{t('actions.collect_all_title')}</p>
              <p className="text-muted-foreground text-sm">
                {t('actions.collect_all_description')}
              </p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/admin/hot/sources/new">{t('actions.create_source')}</Link>
              </Button>
              <form action="/api/admin/hot/collect" method="post">
                <Button type="submit">{t('actions.collect_all_button')}</Button>
              </form>
            </div>
          </CardContent>
        </Card>
        <TableCard table={table} />
      </Main>
    </>
  );
}
