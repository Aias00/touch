import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateWechatExportQuote,
  getDefaultWechatExportRetentionDays,
  getWechatCreditsPerCny,
} from '../src/shared/services/wechat/pricing';

test('default WeChat export retention is 7 days', () => {
  assert.equal(getDefaultWechatExportRetentionDays(), 7);
});

test('default WeChat export credits ratio is 10 credits per CNY', () => {
  assert.equal(getWechatCreditsPerCny(), 10);
});

test('markdown export applies base article cost and markdown add-on', () => {
  const quote = calculateWechatExportQuote({
    articleCount: 20,
    formats: ['markdown'],
    includeComments: false,
    includeMetadata: false,
  });

  assert.equal(quote.articleCount, 20);
  assert.equal(quote.perArticleCost, 2);
  assert.equal(quote.costCredits, 40);
});

test('html export with metadata and comments applies all approved surcharges', () => {
  const quote = calculateWechatExportQuote({
    articleCount: 20,
    formats: ['html'],
    includeComments: true,
    includeMetadata: true,
  });

  assert.equal(quote.perArticleCost, 6);
  assert.equal(quote.costCredits, 120);
});

test('multi-format exports sum format costs and round up fractional totals', () => {
  const quote = calculateWechatExportQuote({
    articleCount: 50,
    formats: ['json', 'excel'],
    includeComments: false,
    includeMetadata: true,
  });

  assert.equal(quote.perArticleCost, 3.5);
  assert.equal(quote.costCredits, 175);
});

test('minimum task charge is 10 credits', () => {
  const quote = calculateWechatExportQuote({
    articleCount: 1,
    formats: ['txt'],
    includeComments: false,
    includeMetadata: false,
  });

  assert.equal(quote.perArticleCost, 1);
  assert.equal(quote.costCredits, 10);
});
