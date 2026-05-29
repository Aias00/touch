import { ClientError } from '@/shared/lib/errors';
import {
  createWechatUserSession,
  findLatestWechatUserSessionByUserId,
  NewWechatUserSession,
  WechatUserSession,
  updateWechatUserSessionById,
} from '@/shared/models/wechat_user_session';
import { decryptWechatSecretPayload, encryptWechatSecretPayload } from '@/shared/lib/wechat-crypto';
import { envConfigs } from '@/config';
import {
  buildWechatCookieHeaderFromSetCookies,
  requestWechatGateway,
} from '@/shared/services/wechat/gateway';
import { getUuid } from '@/shared/lib/hash';

export type WechatSessionStatus =
  | 'pending'
  | 'scan_confirmed'
  | 'active'
  | 'expired'
  | 'logged_out'
  | 'error';

export interface WechatSessionCookiePayload {
  cookieHeader: string;
  rawCookies: string[];
}

export interface WechatSessionSummary {
  id: string;
  status: string;
  loginAccountName: string;
  expiresAt: Date | null;
  lastValidatedAt: Date | null;
  hasToken: boolean;
}

function getWechatSessionSecret(): string {
  return envConfigs.auth_secret || '';
}

export function buildPendingWechatUserSession({
  id,
  userId,
}: {
  id: string;
  userId: string;
}): NewWechatUserSession {
  return {
    id,
    userId,
    status: 'pending',
    token: null,
    cookiesEncrypted: '',
    cookieVersion: 1,
    loginAccountName: '',
    lastValidatedAt: null,
    expiresAt: null,
    deletedAt: null,
  };
}

export async function completeWechatUserSessionLogin(
  session: Pick<WechatUserSession, 'id' | 'userId'> | NewWechatUserSession,
  {
    token,
    cookieHeader,
    rawCookies,
    loginAccountName,
    expiresAt,
  }: {
    token: string;
    cookieHeader: string;
    rawCookies: string[];
    loginAccountName: string;
    expiresAt?: Date | null;
  },
  secret: string
) {
  const cookiesEncrypted = await encryptWechatSecretPayload(
    { cookieHeader, rawCookies },
    secret
  );

  return {
    ...session,
    status: 'active' as WechatSessionStatus,
    token,
    cookiesEncrypted,
    cookieVersion: 1,
    loginAccountName,
    lastValidatedAt: new Date(),
    expiresAt: expiresAt || null,
  };
}

export async function readWechatSessionCookiePayload(
  session: Pick<WechatUserSession, 'cookiesEncrypted'>,
  secret: string
) {
  return decryptWechatSecretPayload<WechatSessionCookiePayload>(
    session.cookiesEncrypted,
    secret
  );
}

export function assertWechatUserSessionAccess<
  T extends Pick<WechatUserSession, 'userId'>
>(session: T, userId: string): T {
  if (session.userId !== userId) {
    throw new ClientError('no permission');
  }

  return session;
}

export function serializeWechatSessionSummary(
  session: WechatUserSession | null | undefined
): WechatSessionSummary | null {
  if (!session) {
    return null;
  }

  return {
    id: session.id,
    status: session.status,
    loginAccountName: session.loginAccountName || '',
    expiresAt: session.expiresAt || null,
    lastValidatedAt: session.lastValidatedAt || null,
    hasToken: !!session.token,
  };
}

export async function getLatestWechatSessionSummary(userId: string) {
  const session = await findLatestWechatUserSessionByUserId(userId);
  return serializeWechatSessionSummary(session);
}

export async function getWechatActiveSession(userId: string) {
  const session = await findLatestWechatUserSessionByUserId(userId);
  if (!session || session.status !== 'active' || !session.token) {
    throw new ClientError('wechat session is not active');
  }

  return session;
}

export async function createWechatQrcodeLoginSession(userId: string) {
  const sessionId = getUuid();
  const startLoginResponse = await requestWechatGateway({
    method: 'POST',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/bizlogin',
    query: {
      action: 'startlogin',
    },
    body: {
      userlang: 'zh_CN',
      redirect_url: '',
      login_type: 3,
      sessionid: sessionId,
      token: '',
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
    },
  });

  const rawCookies = startLoginResponse.headers.getSetCookie();
  const cookieHeader = buildWechatCookieHeaderFromSetCookies(rawCookies);
  if (!cookieHeader) {
    throw new ClientError('failed to initialize WeChat login session');
  }

  const qrcodeResponse = await requestWechatGateway({
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/scanloginqrcode',
    query: {
      action: 'getqrcode',
      random: Date.now(),
    },
    cookieHeader,
  });

  if (!qrcodeResponse.ok) {
    throw new ClientError('failed to fetch WeChat login qrcode');
  }

  const qrcodeBytes = Buffer.from(await qrcodeResponse.arrayBuffer());
  const pendingSession = buildPendingWechatUserSession({
    id: sessionId,
    userId,
  });

  await createWechatUserSession({
    ...pendingSession,
    cookiesEncrypted: await encryptWechatSecretPayload(
      { cookieHeader, rawCookies },
      getWechatSessionSecret()
    ),
  });

  return {
    sessionId,
    qrcodeMimeType:
      qrcodeResponse.headers.get('content-type') || 'image/png',
    qrcodeBase64: qrcodeBytes.toString('base64'),
  };
}

