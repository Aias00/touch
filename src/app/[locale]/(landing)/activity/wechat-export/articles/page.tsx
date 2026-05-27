import { getTranslations } from 'next-intl/server';

import { PERMISSIONS } from '@/core/rbac';
import { Empty } from '@/shared/blocks/common';
import { ArticleTable } from '@/shared/blocks/wechat-export/article-table';
import {
  getWechatArticlesCountForUser,
  getWechatArticlesForUser,
} from '@/shared/services/wechat/articles';
import { getWechatBoundAccounts } from '@/shared/models/wechat_bound_account';
import { getUserInfo } from '@/shared/models/user';
import { hasPermission } from '@/shared/services/rbac';

export default async function WechatExportArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{
    fakeid?: string;
    keyword?: string;
    page?: number;
    pageSize?: number;
  }>;
}) {
  const user = await getUserInfo();
  if (!user) {
    return <Empty message="no auth, please sign in" />;
  }

  const { fakeid, keyword, page: pageNum, pageSize } = await searchParams;
  const page = Number(pageNum) > 0 ? Number(pageNum) : 1;
  const limit = Number(pageSize) > 0 ? Number(pageSize) : 30;
  const t = await getTranslations('activity.wechat-export.articles');
  const canUseEnhancedData = await hasPermission(
    user.id,
    PERMISSIONS.ADMIN_ACCESS
  );
  const [boundAccounts, syncedArticles, directLinkArticles, total] = await Promise.all([
    getWechatBoundAccounts(user.id),
    getWechatArticlesForUser({
      userId: user.id,
      fakeid,
      keyword,
      articleType: 'synced',
      page,
      limit,
    }),
    getWechatArticlesForUser({
      userId: user.id,
      fakeid,
      keyword,
      articleType: 'direct_link',
      page: 1,
      limit: 20,
    }),
    getWechatArticlesCountForUser({
      userId: user.id,
      fakeid,
      keyword,
      articleType: 'synced',
    }),
  ]);

  return (
    <ArticleTable
      title={t('title')}
      description={t('description')}
      emptyMessage={t('empty')}
      selectedLabel={t('selected')}
      createTaskLabel={t('create_task')}
      searchLabel={t('search_label')}
      searchPlaceholder={t('search_placeholder')}
      searchButtonLabel={t('search_button')}
      clearSearchLabel={t('clear_search')}
      manageAccountsLabel={
        canUseEnhancedData
          ? t('manage_accounts_and_credentials')
          : t('manage_accounts')
      }
      directLinkTitle={t('direct_link_title')}
      directLinkDescription={t('direct_link_description')}
      directLinkPlaceholder={t('direct_link_placeholder')}
      addLinkLabel={t('add_link')}
      directLinkAccountLabel={t('direct_link_account')}
      allowEnhancedData={canUseEnhancedData}
      boundAccounts={boundAccounts}
      currentFakeid={fakeid || ''}
      currentKeyword={keyword || ''}
      accountFilterLabel={t('account_filter')}
      allAccountsLabel={t('all_accounts')}
      syncedSectionTitle={t('synced_section_title')}
      syncedSectionDescription={t('synced_section_description')}
      syncedEmptyMessage={t('synced_empty')}
      directLinkSectionTitle={t('direct_link_section_title')}
      directLinkSectionDescription={t('direct_link_section_description')}
      directLinkEmptyMessage={t('direct_link_empty')}
      page={page}
      limit={limit}
      total={total}
      initialSyncedArticles={syncedArticles.map((article: (typeof syncedArticles)[number]) => ({
        id: article.id,
        fakeid: article.fakeid,
        articleStatus: article.articleStatus,
        accountName: (() => {
          try {
            const metadata = article.metadataJson
              ? JSON.parse(article.metadataJson)
              : {};
            return String(metadata.accountName || '');
          } catch {
            return '';
          }
        })(),
        title: article.title,
        author: article.author,
        publishAt: article.publishAt
          ? new Date(article.publishAt).toISOString()
          : '',
      }))}
      initialDirectLinkArticles={directLinkArticles.map((article: (typeof directLinkArticles)[number]) => ({
        id: article.id,
        fakeid: article.fakeid,
        articleStatus: article.articleStatus,
        accountName: (() => {
          try {
            const metadata = article.metadataJson
              ? JSON.parse(article.metadataJson)
              : {};
            return String(metadata.accountName || '');
          } catch {
            return '';
          }
        })(),
        title: article.title,
        author: article.author,
        publishAt: article.publishAt
          ? new Date(article.publishAt).toISOString()
          : '',
      }))}
    />
  );
}
