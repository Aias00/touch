import { Configs, getAllConfigs } from '@/shared/models/config';

export type WechatExportFormat =
  | 'txt'
  | 'json'
  | 'markdown'
  | 'excel'
  | 'html'
  | 'docx';

export interface WechatExportQuoteInput {
  articleCount: number;
  formats: WechatExportFormat[];
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays?: number;
}

export interface WechatExportPricingConfig {
  defaultRetentionDays: number;
  allowedRetentionDays: number[];
  creditsPerCny: number;
  baseArticleCost: number;
  formatCosts: Record<WechatExportFormat, number>;
  metadataCost: number;
  commentCost: number;
  minimumTaskCredits: number;
}

export interface WechatExportQuote {
  articleCount: number;
  formats: WechatExportFormat[];
  includeComments: boolean;
  includeMetadata: boolean;
  retentionDays: number;
  perArticleCost: number;
  costCredits: number;
}

const DEFAULT_RETENTION_DAYS = 7;
const DEFAULT_ALLOWED_RETENTION_DAYS = [7, 30];
const DEFAULT_CREDITS_PER_CNY = 10;
const DEFAULT_MINIMUM_TASK_CREDITS = 10;

const DEFAULT_PRICING_CONFIG: WechatExportPricingConfig = {
  defaultRetentionDays: DEFAULT_RETENTION_DAYS,
  allowedRetentionDays: DEFAULT_ALLOWED_RETENTION_DAYS,
  creditsPerCny: DEFAULT_CREDITS_PER_CNY,
  baseArticleCost: 1,
  formatCosts: {
    txt: 0,
    json: 0.5,
    markdown: 1,
    excel: 1,
    html: 2,
    docx: 2,
  },
  metadataCost: 1,
  commentCost: 2,
  minimumTaskCredits: DEFAULT_MINIMUM_TASK_CREDITS,
};

function parseNumberSetting(
  rawValue: string | undefined,
  fallbackValue: number
): number {
  if (!rawValue) {
    return fallbackValue;
  }

  const parsedValue = Number.parseFloat(String(rawValue).trim());
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue;
}

function parseAllowedRetentionDays(rawValue: string | undefined): number[] {
  if (!rawValue) {
    return DEFAULT_ALLOWED_RETENTION_DAYS;
  }

  const parsedDays = String(rawValue)
    .split(',')
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((item) => Number.isInteger(item) && item > 0);

  return parsedDays.length > 0 ? parsedDays : DEFAULT_ALLOWED_RETENTION_DAYS;
}

function normalizeFormats(
  formats: WechatExportFormat[]
): WechatExportFormat[] {
  return [...new Set(formats)].filter(
    (format): format is WechatExportFormat =>
      format in DEFAULT_PRICING_CONFIG.formatCosts
  );
}

export function getDefaultWechatExportRetentionDays(): number {
  return DEFAULT_RETENTION_DAYS;
}

export function getWechatCreditsPerCny(): number {
  return DEFAULT_CREDITS_PER_CNY;
}

export function resolveWechatExportPricingConfig(
  configs?: Configs
): WechatExportPricingConfig {
  const allowedRetentionDays = parseAllowedRetentionDays(
    configs?.wechat_export_allowed_retention_days
  );
  const defaultRetentionDays = Number.parseInt(
    configs?.wechat_export_default_retention_days || '',
    10
  );
  const safeDefaultRetentionDays = allowedRetentionDays.includes(
    defaultRetentionDays
  )
    ? defaultRetentionDays
    : DEFAULT_RETENTION_DAYS;

  return {
    defaultRetentionDays: safeDefaultRetentionDays,
    allowedRetentionDays,
    creditsPerCny: parseNumberSetting(
      configs?.wechat_export_credit_ratio_cny,
      DEFAULT_CREDITS_PER_CNY
    ),
    baseArticleCost: parseNumberSetting(
      configs?.wechat_export_base_article_cost,
      DEFAULT_PRICING_CONFIG.baseArticleCost
    ),
    formatCosts: {
      txt: parseNumberSetting(
        configs?.wechat_export_format_cost_txt,
        DEFAULT_PRICING_CONFIG.formatCosts.txt
      ),
      json: parseNumberSetting(
        configs?.wechat_export_format_cost_json,
        DEFAULT_PRICING_CONFIG.formatCosts.json
      ),
      markdown: parseNumberSetting(
        configs?.wechat_export_format_cost_markdown,
        DEFAULT_PRICING_CONFIG.formatCosts.markdown
      ),
      excel: parseNumberSetting(
        configs?.wechat_export_format_cost_excel,
        DEFAULT_PRICING_CONFIG.formatCosts.excel
      ),
      html: parseNumberSetting(
        configs?.wechat_export_format_cost_html,
        DEFAULT_PRICING_CONFIG.formatCosts.html
      ),
      docx: parseNumberSetting(
        configs?.wechat_export_format_cost_docx,
        DEFAULT_PRICING_CONFIG.formatCosts.docx
      ),
    },
    metadataCost: parseNumberSetting(
      configs?.wechat_export_metadata_cost,
      DEFAULT_PRICING_CONFIG.metadataCost
    ),
    commentCost: parseNumberSetting(
      configs?.wechat_export_comment_cost,
      DEFAULT_PRICING_CONFIG.commentCost
    ),
    minimumTaskCredits: DEFAULT_MINIMUM_TASK_CREDITS,
  };
}

export async function getWechatExportPricingConfig(): Promise<WechatExportPricingConfig> {
  const configs = await getAllConfigs();
  return resolveWechatExportPricingConfig(configs);
}

export function calculateWechatExportQuote(
  input: WechatExportQuoteInput,
  config: WechatExportPricingConfig = DEFAULT_PRICING_CONFIG
): WechatExportQuote {
  const articleCount = Math.max(0, Math.trunc(input.articleCount));
  const formats = normalizeFormats(input.formats);
  const retentionDays =
    input.retentionDays &&
    config.allowedRetentionDays.includes(input.retentionDays)
      ? input.retentionDays
      : config.defaultRetentionDays;

  const formatCost = formats.reduce(
    (totalCost, format) => totalCost + config.formatCosts[format],
    0
  );
  const metadataCost = input.includeMetadata ? config.metadataCost : 0;
  const commentCost = input.includeComments ? config.commentCost : 0;
  const perArticleCost =
    config.baseArticleCost + formatCost + metadataCost + commentCost;
  const computedCredits = Math.ceil(articleCount * perArticleCost);
  const costCredits = Math.max(config.minimumTaskCredits, computedCredits);

  return {
    articleCount,
    formats,
    includeComments: input.includeComments,
    includeMetadata: input.includeMetadata,
    retentionDays,
    perArticleCost,
    costCredits,
  };
}

// Reuse the repository's existing onboarding-credit path:
// - src/shared/services/settings.ts exposes initial_credits_*
// - src/core/auth/config.ts already calls grantCreditsForNewUser
// This module only prices export tasks and should not create a second
// "gift credits for new users" mechanism.