async function fetchWechatLoginAccountProfile({
  token,
  cookieHeader,
}: {
  token: string;
  cookieHeader: string;
}) {
  const homeResponse = await requestWechatGateway({
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/home',
    query: {
      t: 'home/index',
      token,
      lang: 'zh_CN',
    },
    cookieHeader,
  });
  const html = await homeResponse.text();

  const nicknameMatch = html.match(/wx\.cgiData\.nick_name\s*?=\s*?"([^"]+)"/);
  const avatarMatch = html.match(/wx\.cgiData\.head_img\s*?=\s*?"([^"]+)"/);

  return {
    nickname: nicknameMatch?.[1] || '',
    avatar: avatarMatch?.[1] || '',
  };
}

export async function pollWechatQrcodeLogin({
  sessionId,
  userId,
}: {
  sessionId: string;
  userId: string;
}) {
  const session = await findLatestWechatUserSessionByUserId(userId);
  if (!session || session.id !== sessionId) {
    throw new ClientError('wechat login session not found');
  }
  assertWechatUserSessionAccess(session, userId);

  const cookiePayload = await readWechatSessionCookiePayload(
    session,
    getWechatSessionSecret()
  );
  const scanResponse = await requestWechatGateway({
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/scanloginqrcode',
    query: {
      action: 'ask',
      token: '',
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
    },
    cookieHeader: cookiePayload.cookieHeader,
  });
  const scanResult = await scanResponse.json();

  if (scanResult?.base_resp?.ret !== 0) {
    throw new ClientError(scanResult?.base_resp?.err_msg || 'wechat scan failed');
  }

  if (scanResult.status !== 1) {
    await updateWechatUserSessionById(session.id, {
      status: scanResult.status === 4 || scanResult.status === 6
        ? 'scan_confirmed'
        : 'pending',
      lastValidatedAt: new Date(),
    });

    return {
      session: serializeWechatSessionSummary({
        ...session,
        status:
          scanResult.status === 4 || scanResult.status === 6
            ? 'scan_confirmed'
            : session.status,
        lastValidatedAt: new Date(),
      } as WechatUserSession),
      scan: scanResult,
      account: null,
    };
  }

  const bizLoginResponse = await requestWechatGateway({
    method: 'POST',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/bizlogin',
    query: {
      action: 'login',
    },
    body: {
      userlang: 'zh_CN',
      redirect_url: '',
      cookie_forbidden: 0,
      cookie_cleaned: 0,
      plugin_used: 0,
      login_type: 3,
      token: '',
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
    },
    cookieHeader: cookiePayload.cookieHeader,
  });
  const loginJson = await bizLoginResponse.json();
  const redirectUrl = String(loginJson?.redirect_url || '');
  const token =
    redirectUrl && redirectUrl.includes('token=')
      ? new URL(`https://local${redirectUrl}`).searchParams.get('token')
      : null;
  if (!token) {
    throw new Error('wechat login token missing');
  }

  const loginCookies = bizLoginResponse.headers.getSetCookie();
  const mergedCookieHeader =
    buildWechatCookieHeaderFromSetCookies(loginCookies) ||
    cookiePayload.cookieHeader;
  const account = await fetchWechatLoginAccountProfile({
    token,
    cookieHeader: mergedCookieHeader,
  });

  const completedSession = await completeWechatUserSessionLogin(
    session,
    {
      token,
      cookieHeader: mergedCookieHeader,
      rawCookies: loginCookies.length > 0 ? loginCookies : cookiePayload.rawCookies,
      loginAccountName: account.nickname,
      expiresAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
    },
    getWechatSessionSecret()
  );

  const persistedSession = await updateWechatUserSessionById(
    session.id,
    completedSession
  );

  return {
    session: serializeWechatSessionSummary(
      persistedSession || ({ ...session, ...completedSession } as WechatUserSession)
    ),
    scan: scanResult,
    account,
  };
}

export async function logoutWechatSessionForUser(userId: string) {
  const session = await findLatestWechatUserSessionByUserId(userId);
  if (!session) {
    return null;
  }

  return updateWechatUserSessionById(session.id, {
    status: 'logged_out',
    expiresAt: new Date(),
    token: null,
    deletedAt: new Date(),
  });
}
