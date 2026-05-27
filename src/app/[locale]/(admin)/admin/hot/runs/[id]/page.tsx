import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAdminAccess } from '@/core/rbac/permission';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { TableCard } from '@/shared/blocks/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Badge } from '@/shared/components/ui/badge';
import { findHotRunById } from '@/shared/models/hot_run';
import { getHotRunEvents } from '@/shared/models/hot_run_event';
import { Crumb } from '@/shared/types/blocks/common';
import { type Table } from '@/shared/types/blocks/table';

function parseRunSummary(summaryJson: string | null) {
  if (!summaryJson) {
    return {};
  }

  try {
    return JSON.parse(summaryJson);
  } catch {
    return {};
  }
}

export default async function AdminHotRunDetailPage({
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
  const run = await findHotRunById(id);
  if (!run) {
    notFound();
  }

  const events = await getHotRunEvents({ hotRunId: run.id });
  const summary = parseRunSummary(run.summaryJson);
  const trigger = summary?.backendTrigger || null;

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.hot'), url: '/admin/hot/sources' },
    { title: t('list.crumbs.runs'), url: '/admin/hot/runs' },
    { title: t('list.crumbs.audit'), is_active: true },
  ];

  const table: Table = {
    columns: [
      { name: 'sourceId', title: t('fields.source_id') },
      { name: 'backendRunId', title: t('fields.backend_run_id'), type: 'copy' },
      { name: 'node', title: t('fields.node') },
      { name: 'message', title: t('fields.message') },
      { name: 'payloadJson', title: t('fields.payload'), type: 'json_preview' },
      { name: 'occurredAt', title: t('fields.occurred_at'), type: 'time' },
    ],
    data: events,
    emptyMessage: t('messages.no_events'),
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={t('list.audit_title')}
          description={t('list.audit_description')}
        />

        <div className="mb-6 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('fields.import_summary')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Badge variant={summary?.skipped ? 'secondary' : 'outline'}>
                {summary?.skipped ? t('values.skipped') : t('values.imported')}
              </Badge>
              <Badge variant="outline">
                {t('fields.total')}: {summary?.total ?? 0}
              </Badge>
              <Badge variant="outline">
                {t('fields.inserted')}: {summary?.inserted ?? 0}
              </Badge>
              <Badge variant="outline">
                {t('fields.updated')}: {summary?.updated ?? 0}
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('fields.backend_trigger')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {trigger ? (
                <>
                  <Badge variant="outline">
                    {t('fields.requested')}: {trigger.requested ?? 0}
                  </Badge>
                  <Badge variant="outline">
                    {t('fields.succeeded')}: {trigger.succeeded ?? 0}
                  </Badge>
                  <Badge variant={(trigger.failed ?? 0) > 0 ? 'destructive' : 'secondary'}>
                    {t('fields.failed')}: {trigger.failed ?? 0}
                  </Badge>
                </>
              ) : (
                <span className="text-muted-foreground text-sm">
                  {t('values.not_triggered')}
                </span>
              )}
            </CardContent>
          </Card>
        </div>

        <TableCard table={table} />
      </Main>
    </>
  );
}
