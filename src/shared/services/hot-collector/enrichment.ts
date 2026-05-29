import type { HotCollectorSourceConfig, NormalizedHotItem, RawCollectItem } from './types';

const CATEGORY_LABELS: Record<string, string> = {
  official: '官方信源',
  blog: '博客文章',
  wechat: '公众号榜单',
  sample: '样例来源',
  mock: '框架验证',
  generic: '通用来源',
};

const CATEGORY_SCORES: Record<string, number> = {
  official: 22,
  blog: 14,
  wechat: 18,
  sample: 10,
  mock: 2,
  generic: 8,
};

const KEYWORD_BONUSES: Record<string, number> = {
  发布: 6,
  上线: 6,
  更新: 5,
  release: 6,
  launch: 6,
  ship: 5,
  introducing: 5,
};

function inferCategory(source: HotCollectorSourceConfig): string {
  const configured = (source.config.category || '').trim().toLowerCase();
  if (configured in CATEGORY_LABELS) {
    return configured;
  }
  if (source.adapterKind === 'mp-hot-snapshot') {
    return 'wechat';
  }
  return 'generic';
}

function freshnessSignal(publishedAt: Date | undefined): [number, string] {
  if (!publishedAt) return [2, '时间未知'];
  const deltaDays = (Date.now() - publishedAt.getTime()) / 86400000;
  if (deltaDays <= 1) return [18, '当日热点'];
  if (deltaDays <= 3) return [14, '近 3 天内'];
  if (deltaDays <= 7) return [10, '近 7 天内'];
  if (deltaDays <= 30) return [6, '近 30 天内'];
  return [2, '较早内容'];
}

function keywordBonus(item: RawCollectItem): [number, string | null] {
  const haystack = `${item.title} ${item.summary || ''}`.toLowerCase();
  for (const [kw, score] of Object.entries(KEYWORD_BONUSES)) {
    if (haystack.includes(kw.toLowerCase())) {
      return [score, `命中关键词"${kw}"`];
    }
  }
  return [0, null];
}

export function enrichItem(
  source: HotCollectorSourceConfig,
  item: RawCollectItem
): NormalizedHotItem {
  const category = inferCategory(source);
  const categoryLabel = CATEGORY_LABELS[category] ?? '通用来源';
  const [freshnessScore, freshnessLabel] = freshnessSignal(item.publishedAt);
  const [kwScore, kwLabel] = keywordBonus(item);
  const tagScore = Math.min(item.tags.length, 4) * 3;
  const summaryLen = (item.summary || '').length;
  const summaryScore = summaryLen >= 80 ? 6 : summaryLen > 0 ? 3 : 0;

  const hotScore = Math.min(
    99,
    40 + (CATEGORY_SCORES[category] ?? 8) + freshnessScore + kwScore + tagScore + summaryScore
  );

  const reasonParts = [categoryLabel, freshnessLabel];
  if (item.tags.length > 0) reasonParts.push(`${Math.min(item.tags.length, 4)} 个标签信号`);
  if (kwLabel) reasonParts.push(kwLabel);

  return {
    ...item,
    sourceId: source.sourceId,
    contentHash: item.rawRef._contentHash as string ?? '',
    metrics: {
      hotScore,
      reason: reasonParts.join(' · '),
      sourceCategory: category,
      sourceCategoryLabel: categoryLabel,
    },
  };
}
