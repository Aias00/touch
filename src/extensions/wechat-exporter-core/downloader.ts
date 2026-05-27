import { requestWechatGateway } from '@/shared/services/wechat/gateway';

export interface WechatCredentialPayload {
  biz: string;
  uin: string;
  key: string;
  pass_ticket: string;
  wap_sid2?: string;
  appmsg_token?: string;
  cookie?: string;
  valid?: boolean;
}

const WECHAT_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/107.0.0.0 Safari/537.36 MicroMessenger/6.8.0(0x16080000) NetType/WIFI MiniProgramEnv/Mac MacWechat/WECHAT/WeChatBrowser XWEB/1191';

function buildWechatCookieHeader(
  credentialPayload?: WechatCredentialPayload | null
) {
  if (!credentialPayload) {
    return '';
  }

  if (credentialPayload.cookie) {
    return credentialPayload.cookie;
  }

  const parts = [
    credentialPayload.pass_ticket
      ? `pass_ticket=${credentialPayload.pass_ticket}`
      : '',
    credentialPayload.wap_sid2 ? `wap_sid2=${credentialPayload.wap_sid2}` : '',
  ].filter(Boolean);

  return parts.join('; ');
}

export async function downloadWechatArticleHtml({
  url,
  credentialPayload,
}: {
  url: string;
  credentialPayload?: WechatCredentialPayload | null;
}) {
  const response = await fetch(url, {
    headers: {
      Referer: 'https://mp.weixin.qq.com/',
      Origin: 'https://mp.weixin.qq.com',
      'User-Agent': WECHAT_BROWSER_USER_AGENT,
      ...(credentialPayload
        ? { Cookie: buildWechatCookieHeader(credentialPayload) }
        : {}),
    },
  });

  if (!response.ok) {
    throw new Error(`failed to download article html: ${response.status}`);
  }

  return response.text();
}

export async function fetchWechatComments({
  credentialPayload,
  commentId,
  appmsgid,
  itemidx,
}: {
  credentialPayload: WechatCredentialPayload;
  commentId: string;
  appmsgid: number;
  itemidx: number;
}) {
  let buffer = '';
  let continueFlag = true;
  const responses: any[] = [];

  while (continueFlag) {
    const response = await requestWechatGateway({
      method: 'GET',
      endpoint: 'https://mp.weixin.qq.com/mp/appmsg_comment',
      query: {
        action: 'getcomment',
        scene: 0,
        appmsgid,
        idx: itemidx,
        __biz: credentialPayload.biz,
        comment_id: commentId,
        uin: credentialPayload.uin,
        key: credentialPayload.key,
        pass_ticket: encodeURIComponent(credentialPayload.pass_ticket),
        appmsg_token: encodeURIComponent(credentialPayload.appmsg_token || ''),
        wxtoken: 777,
        devicetype: 'UnifiedPCMac',
        comment_scene: 0,
        buffer,
        offset: 0,
        limit: 100,
        x5: 0,
        f: 'json',
      },
      cookieHeader: buildWechatCookieHeader(credentialPayload),
    });
    const data = await response.json();

    if (data?.base_resp?.ret !== 0) {
      throw new Error(data?.base_resp?.err_msg || 'failed to fetch comments');
    }

    responses.push(data);
    buffer = data.buffer || '';
    continueFlag = !!data.continue_flag;
  }

  return responses;
}

export async function fetchWechatCommentReplies({
  credentialPayload,
  commentId,
  contentId,
  maxReplyId,
  appmsgid,
  itemidx,
}: {
  credentialPayload: WechatCredentialPayload;
  commentId: string;
  contentId: string;
  maxReplyId: number;
  appmsgid: number;
  itemidx: number;
}) {
  const response = await requestWechatGateway({
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/mp/appmsg_comment',
    query: {
      action: 'getcommentreply',
      scene: 0,
      appmsgid,
      idx: itemidx,
      __biz: credentialPayload.biz,
      comment_id: commentId,
      uin: credentialPayload.uin,
      key: credentialPayload.key,
      pass_ticket: encodeURIComponent(credentialPayload.pass_ticket),
      appmsg_token: encodeURIComponent(credentialPayload.appmsg_token || ''),
      wxtoken: 777,
      devicetype: 'UnifiedPCMac',
      content_id: contentId,
      max_reply_id: maxReplyId,
      limit: 100,
      x5: 0,
      f: 'json',
    },
    cookieHeader: buildWechatCookieHeader(credentialPayload),
  });

  const data = await response.json();
  if (data?.base_resp?.ret !== 0) {
    throw new Error(data?.base_resp?.err_msg || 'failed to fetch comment replies');
  }

  return data;
}
