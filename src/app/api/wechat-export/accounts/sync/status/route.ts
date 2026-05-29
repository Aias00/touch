import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { getWechatAccountSyncProgress } from '@/shared/services/wechat/sync-progress';

export async function GET(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const fakeid = searchParams.get('fakeid');
    if (!fakeid) {
      return respErr('fakeid is required');
    }

    const progress = getWechatAccountSyncProgress(user.id, fakeid);
    return respData(progress);
  } catch (error: any) {
    console.log('get wechat sync status failed', error);
    return respErr(getApiErrorMessage(error, 'get wechat sync status failed'));
  }
}
