import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertWechatArticleOwnership,
  assertWechatEnhancedDataCoverage,
} from '../src/shared/services/wechat/tasks';

test('wechat article ownership rejects articles from another user', () => {
  assert.throws(
    () =>
      assertWechatArticleOwnership(
        [
          { id: 'article_1', userId: 'user_owner' },
          { id: 'article_2', userId: 'user_intruder' },
        ],
        'user_owner'
      ),
    /selected article ids do not belong to the current user/i
  );
});

test('wechat enhanced data coverage requires active credentials for every account', () => {
  assert.throws(
    () =>
      assertWechatEnhancedDataCoverage({
        includeComments: true,
        includeMetadata: false,
        selectedArticles: [
          { id: 'article_1', fakeid: 'gh_a' },
          { id: 'article_2', fakeid: 'gh_b' },
        ],
        credentialSummaries: [
          { fakeid: 'gh_a', ready: true },
          { fakeid: 'gh_b', ready: false },
        ],
      }),
    /missing active wechat credentials/i
  );
});

test('wechat enhanced data coverage is skipped when no enhanced data was requested', () => {
  assert.doesNotThrow(() =>
    assertWechatEnhancedDataCoverage({
      includeComments: false,
      includeMetadata: false,
      selectedArticles: [{ id: 'article_1', fakeid: 'gh_a' }],
      credentialSummaries: [],
    })
  );
});
