import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import {
  getWechatArticlesCountForUser,
  getWechatArticlesForUser,
  upsertWechatArticleLinkForUser,
} from '@/shared/services/wechat/articles';

function parseOptionalBoolean(value: string | null) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export async function GET(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get('page') || '1', 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get('pageSize') || '20', 10) || 20;
    const fakeid = searchParams.get('fakeid') || undefined;
    const title = searchParams.get('title') || undefined;
    const author = searchParams.get('author') || undefined;
    const isOriginal = parseOptionalBoolean(searchParams.get('isOriginal'));
    const isPaySubscribe = parseOptionalBoolean(
      searchParams.get('isPaySubscribe')
    );

    const [articles, total] = await Promise.all([
      getWechatArticlesForUser({
        userId: user.id,
        fakeid,
        title,
        author,
        isOriginal,
        isPaySubscribe,
        page,
        limit: pageSize,
      }),
      getWechatArticlesCountForUser({
        userId: user.id,
        fakeid,
        title,
        author,
        isOriginal,
        isPaySubscribe,
      }),
    ]);

    return respData({ articles, total, page, pageSize });
  } catch (error: any) {
    console.log('list wechat articles failed', error);
    return respErr(getApiErrorMessage(error, 'list wechat articles failed'));
  }
}

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { url = '' } = await request.json();
    const article = await upsertWechatArticleLinkForUser({
      userId: user.id,
      url,
    });

    return respData({ article });
  } catch (error: any) {
    console.log('add wechat article link failed', error);
    return respErr(getApiErrorMessage(error, 'add wechat article link failed'));
  }
}
