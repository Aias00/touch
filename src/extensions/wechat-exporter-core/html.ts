import * as cheerio from 'cheerio';

import { WechatExportMetadata } from '@/extensions/wechat-exporter-core/exporter';

function parseMetric(html: string, field: string): number {
  const patterns = [
    new RegExp(`${field}:\\s*'(?<value>\\d+)'\\s*\\*\\s*1`),
    new RegExp(`"${field}"\\s*:\\s*(?<value>\\d+)`),
    new RegExp(`${field}\\s*=\\s*(?<value>\\d+)`),
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    const value = match?.groups?.value || match?.[1];
    if (value) {
      const parsed = Number.parseInt(value, 10);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return 0;
}

export function extractWechatMetadataFromHtml(
  html: string
): WechatExportMetadata {
  return {
    readNum: parseMetric(html, 'read_num'),
    oldLikeNum: parseMetric(html, 'old_like_count'),
    shareNum: parseMetric(html, 'share_count'),
    likeNum: parseMetric(html, 'like_count'),
    commentNum: parseMetric(html, 'comment_count'),
  };
}

function parseWechatAssignedObjectSource(
  scriptContent: string,
  assignmentPrefix: string
) {
  const prefixIndex = scriptContent.indexOf(assignmentPrefix);
  if (prefixIndex === -1) {
    return null;
  }

  const objectStartIndex = scriptContent.indexOf('{', prefixIndex);
  if (objectStartIndex === -1) {
    return null;
  }

  let braceDepth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inTemplateString = false;
  let isEscaped = false;

  for (let index = objectStartIndex; index < scriptContent.length; index += 1) {
    const currentChar = scriptContent[index];

    if (isEscaped) {
      isEscaped = false;
      continue;
    }

    if (currentChar === '\\') {
      isEscaped = true;
      continue;
    }

    if (!inDoubleQuote && !inTemplateString && currentChar === "'") {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (!inSingleQuote && !inTemplateString && currentChar === '"') {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && currentChar === '`') {
      inTemplateString = !inTemplateString;
      continue;
    }

    if (inSingleQuote || inDoubleQuote || inTemplateString) {
      continue;
    }

    if (currentChar === '{') {
      braceDepth += 1;
      continue;
    }

    if (currentChar === '}') {
      braceDepth -= 1;
      if (braceDepth === 0) {
        return scriptContent.slice(objectStartIndex, index + 1);
      }
    }
  }

  return null;
}

function parseWechatCgiDataNew(html: string) {
  const $ = cheerio.load(html);
  const targetScript = $('script[type="text/javascript"][h5only]')
    .toArray()
    .map((element) => $(element).html() || '')
    .find((content) => content.includes('window.cgiDataNew = '));

  if (!targetScript) {
    return null;
  }

  const objectSource = parseWechatAssignedObjectSource(
    targetScript,
    'window.cgiDataNew = '
  );
  if (!objectSource) {
    return null;
  }

  try {
    return Function(`return (${objectSource});`)();
  } catch {
    return null;
  }
}

function extractWechatBizFromHtml(html: string) {
  const patterns = [
    /window\.biz\s*=\s*["']([^"']+)["']/,
    /var biz = ["']([^"']+)["']/,
    /"biz"\s*:\s*["']([^"']+)["']/,
    /__biz=([^&"'<>]+)/,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return '';
}

function normalizeWechatBiz(value: string) {
  const normalizedValue = String(value || '').trim();
  if (!normalizedValue) {
    return '';
  }
  if (normalizedValue.includes('${') || normalizedValue.includes('window.')) {
    return '';
  }
  return normalizedValue;
}

function normalizeWechatUnixTimestamp(value: unknown) {
  const numericValue = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(numericValue)) {
    return 0;
  }

  // Reject obvious non-timestamps like "2024" to avoid rendering 1970 dates.
  return numericValue >= 1_000_000_000 ? numericValue : 0;
}

export interface WechatArticleSummary {
  title: string;
  author: string;
  accountName: string;
  accountAlias: string;
  accountAvatar: string;
  accountDescription: string;
  publishAt: Date | null;
  fakeid: string;
  isOriginal: boolean;
  isPaySubscribe: boolean;
  cover?: string;
  digest?: string;
  metadataSeed?: {
    aid: string;
    appmsgid: number;
    itemidx: number;
    createTime: number;
    copyrightStat: number;
  };
}

export function extractWechatArticleSummaryFromHtml(
  html: string
): WechatArticleSummary {
  const $ = cheerio.load(html);
  const cgiData = parseWechatCgiDataNew(html);

  const domTitle =
    $('#activity-name').text().trim() ||
    $('meta[property="og:title"]').attr('content') ||
    '';
  const domAuthor =
    $('#js_author_name_text').text().trim() ||
    $('#js_author_name').text().trim() ||
    '';
  const domAccountName = $('#js_name').text().trim() || domAuthor;
  const domAccountAlias =
    $('mp-common-profile').attr('data-alias') ||
    '';
  const domAccountAvatar =
    $('mp-common-profile').attr('data-headimg') ||
    String(cgiData?.round_head_img || cgiData?.hd_head_img || '');
  const domAccountDescription =
    $('mp-common-profile').attr('data-signature') ||
    '';
  const domDigest =
    $('meta[property="og:description"]').attr('content') ||
    '';
  const domCover =
    $('#js_cover').attr('data-src') ||
    $('meta[property="og:image"]').attr('content') ||
    '';

  let publishAt: Date | null = null;
  const createTime = normalizeWechatUnixTimestamp(
    cgiData?.create_time || cgiData?.publish_time || 0
  );
  if (Number.isFinite(createTime) && createTime > 0) {
    publishAt = new Date(createTime * 1000);
  }

  const appmsgid = Number.parseInt(
    String(cgiData?.appmsgid || cgiData?.mid || 0),
    10
  );
  const itemidx = Number.parseInt(
    String(cgiData?.itemidx || cgiData?.idx || 1),
    10
  );

  return {
    title: String(cgiData?.title || cgiData?.msg_title || domTitle || '未获取标题的文章链接'),
    author: String(cgiData?.author || cgiData?.nick_name || domAuthor || ''),
    accountName: String(cgiData?.nick_name || domAccountName || ''),
    accountAlias: String(domAccountAlias || ''),
    accountAvatar: String(domAccountAvatar || ''),
    accountDescription: String(domAccountDescription || ''),
    publishAt,
    fakeid: normalizeWechatBiz(
      String(cgiData?.biz || extractWechatBizFromHtml(html) || '')
    ),
    isOriginal: Number(cgiData?.copyright_stat || 0) === 11,
    isPaySubscribe: Number(cgiData?.is_pay_subscribe || 0) === 1,
    cover: domCover || undefined,
    digest: String(cgiData?.digest || domDigest || '') || undefined,
    metadataSeed:
      Number.isFinite(appmsgid) && appmsgid > 0
        ? {
            aid: String(cgiData?.aid || `${appmsgid}_${itemidx || 1}`),
            appmsgid,
            itemidx: Number.isFinite(itemidx) && itemidx > 0 ? itemidx : 1,
            createTime: Number.isFinite(createTime) ? createTime : 0,
            copyrightStat: Number(cgiData?.copyright_stat || 0),
          }
        : undefined,
  };
}
