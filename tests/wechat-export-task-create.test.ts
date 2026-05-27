import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildWechatExportTaskDraft,
  normalizeWechatExportTaskFormats,
} from '../src/shared/services/wechat/tasks';

test('wechat export task draft persists the resolved quote', () => {
  const draft = buildWechatExportTaskDraft({
    id: 'task_123',
    userId: 'user_123',
    articleIds: ['article_1', 'article_2'],
    formats: ['markdown', 'html', 'markdown'],
    includeComments: true,
    includeMetadata: false,
    retentionDays: 7,
    quote: {
      articleCount: 2,
      formats: ['markdown', 'html'],
      includeComments: true,
      includeMetadata: false,
      retentionDays: 7,
      perArticleCost: 5,
      costCredits: 10,
    },
  });

  assert.equal(draft.selectedArticleCount, 2);
  assert.equal(draft.costCredits, 10);
  assert.equal(draft.retentionDays, 7);
  assert.equal(draft.formatsJson, JSON.stringify(['markdown', 'html']));

  const payload = JSON.parse(draft.payloadJson);
  assert.deepEqual(payload.articleIds, ['article_1', 'article_2']);
  assert.equal(payload.includeComments, true);
});

test('wechat export task format normalization removes duplicates and unsupported formats', () => {
  const formats = normalizeWechatExportTaskFormats([
    'html',
    'markdown',
    'html',
    'pdf',
    'excel',
  ]);

  assert.deepEqual(formats, ['html', 'markdown', 'excel']);
});
