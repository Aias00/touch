import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { searchWechatAccounts } from '@/shared/services/wechat/accounts';

export async function GET(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get('keyword') || '';
    const begin = Number.parseInt(searchParams.get('begin') || '0', 10) || 0;
    const size = Number.parseInt(searchParams.get('size') || '5', 10) || 5;

    const result = await searchWechatAccounts({
      userId: user.id,
      keyword,
      begin,
      size,
    });

    return respData(result);
  } catch (error: any) {
    console.log('search wechat accounts failed', error);
    return respErr(getApiErrorMessage(error, 'search wechat accounts failed'));
  }
}
