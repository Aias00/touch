import { getApiErrorMessage } from '@/shared/lib/errors';
import { getUuid } from '@/shared/lib/hash';
import { enforceMinIntervalRateLimit } from '@/shared/lib/rate-limit';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { getWechatCredentialsSummary, upsertWechatCredentialsForUser } from '@/shared/services/wechat/credentials';

export async function GET(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const fakeid = searchParams.get('fakeid');
    if (!fakeid) {
      return respErr('fakeid is required');
    }

    const summary = await getWechatCredentialsSummary(user.id, fakeid);
    return respData(summary);
  } catch (error: any) {
    console.log('get wechat credentials failed', error);
    return respErr(getApiErrorMessage(error, 'get wechat credentials failed'));
  }
}

export async function POST(request: Request) {
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 2_000,
    keyPrefix: 'wechat-credentials-save',
  });
  if (limited) return limited;

  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { fakeid, source = 'manual', payload, status = 'active' } =
      await request.json();
    if (!fakeid) {
      return respErr('fakeid is required');
    }
    if (!payload || typeof payload !== 'object') {
      return respErr('payload is required');
    }

    const record = await upsertWechatCredentialsForUser({
      id: getUuid(),
      userId: user.id,
      fakeid,
      source,
      payload,
      status,
    });

    return respData({
      id: record?.id,
      fakeid: record?.fakeid,
      status: record?.status,
      source: record?.source,
      capturedAt: record?.capturedAt,
    });
  } catch (error: any) {
    console.log('save wechat credentials failed', error);
    return respErr(getApiErrorMessage(error, 'save wechat credentials failed'));
  }
}
