import { getTranslations, setRequestLocale } from 'next-intl/server';

import { requireAdminAccess } from '@/core/rbac/permission';
import { Link } from '@/core/i18n/navigation';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';
import { TableCard } from '@/shared/blocks/table';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { getHotRuns } from '@/shared/models/hot_run';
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

export default async function AdminHotRunsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  await requireAdminAccess({
    redirectUrl: '/admin/no-permission',
    locale,
  });

  const t = await getTranslations('admin.hot');
  const runs = await getHotRuns({ limit: 50 });

  const crumbs: Crumb[] = [
    { title: t('list.crumbs.admin'), url: '/admin' },
    { title: t('list.crumbs.hot'), url: '/admin/hot/sources' },
    { title: t('list.crumbs.runs'), is_active: true },
  ];

  const table: Table = {
    columns: [
      { name: 'sourceId', title: t('fields.source_id'), type: 'copy' },
      {
        name: 'status',
        title: t('fields.status'),
        type: 'label',
        metadata: { variant: 'outline' },
      },
      { name: 'triggerType', title: t('fields.trigger_type') },
      {
        name: 'importSummary',
        title: t('fields.import_summary'),
        callback: (item) => {
          const summary = parseRunSummary(item.summaryJson);
          const skipped = summary?.skipped === true;

          return (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Badge variant={skipped ? 'secondary' : 'outline'}>
                  {skipped ? t('values.skipped') : t('values.imported')}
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
              </div>
            </div>
          );
        },
      },
      {
        name: 'backendTrigger',
        title: t('fields.backend_trigger'),
        callback: (item) => {
          const summary = parseRunSummary(item.summaryJson);
          const trigger = summary?.backendTrigger;
          if (!trigger) {
            return <span className="text-muted-foreground">{t('values.not_triggered')}</span>;
          }

          const failedResults = Array.isArray(trigger.results)
            ? trigger.results.filter((result: { ok?: boolean }) => result.ok === false)
            : [];

          return (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">
                  {t('fields.requested')}: {trigger.requested ?? 0}
                </Badge>
                <Badge variant="outline">
                  {t('fields.succeeded')}: {trigger.succeeded ?? 0}
                </Badge>
                <Badge variant={failedResults.length > 0 ? 'destructive' : 'secondary'}>
                  {t('fields.failed')}: {trigger.failed ?? 0}
                </Badge>
              </div>
              {failedResults.length > 0 ? (
                <div className="text-muted-foreground text-xs">
                  {failedResults
                    .map(
                      (result: { sourceId?: string; error?: string }) =>
                        `${result.sourceId || 'unknown'}${
                          result.error ? `: ${result.error}` : ''
                        }`
                    )
                    .join(' | ')}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        name: 'audit',
        title: t('fields.audit'),
        callback: (item) => (
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/hot/runs/${item.id}`}>{t('values.view_audit')}</Link>
          </Button>
        ),
      },
      {
        name: 'errorMessage',
        title: t('fields.error_message'),
        placeholder: '-',
      },
      { name: 'startedAt', title: t('fields.started_at'), type: 'time' },
      { name: 'finishedAt', title: t('fields.finished_at'), type: 'time' },
      { name: 'createdAt', title: t('fields.created_at'), type: 'time' },
    ],
    data: runs,
    emptyMessage: t('messages.no_runs'),
  };

  return (
    <>
      <Header crumbs={crumbs} />
      <Main>
        <MainHeader
          title={t('list.runs_title')}
          description={t('list.runs_description')}
        />
        <TableCard table={table} />
      </Main>
    </>
  );
}
