import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { importWechatHelperPairingCaptureForUser } from '@/shared/services/wechat/helper-pairing';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { id } = await params;
    const { biz } = await request.json();
    if (!biz) {
      return respErr('biz is required');
    }

    const result = await importWechatHelperPairingCaptureForUser({
      userId: user.id,
      pairingId: id,
      biz,
    });

    return respData(result);
  } catch (error: any) {
    console.log('import wechat helper capture failed', error);
    return respErr(getApiErrorMessage(error, 'import wechat helper capture failed'));
  }
}
