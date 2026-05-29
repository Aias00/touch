import { getTranslations, setRequestLocale } from 'next-intl/server';

import { getSignUser } from '@/shared/models/user';
import { listHotExportTasksForUser } from '@/shared/services/hot/export-tasks';
import { HotExportTaskList } from '@/shared/blocks/hot/export-task-list';
import { Link } from '@/core/i18n/navigation';
import { Header, Main, MainHeader } from '@/shared/blocks/dashboard';

export default async function HotExportsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const sessionUser = await getSignUser();
  if (!sessionUser) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">
          {locale === 'zh' ? '请先登录' : 'Please sign in'}
        </p>
      </div>
    );
  }

  const t = await getTranslations('pages.blog');
  const result = await listHotExportTasksForUser({
    userId: sessionUser.id,
    limit: 50,
  });

  return (
    <section>
      <div className="container">
        <HotExportTaskList
          title={t('messages.exports_title')}
          description={t('messages.exports_description')}
          emptyMessage={t('messages.exports_empty')}
          downloadLabel={t('messages.exports_download')}
          workerHint={t('messages.exports_worker_hint')}
          statusLabels={{
            queued: t('messages.status_queued'),
            processing: t('messages.status_processing'),
            completed: t('messages.status_completed'),
            completed_with_errors: t('messages.status_completed_with_errors'),
            failed: t('messages.status_failed'),
          }}
          tasks={result.tasks.map((t: any) => ({
            id: t.id,
            status: t.status,
            selectedItemCount: t.selectedItemCount,
            title: t.itemTitles?.[0] || '',
            createdAt: t.createdAt
              ? new Date(t.createdAt).toISOString()
              : '',
            expiresAt: t.expiresAt
              ? new Date(t.expiresAt).toISOString()
              : '',
            artifacts: t.artifacts || [],
          }))}
        />
      </div>
    </section>
  );
}
