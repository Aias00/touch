import { and, count, desc, eq, inArray, isNull, like, ne, or } from 'drizzle-orm';

import { db } from '@/core/db';
import { ClientError } from '@/shared/lib/errors';
import { wechatArticle } from '@/config/db/schema';
import { downloadWechatArticleHtml } from '@/extensions/wechat-exporter-core/downloader';
import { extractWechatArticleSummaryFromHtml } from '@/extensions/wechat-exporter-core/html';
import { md5 } from '@/shared/lib/hash';
import {
  createWechatArticle,
  findWechatArticleById,
  updateWechatArticleById,
} from '@/shared/models/wechat_article';
import {
  createWechatBoundAccount,
  findWechatBoundAccountByUserIdAndFakeid,
  updateWechatBoundAccountById,
} from '@/shared/models/wechat_bound_account';

const WECHAT_DIRECT_LINK_FAKEID = 'SINGLE_LINK';

function normalizeWechatArticleUrl(rawUrl: string) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ClientError('article url is required');
  }

  const normalized = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const parsed = new URL(normalized);
  if (parsed.hostname !== 'mp.weixin.qq.com') {
    throw new ClientError('only mp.weixin.qq.com article links are supported');
  }
  if (!parsed.pathname.startsWith('/s')) {
    throw new ClientError('only WeChat article links are supported');
  }

  parsed.hash = '';
  return parsed.toString();
}

function parseWechatArticleUrlSeed(url: string) {
  const parsed = new URL(url);
  const searchParams = parsed.searchParams;
  const fakeid = searchParams.get('__biz') || WECHAT_DIRECT_LINK_FAKEID;
  const appmsgid = Number.parseInt(
    searchParams.get('mid') || searchParams.get('appmsgid') || '0',
    10
  );
  const itemidx = Number.parseInt(
    searchParams.get('idx') || searchParams.get('itemidx') || '1',
    10
  );

  return {
    fakeid,
    appmsgid: Number.isFinite(appmsgid) ? appmsgid : 0,
    itemidx: Number.isFinite(itemidx) && itemidx > 0 ? itemidx : 1,
  };
}

function buildWechatDirectLinkArticle({
  userId,
  url,
}: {
  userId: string;
  url: string;
}) {
  const { fakeid, appmsgid, itemidx } = parseWechatArticleUrlSeed(url);
  const articleId = md5(`${userId}:${url}`);
  const aid = appmsgid > 0 ? `${appmsgid}_${itemidx}` : articleId;

  return {
    id: articleId,
    userId,
    fakeid,
    title: '未获取标题的文章链接',
    author: '',
    link: url,
    linkHash: md5(url),
    cover: null,
    digest: null,
    publishAt: null,
    isOriginal: false,
    isPaySubscribe: false,
    articleStatus: 'direct_link',
    metadataJson: JSON.stringify({
      aid,
      appmsgid,
      itemidx,
      source: 'direct_link',
      directLink: true,
    }),
    deletedAt: null,
  } as const;
}

async function enrichWechatDirectLinkArticle(url: string) {
  try {
    const html = await downloadWechatArticleHtml({ url });
    return extractWechatArticleSummaryFromHtml(html);
  } catch {
    return null;
  }
}

async function upsertWechatBoundAccountFromSummary({
  userId,
  summary,
}: {
  userId: string;
  summary: NonNullable<Awaited<ReturnType<typeof enrichWechatDirectLinkArticle>>>;
}) {
  if (!summary.fakeid || !summary.accountName) {
    return null;
  }

  const existing = await findWechatBoundAccountByUserIdAndFakeid(
    userId,
    summary.fakeid
  );

  if (!existing) {
    return createWechatBoundAccount({
      id: md5(`${userId}:${summary.fakeid}`),
      userId,
      fakeid: summary.fakeid,
      nickname: summary.accountName,
      alias: summary.accountAlias || '',
      avatar: summary.accountAvatar || null,
      description: summary.accountDescription || null,
      isActive: true,
      lastSyncedAt: null,
      deletedAt: null,
    });
  }

  return updateWechatBoundAccountById(existing.id, {
    nickname: summary.accountName,
    alias: summary.accountAlias || existing.alias,
    avatar: summary.accountAvatar || existing.avatar,
    description: summary.accountDescription || existing.description,
    isActive: true,
    deletedAt: null,
  });
}

