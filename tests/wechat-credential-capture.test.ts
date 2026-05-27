import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCapturedWechatCredential,
  parseWechatCredentialSetCookie,
} from '../src/shared/lib/wechat-credential-capture';

test('parseWechatCredentialSetCookie extracts appmsg token and wap sid2', () => {
  const result = parseWechatCredentialSetCookie(
    'wap_sid2=abc123; Path=/; HttpOnly, appmsg_token=hello%2Bworld; Path=/, foo=bar; Path=/'
  );

  assert.equal(result.wapSid2, 'abc123');
  assert.equal(result.appmsgToken, 'hello+world');
  assert.match(result.cookie, /wap_sid2=abc123/);
  assert.match(result.cookie, /foo=bar/);
});

test('parseWechatCredentialSetCookie handles flattened helper cookies', () => {
  const result = parseWechatCredentialSetCookie(
    'wxtokenkey=777, wxuin=670064941, devicetype=UnifiedPCMac, version=f26411f1, lang=zh_CN, appmsg_token=token123, pass_ticket=pass456, wap_sid2=sid789; Path=/, appmsg_token=token123; Path=/'
  );

  assert.equal(result.appmsgToken, 'token123');
  assert.equal(result.wapSid2, 'sid789');
  assert.match(result.cookie, /wxtokenkey=777/);
  assert.match(result.cookie, /pass_ticket=pass456/);
  assert.match(result.cookie, /wap_sid2=sid789/);
});

test('buildCapturedWechatCredential converts helper records into app payloads', () => {
  const credential = buildCapturedWechatCredential({
    url: 'https://mp.weixin.qq.com/s?__biz=MzIyMzA5NjEyMA==&uin=111&key=222&pass_ticket=333',
    set_cookie:
      'wap_sid2=abc123; Path=/; HttpOnly, appmsg_token=hello%2Bworld; Path=/, foo=bar; Path=/',
    timestamp: 1747800000000,
    name: '数字生命卡兹克',
    avatar: 'https://example.com/avatar.png',
  });

  assert.equal(credential?.biz, 'MzIyMzA5NjEyMA==');
  assert.equal(credential?.uin, '111');
  assert.equal(credential?.key, '222');
  assert.equal(credential?.pass_ticket, '333');
  assert.equal(credential?.wap_sid2, 'abc123');
  assert.equal(credential?.appmsg_token, 'hello+world');
});

test('buildCapturedWechatCredential falls back to explicit helper fields for short links', () => {
  const credential = buildCapturedWechatCredential({
    url: 'https://mp.weixin.qq.com/s/YJRfHRDZaCwcdYzxvzJTbA',
    biz: 'MzIyMzA5NjEyMA==',
    uin: '111',
    key: '222',
    pass_ticket: '333',
    set_cookie:
      'wap_sid2=abc123; Path=/; HttpOnly, appmsg_token=hello%2Bworld; Path=/, foo=bar; Path=/',
    timestamp: 1747800000000,
  });

  assert.equal(credential?.biz, 'MzIyMzA5NjEyMA==');
  assert.equal(credential?.uin, '111');
  assert.equal(credential?.key, '222');
  assert.equal(credential?.pass_ticket, '333');
  assert.equal(credential?.wap_sid2, 'abc123');
  assert.equal(credential?.appmsg_token, 'hello+world');
});

test('buildCapturedWechatCredential rejects helper records with incomplete short-link fields', () => {
  const credential = buildCapturedWechatCredential({
    url: 'https://mp.weixin.qq.com/s/YJRfHRDZaCwcdYzxvzJTbA',
    biz: '${window.biz}',
    uin: '0',
    key: '[',
    set_cookie:
      'rewardsn=; Path=/, payforreadsn=EXPIRED; Path=/; Expires=Wed, 20-May-2026 13:57:36 GMT; HttpOnly, wxtokenkey=777; Path=/; HttpOnly',
    timestamp: 1747800000000,
  });

  assert.equal(credential, null);
});
