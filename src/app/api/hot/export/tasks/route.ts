import { getApiErrorMessage } from '@/shared/lib/errors';
import { enforceMinIntervalRateLimit } from '@/shared/lib/rate-limit';
import { respData, respErr } from '@/shared/lib/resp';
import { getSignUser } from '@/shared/models/user';
import {
  createHotExportTaskForUser,
  listHotExportTasksForUser,
} from '@/shared/services/hot/export-tasks';

export async function GET(request: Request) {
  try {
    const user = await getSignUser();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get('page') || '1', 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get('pageSize') || '20', 10) || 20;
    const status = searchParams.get('status') || undefined;

    const result = await listHotExportTasksForUser({
      userId: user.id,
      status,
      page,
      limit: pageSize,
    });

    return respData(result);
  } catch (error: any) {
    console.log('list hot export tasks failed', error);
    return respErr(getApiErrorMessage(error, 'list hot export tasks failed'));
  }
}

export async function POST(request: Request) {
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 3_000,
    keyPrefix: 'hot-export-task-create',
  });
  if (limited) return limited;

  try {
    const user = await getSignUser();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { itemIds = [], retentionDays } = await request.json();

    const result = await createHotExportTaskForUser({
      userId: user.id,
      itemIds,
      retentionDays,
    });

    return respData({
      task: result.task,
      quote: result.quote,
    });
  } catch (error: any) {
    console.log('create hot export task failed', error);
    return respErr(getApiErrorMessage(error, 'create hot export task failed'));
  }
}
