export interface WechatCapturedCredentialRecord {
  url: string;
  set_cookie: string;
  timestamp: number;
  name?: string;
  avatar?: string;
  biz?: string;
  uin?: string;
  key?: string;
  pass_ticket?: string;
}

export interface CapturedWechatCredential {
  nickname?: string;
  avatar?: string;
  biz: string;
  uin: string;
  key: string;
  pass_ticket: string;
  wap_sid2: string;
  appmsg_token: string;
  cookie: string;
  timestamp: number;
  time: string;
  valid: boolean;
}

export const WECHAT_CREDENTIAL_LIVE_MINUTES = 25;
export const WECHAT_CREDENTIAL_API_HOST = 'http://127.0.0.1:8088';
export const WECHAT_CREDENTIAL_WS_URL = 'wss://127.0.0.1:65001';

function formatCapturedCredentialTime(timestamp: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp));
}

export function parseWechatCredentialSetCookie(setCookie: string): {
  appmsgToken: string;
  wapSid2: string;
  cookie: string;
} {
  let appmsgToken = '';
  let wapSid2 = '';

  const appmsgTokenMatch = setCookie.match(/(?:^|[,;]\s*)appmsg_token=([^,;]+)/);
  if (appmsgTokenMatch?.[1]) {
    appmsgToken = decodeURIComponent(appmsgTokenMatch[1].trim());
  }

  const wapSid2Match = setCookie.match(/(?:^|[,;]\s*)wap_sid2=([^,;]+)/);
  if (wapSid2Match?.[1]) {
    wapSid2 = wapSid2Match[1].trim();
  }

  const cookieParts: string[] = [];
  const entries = setCookie
    .split(/,(?=\s*[A-Za-z0-9_]+=)/)
    .flatMap((entry) => entry.split(/;(?=\s*[A-Za-z0-9_]+=)/));
  for (const entry of entries) {
    const nameValue = entry.trim().split(';')[0].trim();
    if (!nameValue || !nameValue.includes('=')) {
      continue;
    }
    if (nameValue.includes('EXPIRED')) {
      continue;
    }

    const name = nameValue.split('=')[0].trim();
    if (
      ['Path', 'Expires', 'HttpOnly', 'Secure', 'Domain', 'SameSite'].includes(
        name
      )
    ) {
      continue;
    }

    const value = nameValue.split('=').slice(1).join('=');
    if (!value) {
      continue;
    }

    cookieParts.push(nameValue);
  }

  return {
    appmsgToken,
    wapSid2,
    cookie: cookieParts.join('; '),
  };
}

export function buildCapturedWechatCredential(
  record: WechatCapturedCredentialRecord
): CapturedWechatCredential | null {
  const searchParams = new URL(record.url).searchParams;
  const biz = searchParams.get('__biz') || record.biz || '';
  const uin = searchParams.get('uin') || record.uin || '';
  const key = searchParams.get('key') || record.key || '';
  const passTicket = searchParams.get('pass_ticket') || record.pass_ticket || '';
  const { appmsgToken, wapSid2, cookie } = parseWechatCredentialSetCookie(
    record.set_cookie
  );

  if (!biz || !uin || !key || !passTicket || !wapSid2) {
    return null;
  }

  return {
    nickname: record.name,
    avatar: record.avatar,
    biz,
    uin,
    key,
    pass_ticket: passTicket,
    wap_sid2: wapSid2,
    appmsg_token: appmsgToken,
    cookie,
    timestamp: record.timestamp,
    time: formatCapturedCredentialTime(record.timestamp),
    valid:
      Date.now() < record.timestamp + 1000 * 60 * WECHAT_CREDENTIAL_LIVE_MINUTES,
  };
}
