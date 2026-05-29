import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { attachWechatHelperPairing } from '@/shared/services/wechat/helper-pairing';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const {
      pairingToken,
      deviceId = '',
      helperVersion = '',
      helperMeta = {},
    } = await request.json();
    if (!pairingToken) {
      return respErr('pairingToken is required');
    }

    const result = await attachWechatHelperPairing({
      id,
      pairingToken,
      deviceId,
      helperVersion,
      helperMeta,
    });

    return respData({
      id: result?.id,
      status: result?.status,
      attachedAt: result?.attachedAt,
      lastSeenAt: result?.lastSeenAt,
    });
  } catch (error: any) {
    console.log('attach wechat helper pairing failed', error);
    return respErr(getApiErrorMessage(error, 'attach wechat helper pairing failed'));
  }
}
