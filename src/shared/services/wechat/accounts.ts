import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { ClientError } from '@/shared/lib/errors';
import { wechatArticle, wechatBoundAccount } from '@/config/db/schema';
import { md5 } from '@/shared/lib/hash';
import {
  createWechatBoundAccount,
  findWechatBoundAccountByUserIdAndFakeid,
  updateWechatBoundAccountById,
} from '@/shared/models/wechat_bound_account';
import {
  buildWechatCookieHeaderFromSetCookies,
  requestWechatGateway,
} from '@/shared/services/wechat/gateway';
import {
  getWechatActiveSession,
  readWechatSessionCookiePayload,
} from '@/shared/services/wechat/session';
import { envConfigs } from '@/config';
import {
  completeWechatAccountSyncProgress,
  failWechatAccountSyncProgress,
  startWechatAccountSyncProgress,
  updateWechatAccountSyncProgress,
} from '@/shared/services/wechat/sync-progress';

export interface WechatAccountSearchResult {
  fakeid: string;
  nickname: string;
  alias: string;
  avatar: string;
  signature: string;
}

interface WechatSearchBizResponse {
  base_resp: {
    ret: number;
    err_msg: string;
  };
  list: Array<{
    fakeid: string;
    nickname: string;
    alias: string;
    round_head_img: string;
    signature: string;
  }>;
  total: number;
}

interface WechatAppMsgPublishResponse {
  base_resp: {
    ret: number;
    err_msg: string;
  };
  publish_page: string;
}

interface WechatPublishInfo {
  appmsgex: Array<{
    aid: string;
    appmsgid?: number;
    author_name: string;
    cover: string;
    create_time: number;
    digest: string;
    is_deleted: boolean;
    is_pay_subscribe: number;
    itemidx?: number;
    link: string;
    title: string;
    copyright_stat?: number;
  }>;
}

interface WechatPublishPage {
  publish_list: Array<{
    publish_info?: string;
  }>;
  total_count: number;
}

