import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { createWechatHelperPairingForUser } from '@/shared/services/wechat/helper-pairing';

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { targetFakeid = '' } = await request.json();
    const { pairing, pairingToken } = await createWechatHelperPairingForUser({
      userId: user.id,
      targetFakeid,
    });
    const origin = new URL(request.url).origin;

    return respData({
      id: pairing.id,
      targetFakeid: pairing.targetFakeid,
      status: pairing.status,
      expiresAt: pairing.expiresAt,
      pairingToken,
      helperLaunchCommand: `pnpm wechat-export:wxdown -- --saas-base-url ${origin} --pairing-id ${pairing.id} --pairing-token ${pairingToken}`,
    });
  } catch (error: any) {
    console.log('create wechat helper pairing failed', error);
    return respErr(getApiErrorMessage(error, 'create wechat helper pairing failed'));
  }
}
