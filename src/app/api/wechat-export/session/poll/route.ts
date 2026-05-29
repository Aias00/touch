import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { pollWechatQrcodeLogin } from '@/shared/services/wechat/session';

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { sessionId } = await request.json();
    if (!sessionId) {
      return respErr('sessionId is required');
    }

    const result = await pollWechatQrcodeLogin({
      sessionId,
      userId: user.id,
    });
    return respData(result);
  } catch (error: any) {
    console.log('poll wechat qrcode session failed', error);
    return respErr(getApiErrorMessage(error, 'poll wechat qrcode session failed'));
  }
}
