import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { getWechatHelperPairingSummaryForUser } from '@/shared/services/wechat/helper-pairing';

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
    const summary = await getWechatHelperPairingSummaryForUser(user.id, id);
    return respData(summary);
  } catch (error: any) {
    console.log('get wechat helper pairing failed', error);
    return respErr(getApiErrorMessage(error, 'get wechat helper pairing failed'));
  }
}
