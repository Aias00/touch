import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { getWechatExportTaskDetail } from '@/shared/services/wechat/tasks';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { id } = await params;
    const result = await getWechatExportTaskDetail(user.id, id);

    return respData(result);
  } catch (error: any) {
    console.log('get wechat export task detail failed', error);
    return respErr(getApiErrorMessage(error, 'get wechat export task detail failed'));
  }
}