export async function upsertWechatArticleLinkForUser({
  userId,
  url,
}: {
  userId: string;
  url: string;
}) {
  const normalizedUrl = normalizeWechatArticleUrl(url);
  const nextArticle = buildWechatDirectLinkArticle({
    userId,
    url: normalizedUrl,
  });
  const summary = await enrichWechatDirectLinkArticle(normalizedUrl);
  if (summary) {
    await upsertWechatBoundAccountFromSummary({
      userId,
      summary,
    });
  }
  const metadataSeed =
    summary?.metadataSeed || JSON.parse(nextArticle.metadataJson);
  const enrichedArticle = {
    ...nextArticle,
    fakeid: summary?.fakeid || nextArticle.fakeid,
    title: summary?.title || nextArticle.title,
    author: summary?.author || nextArticle.author,
    cover: summary?.cover || nextArticle.cover,
    digest: summary?.digest || nextArticle.digest,
    publishAt: summary?.publishAt || nextArticle.publishAt,
    isOriginal: summary?.isOriginal ?? nextArticle.isOriginal,
    isPaySubscribe: summary?.isPaySubscribe ?? nextArticle.isPaySubscribe,
    metadataJson: JSON.stringify({
      ...metadataSeed,
      accountName: summary?.accountName || '',
      source: 'direct_link',
      directLink: true,
    }),
  } as const;
  const existing = await findWechatArticleById(nextArticle.id);

  if (!existing) {
    return createWechatArticle(enrichedArticle);
  }

  return updateWechatArticleById(existing.id, {
    fakeid: enrichedArticle.fakeid,
    title: enrichedArticle.title,
    author: enrichedArticle.author,
    cover: enrichedArticle.cover,
    digest: enrichedArticle.digest,
    publishAt: enrichedArticle.publishAt,
    isOriginal: enrichedArticle.isOriginal,
    isPaySubscribe: enrichedArticle.isPaySubscribe,
    link: enrichedArticle.link,
    linkHash: enrichedArticle.linkHash,
    articleStatus: enrichedArticle.articleStatus,
    metadataJson: enrichedArticle.metadataJson,
    deletedAt: null,
  });
}

export function isWechatDirectLinkArticle(fakeid: string) {
  return fakeid === WECHAT_DIRECT_LINK_FAKEID;
}

export async function getWechatArticlesForUser({
  userId,
  articleIds,
  fakeid,
  keyword,
  title,
  author,
  isOriginal,
  isPaySubscribe,
  articleType,
  page = 1,
  limit = 30,
}: {
  userId: string;
  articleIds?: string[];
  fakeid?: string;
  keyword?: string;
  title?: string;
  author?: string;
  isOriginal?: boolean;
  isPaySubscribe?: boolean;
  articleType?: 'direct_link' | 'synced';
  page?: number;
  limit?: number;
}) {
  const conditions = [
    eq(wechatArticle.userId, userId),
    isNull(wechatArticle.deletedAt),
    fakeid ? eq(wechatArticle.fakeid, fakeid) : undefined,
    articleIds?.length ? inArray(wechatArticle.id, articleIds) : undefined,
    keyword
      ? or(
          like(wechatArticle.title, `%${keyword}%`),
          like(wechatArticle.author, `%${keyword}%`)
        )
      : undefined,
    title ? like(wechatArticle.title, `%${title}%`) : undefined,
    author ? like(wechatArticle.author, `%${author}%`) : undefined,
    articleType === 'direct_link'
      ? eq(wechatArticle.articleStatus, 'direct_link')
      : articleType === 'synced'
        ? ne(wechatArticle.articleStatus, 'direct_link')
        : undefined,
    typeof isOriginal === 'boolean'
      ? eq(wechatArticle.isOriginal, isOriginal)
      : undefined,
    typeof isPaySubscribe === 'boolean'
      ? eq(wechatArticle.isPaySubscribe, isPaySubscribe)
      : undefined,
  ];

  return db()
    .select()
    .from(wechatArticle)
    .where(and(...conditions))
    .orderBy(desc(wechatArticle.publishAt), desc(wechatArticle.createdAt))
    .limit(limit)
    .offset((page - 1) * limit);
}

export async function getWechatArticlesCountForUser({
  userId,
  fakeid,
  keyword,
  title,
  author,
  isOriginal,
  isPaySubscribe,
  articleType,
}: {
  userId: string;
  fakeid?: string;
  keyword?: string;
  title?: string;
  author?: string;
  isOriginal?: boolean;
  isPaySubscribe?: boolean;
  articleType?: 'direct_link' | 'synced';
}) {
  const [result] = await db()
    .select({ count: count() })
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        isNull(wechatArticle.deletedAt),
        fakeid ? eq(wechatArticle.fakeid, fakeid) : undefined,
        keyword
          ? or(
              like(wechatArticle.title, `%${keyword}%`),
              like(wechatArticle.author, `%${keyword}%`)
            )
          : undefined,
        title ? like(wechatArticle.title, `%${title}%`) : undefined,
        author ? like(wechatArticle.author, `%${author}%`) : undefined,
        articleType === 'direct_link'
          ? eq(wechatArticle.articleStatus, 'direct_link')
          : articleType === 'synced'
            ? ne(wechatArticle.articleStatus, 'direct_link')
            : undefined,
        typeof isOriginal === 'boolean'
          ? eq(wechatArticle.isOriginal, isOriginal)
          : undefined,
        typeof isPaySubscribe === 'boolean'
          ? eq(wechatArticle.isPaySubscribe, isPaySubscribe)
          : undefined
      )
    );

  return result?.count || 0;
}

export async function getWechatArticleCountsByFakeidForUser(userId: string) {
  const rows = await db()
    .select({
      fakeid: wechatArticle.fakeid,
      count: count(),
    })
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        isNull(wechatArticle.deletedAt)
      )
    )
    .groupBy(wechatArticle.fakeid);

  return Object.fromEntries(
    rows.map((row: (typeof rows)[number]) => [
      String(row.fakeid),
      Number(row.count || 0),
    ])
  );
}
