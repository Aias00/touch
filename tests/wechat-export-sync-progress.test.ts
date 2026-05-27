import test from 'node:test';
import assert from 'node:assert/strict';

import {
  completeWechatAccountSyncProgress,
  failWechatAccountSyncProgress,
  getWechatAccountSyncProgress,
  startWechatAccountSyncProgress,
  updateWechatAccountSyncProgress,
} from '../src/shared/services/wechat/sync-progress';

test('wechat account sync progress tracks processed and total counts', () => {
  startWechatAccountSyncProgress({
    userId: 'user_1',
    fakeid: 'gh_1',
  });

  updateWechatAccountSyncProgress({
    userId: 'user_1',
    fakeid: 'gh_1',
    totalCount: 619,
    processedCount: 120,
    syncedCount: 120,
  });

  const progress = getWechatAccountSyncProgress('user_1', 'gh_1');

  assert.equal(progress?.status, 'running');
  assert.equal(progress?.totalCount, 619);
  assert.equal(progress?.processedCount, 120);
  assert.equal(progress?.progressPercent, 19);
});

test('wechat account sync progress marks completion with 100 percent', () => {
  completeWechatAccountSyncProgress({
    userId: 'user_2',
    fakeid: 'gh_2',
    totalCount: 10,
    processedCount: 10,
    syncedCount: 10,
  });

  const progress = getWechatAccountSyncProgress('user_2', 'gh_2');

  assert.equal(progress?.status, 'completed');
  assert.equal(progress?.progressPercent, 100);
});

test('wechat account sync progress can start from an existing processed offset', () => {
  startWechatAccountSyncProgress({
    userId: 'user_resume',
    fakeid: 'gh_resume',
    totalCount: 698,
    processedCount: 619,
    syncedCount: 619,
  });

  const progress = getWechatAccountSyncProgress('user_resume', 'gh_resume');

  assert.equal(progress?.status, 'running');
  assert.equal(progress?.processedCount, 619);
  assert.equal(progress?.syncedCount, 619);
  assert.equal(progress?.progressPercent, 89);
});

test('wechat account sync progress captures failure messages', () => {
  failWechatAccountSyncProgress({
    userId: 'user_3',
    fakeid: 'gh_3',
    errorMessage: 'sync failed',
  });

  const progress = getWechatAccountSyncProgress('user_3', 'gh_3');

  assert.equal(progress?.status, 'failed');
  assert.equal(progress?.errorMessage, 'sync failed');
});
