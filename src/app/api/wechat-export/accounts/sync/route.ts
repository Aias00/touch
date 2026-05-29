import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { syncWechatAccountArticles } from '@/shared/services/wechat/accounts';

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { fakeid, keyword = '', size = 10, maxPages = 100 } =
      await request.json();
    if (!fakeid) {
      return respErr('fakeid is required');
    }

    const result = await syncWechatAccountArticles({
      userId: user.id,
      fakeid,
      keyword,
      size,
      maxPages,
    });

    return respData(result);
  } catch (error: any) {
    console.log('sync wechat account articles failed', error);
    return respErr(getApiErrorMessage(error, 'sync wechat account articles failed'));
  }
}
