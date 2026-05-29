import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getSignUser } from '@/shared/models/user';
import { getHotExportTaskDetail } from '@/shared/services/hot/export-tasks';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSignUser();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { id } = await params;
    const detail = await getHotExportTaskDetail({ taskId: id, userId: user.id });

    return respData(detail);
  } catch (error: any) {
    console.log('get hot export task detail failed', error);
    return respErr(getApiErrorMessage(error, 'get hot export task detail failed'));
  }
}
