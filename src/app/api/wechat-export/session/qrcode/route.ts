import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { createWechatQrcodeLoginSession } from '@/shared/services/wechat/session';

export async function POST() {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const result = await createWechatQrcodeLoginSession(user.id);
    return respData(result);
  } catch (error: any) {
    console.log('create wechat qrcode session failed', error);
    return respErr(getApiErrorMessage(error, 'create wechat qrcode session failed'));
  }
}
