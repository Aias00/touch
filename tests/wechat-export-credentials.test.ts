import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertWechatCredentialsAccess,
  buildWechatCredentialsRecord,
  hasWechatEnhancedDataReady,
  readWechatCredentialsPayload,
} from '../src/shared/services/wechat/credentials';

const secret = 'wechat-export-secret-12345';

test('wechat credentials are stored encrypted and can be read back', async () => {
  const record = await buildWechatCredentialsRecord(
    {
      id: 'wx_cred_1',
      userId: 'user_123',
      fakeid: 'gh_abcdef',
      status: 'active',
      source: 'manual',
      payload: {
        biz: 'gh_abcdef',
        uin: '12345',
        key: 'secret-key',
        pass_ticket: 'pass-ticket',
      },
    },
    secret
  );

  assert.notEqual(record.credentialsEncrypted, '');

  const payload = await readWechatCredentialsPayload<{
    biz: string;
    uin: string;
    key: string;
    pass_ticket: string;
  }>(record, secret);

  assert.equal(payload.biz, 'gh_abcdef');
  assert.equal(payload.key, 'secret-key');
});

test('wechat credentials access enforces both user and fakeid ownership', async () => {
  const record = await buildWechatCredentialsRecord(
    {
      id: 'wx_cred_2',
      userId: 'user_owner',
      fakeid: 'gh_owner',
      status: 'active',
      source: 'manual',
      payload: { biz: 'gh_owner' },
    },
    secret
  );

  assert.throws(
    () => assertWechatCredentialsAccess(record, 'user_intruder', 'gh_owner'),
    /no permission/i
  );
  assert.throws(
    () => assertWechatCredentialsAccess(record, 'user_owner', 'gh_other'),
    /invalid target account/i
  );
});

test('enhanced-data readiness only returns true for active credentials', async () => {
  const activeRecord = await buildWechatCredentialsRecord(
    {
      id: 'wx_cred_3',
      userId: 'user_ready',
      fakeid: 'gh_ready',
      status: 'active',
      source: 'manual',
      payload: { biz: 'gh_ready' },
    },
    secret
  );
  const invalidRecord = await buildWechatCredentialsRecord(
    {
      id: 'wx_cred_4',
      userId: 'user_ready',
      fakeid: 'gh_ready',
      status: 'invalid',
      source: 'manual',
      payload: { biz: 'gh_ready' },
    },
    secret
  );

  assert.equal(hasWechatEnhancedDataReady(activeRecord), true);
  assert.equal(hasWechatEnhancedDataReady(invalidRecord), false);
});
