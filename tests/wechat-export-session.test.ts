import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decryptWechatSecretPayload,
  encryptWechatSecretPayload,
} from '../src/shared/lib/wechat-crypto';
import {
  assertWechatUserSessionAccess,
  buildPendingWechatUserSession,
  completeWechatUserSessionLogin,
  readWechatSessionCookiePayload,
} from '../src/shared/services/wechat/session';

const secret = 'wechat-export-secret-12345';

test('wechat secret payloads round-trip through encryption', async () => {
  const encrypted = await encryptWechatSecretPayload(
    {
      cookieHeader: 'uuid=abc; ticket=xyz',
      rawCookies: ['uuid=abc; Path=/', 'ticket=xyz; Path=/'],
    },
    secret
  );

  const payload = await decryptWechatSecretPayload<{
    cookieHeader: string;
    rawCookies: string[];
  }>(encrypted, secret);

  assert.equal(payload.cookieHeader, 'uuid=abc; ticket=xyz');
  assert.deepEqual(payload.rawCookies, ['uuid=abc; Path=/', 'ticket=xyz; Path=/']);
});

test('pending wechat sessions start without an active token', () => {
  const session = buildPendingWechatUserSession({
    id: 'wx_session_1',
    userId: 'user_123',
  });

  assert.equal(session.status, 'pending');
  assert.equal(session.userId, 'user_123');
  assert.equal(session.token, null);
  assert.equal(session.cookieVersion, 1);
});

test('wechat session login completion promotes the session to active', async () => {
  const pendingSession = buildPendingWechatUserSession({
    id: 'wx_session_2',
    userId: 'user_456',
  });

  const completedSession = await completeWechatUserSessionLogin(
    pendingSession,
    {
      token: 'wechat-token-abc',
      cookieHeader: 'uuid=abc; ticket=xyz',
      rawCookies: ['uuid=abc; Path=/', 'ticket=xyz; Path=/'],
      loginAccountName: 'Example Account',
      expiresAt: new Date('2026-05-28T00:00:00.000Z'),
    },
    secret
  );

  assert.equal(completedSession.status, 'active');
  assert.equal(completedSession.token, 'wechat-token-abc');
  assert.equal(completedSession.loginAccountName, 'Example Account');
  assert.notEqual(completedSession.cookiesEncrypted, '');

  const cookiePayload = await readWechatSessionCookiePayload(
    completedSession,
    secret
  );

  assert.equal(cookiePayload.cookieHeader, 'uuid=abc; ticket=xyz');
});

test('wechat session access rejects the wrong user', async () => {
  const session = buildPendingWechatUserSession({
    id: 'wx_session_3',
    userId: 'user_owner',
  });

  assert.throws(
    () => assertWechatUserSessionAccess(session, 'user_intruder'),
    /no permission/i
  );
});
