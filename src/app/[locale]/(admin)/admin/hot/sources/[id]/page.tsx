import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { db } from '@/core/db';
import { hotSource } from '@/config/db/schema';
import { Link } from '@/core/i18n/navigation';
import { requireAdminAccess } from '@/core/rbac/permission';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { TableCard } from '@/shared/blocks/table';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { executeCollect } from '@/shared/services/hot-collector/pipeline';
import { getHotSourceAudit } from '@/shared/services/hot-audit';
import { Crumb } from '@/shared/types/blocks/common';
import { type Table } from '@/shared/types/blocks/table';

export default async function AdminHotSourceDetailPage({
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

  const t = await getTranslations('admin.hot');
  const audit = await getHotSourceAudit({
    sourceId: id,
    limit: 20,
  });

  if (!audit.source) {
    notFound();
  }

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.hot'), url: '/admin/hot/sources' },
    { title: t('list.crumbs.sources'), url: '/admin/hot/sources' },
    { title: audit.source.title, is_active: true },
  ];

  const recentRunsTable: Table = {
    columns: [
      { name: 'startedAt', title: t('fields.started_at'), type: 'time' },
      {
        name: 'sourceStatus',
        title: t('fields.status'),
        callback: (item) => (
          <Badge variant={item.sourceResult?.ok ? 'secondary' : 'destructive'}>
            {item.sourceResult?.status || '-'}
          </Badge>
        ),
      },
      {
        name: 'backendRunId',
        title: t('fields.backend_run_id'),
        type: 'copy',
        callback: (item) => item.sourceResult?.runId || '',
        placeholder: '-',
      },
      {
        name: 'error',
        title: t('fields.error_message'),
        callback: (item) => item.sourceResult?.error || '-',
      },
      {
        name: 'audit',
        title: t('fields.audit'),
        callback: (item) => (
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/hot/runs/${item.hotRunId}`}>{t('values.view_audit')}</Link>
          </Button>
        ),
      },
    ],
    data: audit.recentRuns,
    emptyMessage: t('messages.no_runs'),
  };

  const eventsTable: Table = {
    columns: [
      { name: 'backendRunId', title: t('fields.backend_run_id'), type: 'copy' },
      { name: 'node', title: t('fields.node') },
      { name: 'message', title: t('fields.message') },
      { name: 'payloadJson', title: t('fields.payload'), type: 'json_preview' },
      { name: 'occurredAt', title: t('fields.occurred_at'), type: 'time' },
    ],
    data: audit.recentEvents,
    emptyMessage: t('messages.no_events'),
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={audit.source.title}
          description={audit.source.description || t('list.source_detail_description')}
        />

        <div className="mb-6 flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/hot/sources/${audit.source.id}/edit`}>{t('actions.edit_source')}</Link>
          </Button>
          <form action={async () => {
            'use server';
            await executeCollect(id, { limit: 30, triggerType: 'manual' });
            revalidatePath(`/admin/hot/sources/${id}`);
          }}>
            <Button type="submit" variant="outline" size="sm">{t('actions.collect_source_button')}</Button>
          </form>
          <form action={async () => {
            'use server';
            const [current] = await db().select().from(hotSource).where(eq(hotSource.id, id));
            if (current) {
              await db().update(hotSource).set({ enabled: !current.enabled, updatedAt: new Date() }).where(eq(hotSource.id, id));
            }
            revalidatePath(`/admin/hot/sources/${id}`);
          }}>
            <Button type="submit" variant="outline" size="sm">
              {audit.source.enabled ? t('actions.disable_source') : t('actions.enable_source')}
            </Button>
          </form>
        </div>

        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.success_rate')}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">
              {audit.successRate}%
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.total_runs')}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">
              {audit.totalRuns}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.succeeded_runs')}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">
              {audit.succeededRuns}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.failed_runs')}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">
              {audit.failedRuns}
            </CardContent>
          </Card>
        </div>

        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.source_overview')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>{t('fields.source_id')}: {audit.source.id}</div>
              <div>{t('fields.adapter_kind')}: {audit.source.adapterKind}</div>
              <div>{t('fields.enabled')}: {audit.source.enabled ? t('values.enabled') : t('values.disabled')}</div>
              <div>{t('fields.base_url')}: {audit.source.baseUrl || '-'}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('fields.error_distribution')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {audit.errorDistribution.length > 0 ? (
                audit.errorDistribution.map((item) => (
                  <div key={item.label} className="flex items-start justify-between gap-4 text-sm">
                    <span className="text-muted-foreground break-all">{item.label}</span>
                    <Badge variant="outline">{item.count}</Badge>
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground text-sm">{t('messages.no_errors')}</div>
              )}
            </CardContent>
          </Card>
        </div>

        <TableCard
          title={t('list.source_recent_runs_title')}
          description={t('list.source_recent_runs_description')}
          table={recentRunsTable}
          className="mb-6"
        />

        <TableCard
          title={t('list.source_recent_events_title')}
          description={t('list.source_recent_events_description')}
          table={eventsTable}
        />
      </Main>
    </>
  );
}
