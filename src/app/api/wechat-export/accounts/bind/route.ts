import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { bindWechatAccount } from '@/shared/services/wechat/accounts';

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { fakeid, nickname, alias = '', avatar = '', signature = '' } =
      await request.json();
    if (!fakeid || !nickname) {
      return respErr('fakeid and nickname are required');
    }

    const account = await bindWechatAccount({
      userId: user.id,
      account: {
        fakeid,
        nickname,
        alias,
        avatar,
        signature,
      },
    });

    return respData(account);
  } catch (error: any) {
    console.log('bind wechat account failed', error);
    return respErr(getApiErrorMessage(error, 'bind wechat account failed'));
  }
}
