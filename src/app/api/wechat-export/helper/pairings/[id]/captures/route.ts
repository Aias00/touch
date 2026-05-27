import { respData, respErr } from '@/shared/lib/resp';
import { saveWechatHelperPairingCaptures } from '@/shared/services/wechat/helper-pairing';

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
      captures = [],
    } = await request.json();
    if (!pairingToken) {
      return respErr('pairingToken is required');
    }

    const result = await saveWechatHelperPairingCaptures({
      id,
      pairingToken,
      deviceId,
      helperVersion,
      helperMeta,
      captures,
    });

    return respData(result);
  } catch (error: any) {
    console.log('save wechat helper captures failed', error);
    return respErr(error?.message || 'save wechat helper captures failed');
  }
}
