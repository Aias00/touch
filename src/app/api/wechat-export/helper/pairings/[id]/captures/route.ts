import { getApiErrorMessage } from '@/shared/lib/errors';
import { enforceMinIntervalRateLimit } from '@/shared/lib/rate-limit';
import { respData, respErr } from '@/shared/lib/resp';
import { saveWechatHelperPairingCaptures } from '@/shared/services/wechat/helper-pairing';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 1_000,
    keyPrefix: 'wechat-helper-captures',
  });
  if (limited) return limited;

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
    return respErr(getApiErrorMessage(error, 'save wechat helper captures failed'));
  }
}
