import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { logoutWechatSessionForUser, serializeWechatSessionSummary } from '@/shared/services/wechat/session';

export async function POST() {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const session = await logoutWechatSessionForUser(user.id);
    return respData(serializeWechatSessionSummary(session));
  } catch (error: any) {
    console.log('logout wechat session failed', error);
    return respErr(getApiErrorMessage(error, 'logout wechat session failed'));
  }
}
