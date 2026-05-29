import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { getLatestWechatSessionSummary } from '@/shared/services/wechat/session';

export async function GET() {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const session = await getLatestWechatSessionSummary(user.id);
    return respData(session);
  } catch (error: any) {
    console.log('get wechat session status failed', error);
    return respErr(getApiErrorMessage(error, 'get wechat session status failed'));
  }
}
