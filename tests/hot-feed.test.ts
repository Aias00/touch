import test from 'node:test';
import assert from 'node:assert/strict';

import {
  filterHotFeedItemsByQuery,
  groupHotFeedItemsByDay,
  HotFeedItem,
  normalizeHotFeedItemsPayload,
} from '../src/shared/services/hot-feed';

const items: HotFeedItem[] = [
  {
    day: '5月7日',
    time: '20:43',
    source: '向阳乔木',
    handle: '@vista8',
    badge: '精选',
    score: 74,
    title: '',
    body: '开源，通通开源，哈哈哈。',
    quoted: '提示词开源',
    reason: '适合内容运营和 GEO 从业者参考。',
    tags: ['开源生态', '搜索'],
    hasMedia: true,
    link: 'https://x.com/example/1',
  },
  {
    day: '5月8日',
    time: '10:20',
    source: 'IT之家（RSS）',
    handle: '',
    badge: '精选',
    score: 70,
    title: '全国首例 AI 短剧侵权刑事案一审宣判',
    body: '',
    quoted: '',
    reason: '和政策监管有关。',
    tags: ['政策/监管', '视频'],
    hasMedia: false,
    link: 'https://example.com/2',
  },
];

test('hot feed query matches body, title, source and tags', () => {
  assert.equal(filterHotFeedItemsByQuery(items, '开源').length, 1);
  assert.equal(filterHotFeedItemsByQuery(items, '短剧').length, 1);
  assert.equal(filterHotFeedItemsByQuery(items, 'IT之家').length, 1);
  assert.equal(filterHotFeedItemsByQuery(items, '政策/监管').length, 1);
  assert.equal(filterHotFeedItemsByQuery(items, '不存在').length, 0);
});

test('hot feed items can be grouped by day', () => {
  const groups = groupHotFeedItemsByDay(items);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.[0], '5月7日');
  assert.equal(groups[1]?.[0], '5月8日');
});

test('hot feed payload normalization supports hot backend /api/feed responses', () => {
  const payload = {
    source: 'sqlite',
    count: 1,
    total_count: 1,
    page: 1,
    page_size: 1,
    has_next: false,
    items: [
      {
        day: '5月9日',
        time: '12:30',
        source: 'Anthropic',
        sourceId: 'anthropic-blog-rss',
        sourceTitle: 'Anthropic Blog RSS',
        handle: '',
        badge: '采集',
        score: '88',
        title: 'Claude 新动态',
        body: '新版模型与产品更新。',
        quoted: '',
        reason: '值得关注。',
        tags: ['Claude', 'Anthropic'],
        hasMedia: false,
        link: 'https://example.com/hot-feed',
        origin: 'collected',
        publishedAt: '2026-05-09T12:30:00+00:00',
      },
    ],
  };

  const normalized = normalizeHotFeedItemsPayload(payload);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0]?.title, 'Claude 新动态');
  assert.equal(normalized[0]?.score, 88);
  assert.equal(normalized[0]?.tags.includes('Anthropic'), true);
});
