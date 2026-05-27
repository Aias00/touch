import { getTranslations } from 'next-intl/server';

import { Empty } from '@/shared/blocks/common';
import { TaskTable } from '@/shared/blocks/wechat-export/task-table';
import { getUserInfo } from '@/shared/models/user';
import { listWechatExportTasksForUser } from '@/shared/services/wechat/tasks';

export default async function WechatExportTasksPage() {
  const user = await getUserInfo();
  if (!user) {
    return <Empty message="no auth, please sign in" />;
  }

  const t = await getTranslations('activity.wechat-export.tasks');
  const { tasks } = await listWechatExportTasksForUser({
    userId: user.id,
    limit: 100,
  });

  return (
    <TaskTable
      title={t('title')}
      description={t('description')}
      emptyMessage={t('empty')}
      downloadLabel={t('download')}
      workerHint={t('worker_hint')}
      statusLabels={{
        queued: t('queued'),
        running: t('running'),
        uploading: t('uploading'),
        completed: t('completed'),
        completed_with_errors: t('completed_with_errors'),
        failed: t('failed'),
      }}
      tasks={tasks.map((task: (typeof tasks)[number]) => ({
        id: task.id,
        status: task.status,
        costCredits: task.costCredits,
        selectedArticleCount: task.selectedArticleCount,
        title: task.articleTitles?.[0] || '',
        createdAt: task.createdAt ? new Date(task.createdAt).toISOString() : '',
        expiresAt: task.expiresAt ? new Date(task.expiresAt).toISOString() : '',
        artifacts: task.artifacts || [],
      }))}
    />
  );
}