function getWechatSecret(): string {
  return envConfigs.auth_secret || '';
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getWechatSessionContext(userId: string) {
  const session = await getWechatActiveSession(userId);
  const cookiePayload = await readWechatSessionCookiePayload(
    session,
    getWechatSecret()
  );

  return {
    session,
    cookieHeader: cookiePayload.cookieHeader,
  };
}

export async function searchWechatAccounts({
  userId,
  keyword,
  begin = 0,
  size = 5,
}: {
  userId: string;
  keyword: string;
  begin?: number;
  size?: number;
}) {
  const { session, cookieHeader } = await getWechatSessionContext(userId);

  const response = await requestWechatGateway({
    method: 'GET',
    endpoint: 'https://mp.weixin.qq.com/cgi-bin/searchbiz',
    query: {
      action: 'search_biz',
      begin,
      count: size,
      query: keyword,
      token: session.token || '',
      lang: 'zh_CN',
      f: 'json',
      ajax: 1,
    },
    cookieHeader,
  });
  const data = (await response.json()) as WechatSearchBizResponse;
  if (data?.base_resp?.ret !== 0) {
    throw new ClientError(data?.base_resp?.err_msg || 'search wechat accounts failed');
  }

  return {
    total: data.total || 0,
    items: (data.list || []).map((item) => ({
      fakeid: item.fakeid,
      nickname: item.nickname,
      alias: item.alias,
      avatar: item.round_head_img,
      signature: item.signature,
    })),
  };
}

export async function bindWechatAccount({
  userId,
  account,
}: {
  userId: string;
  account: WechatAccountSearchResult;
}) {
  const existing = await findWechatBoundAccountByUserIdAndFakeid(
    userId,
    account.fakeid
  );

  if (!existing) {
    return createWechatBoundAccount({
      id: md5(`${userId}:${account.fakeid}`),
      userId,
      fakeid: account.fakeid,
      nickname: account.nickname,
      alias: account.alias || '',
      avatar: account.avatar,
      description: account.signature,
      isActive: true,
      lastSyncedAt: null,
      deletedAt: null,
    });
  }

  return updateWechatBoundAccountById(existing.id, {
    nickname: account.nickname,
    alias: account.alias || '',
    avatar: account.avatar,
    description: account.signature,
    isActive: true,
    deletedAt: null,
  });
}

function mapWechatArticleRecord({
  userId,
  fakeid,
  article,
}: {
  userId: string;
  fakeid: string;
  article: WechatPublishInfo['appmsgex'][number];
}) {
  const articleId = md5(`${userId}:${article.link}`);

  return {
    id: articleId,
    userId,
    fakeid,
    title: article.title,
    author: article.author_name || '',
    link: article.link,
    linkHash: md5(article.link),
    cover: article.cover,
    digest: article.digest,
    publishAt: article.create_time
      ? new Date(article.create_time * 1000)
      : null,
    isOriginal: article.copyright_stat === 11,
    isPaySubscribe: article.is_pay_subscribe === 1,
    articleStatus: article.is_deleted ? 'deleted' : 'normal',
    metadataJson: JSON.stringify({
      aid: article.aid,
      appmsgid: article.appmsgid || 0,
      itemidx: article.itemidx || 0,
      createTime: article.create_time || 0,
      copyrightStat: article.copyright_stat || 0,
    }),
    deletedAt: null,
  };
}

async function upsertWechatArticleRecord(
  userId: string,
  fakeid: string,
  article: WechatPublishInfo['appmsgex'][number]
) {
  const mappedArticle = mapWechatArticleRecord({ userId, fakeid, article });
  const existing = await db()
    .select()
    .from(wechatArticle)
    .where(eq(wechatArticle.id, mappedArticle.id));

  if (existing.length === 0) {
    await db().insert(wechatArticle).values(mappedArticle);
    return mappedArticle;
  }

  const [updated] = await db()
    .update(wechatArticle)
    .set(mappedArticle)
    .where(eq(wechatArticle.id, mappedArticle.id))
    .returning();

  return updated;
}

export async function syncWechatAccountArticles({
  userId,
  fakeid,
  keyword = '',
  size = 10,
  maxPages = 100,
}: {
  userId: string;
  fakeid: string;
  keyword?: string;
  size?: number;
  maxPages?: number;
}) {
  const { session, cookieHeader } = await getWechatSessionContext(userId);
  const existingArticleCountResult = await db()
    .select()
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        eq(wechatArticle.fakeid, fakeid),
        isNull(wechatArticle.deletedAt)
      )
    );
  const existingArticleCount = existingArticleCountResult.length;

  let begin = existingArticleCount;
  let hasMore = true;
  let syncedCount = existingArticleCount;
  let pageCount = 0;
  const syncedAt = new Date();
  let totalCount = existingArticleCount;
  let freqControlRetries = 0;
  const maxFreqControlRetries = 3;

  startWechatAccountSyncProgress({
    userId,
    fakeid,
    totalCount,
    processedCount: existingArticleCount,
    syncedCount,
  });

  try {
    while (hasMore && pageCount < maxPages) {
      const response = await requestWechatGateway({
        method: 'GET',
        endpoint: 'https://mp.weixin.qq.com/cgi-bin/appmsgpublish',
        query: {
          sub: keyword ? 'search' : 'list',
          search_field: keyword ? '7' : 'null',
          begin,
          count: size,
          query: keyword,
          fakeid,
          type: '101_1',
          free_publish_type: 1,
          sub_action: 'list_ex',
          token: session.token || '',
          lang: 'zh_CN',
          f: 'json',
          ajax: 1,
        },
        cookieHeader,
      });

      const data = (await response.json()) as WechatAppMsgPublishResponse;
      if (data?.base_resp?.ret !== 0) {
        const errorMessage =
          data?.base_resp?.err_msg || 'sync wechat articles failed';
        if (
          errorMessage.toLowerCase().includes('freq control') &&
          freqControlRetries < maxFreqControlRetries
        ) {
          freqControlRetries += 1;
          const cooldownMs = 15000 * freqControlRetries;
          updateWechatAccountSyncProgress({
            userId,
            fakeid,
            totalCount: totalCount || syncedCount,
            processedCount: Math.min(syncedCount, totalCount || syncedCount),
            syncedCount,
            status: 'cooldown',
            errorMessage: `${Math.round(cooldownMs / 1000)}s`,
          });
          await sleep(cooldownMs);
          continue;
        }
        if (errorMessage.toLowerCase().includes('freq control')) {
          throw new Error(
            `resume:${syncedCount}/${totalCount || syncedCount}`
          );
        }
        throw new ClientError(errorMessage);
      }
      freqControlRetries = 0;

      const publishPage = JSON.parse(
        data.publish_page || '{"publish_list":[],"total_count":0}'
      ) as WechatPublishPage;
      totalCount = publishPage.total_count || totalCount;
      const publishList = publishPage.publish_list || [];
      const pageArticles = publishList.flatMap((item) => {
        if (!item.publish_info) {
          return [];
        }
        const publishInfo = JSON.parse(item.publish_info) as WechatPublishInfo;
        return publishInfo.appmsgex || [];
      });

      for (const article of pageArticles) {
        await upsertWechatArticleRecord(userId, fakeid, article);
      }

      syncedCount += pageArticles.length;
      hasMore = pageArticles.length > 0;
      begin += size;
      pageCount += 1;

      updateWechatAccountSyncProgress({
        userId,
        fakeid,
        totalCount,
        processedCount: Math.min(syncedCount, totalCount || syncedCount),
        syncedCount,
      });
    }

    const boundAccount = await findWechatBoundAccountByUserIdAndFakeid(
      userId,
      fakeid
    );
    if (boundAccount) {
      await updateWechatBoundAccountById(boundAccount.id, {
        lastSyncedAt: syncedAt,
      });
    }

    const currentArticleCountResult = await db()
      .select()
      .from(wechatArticle)
      .where(
        and(
          eq(wechatArticle.userId, userId),
          eq(wechatArticle.fakeid, fakeid),
          isNull(wechatArticle.deletedAt)
        )
      );

    completeWechatAccountSyncProgress({
      userId,
      fakeid,
      totalCount: totalCount || syncedCount,
      processedCount: totalCount || syncedCount,
      syncedCount,
    });

    return {
      fakeid,
      syncedCount,
      pageCount,
      currentArticleCount: currentArticleCountResult.length,
      lastSyncedAt: syncedAt.toISOString(),
    };
  } catch (error) {
    failWechatAccountSyncProgress({
      userId,
      fakeid,
      errorMessage: error instanceof Error ? error.message : 'sync failed',
    });
    throw error;
  };
}

export async function getWechatBoundAccountByUserIdAndFakeid(
  userId: string,
  fakeid: string
) {
  const rows = await db()
    .select()
    .from(wechatBoundAccount)
    .where(
      and(
        eq(wechatBoundAccount.userId, userId),
        eq(wechatBoundAccount.fakeid, fakeid),
        isNull(wechatBoundAccount.deletedAt)
      )
    );

  return rows[0] || null;
}
