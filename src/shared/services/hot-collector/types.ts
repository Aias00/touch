export interface HotCollectorSourceConfig {
  sourceId: string;
  adapterKind: 'rss-generic' | 'mp-hot-snapshot';
  title: string;
  description?: string;
  enabled: boolean;
  baseUrl?: string;
  seedUrls: string[];
  config: {
    timeoutSeconds?: number;
    freshnessHours?: number;
    category?: string;
    trustedArticleHosts?: string[];
    trustedAccountHosts?: string[];
    resolveDetailLinks?: boolean;
  };
}

export interface RawCollectItem {
  externalId: string;
  canonicalUrl?: string;
  title: string;
  summary?: string;
  publishedAt?: Date;
  author?: string;
  contentType: string;
  tags: string[];
  rawRef: Record<string, unknown>;
}

export interface NormalizedHotItem extends RawCollectItem {
  sourceId: string;
  contentHash: string;
  metrics: {
    hotScore: number;
    reason: string;
    sourceCategory: string;
    sourceCategoryLabel: string;
    [key: string]: unknown;
  };
}

export interface CollectSummary {
  total: number;
  inserted: number;
  updated: number;
  error?: string;
}
