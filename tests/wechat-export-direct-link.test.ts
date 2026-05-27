import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findWechatBoundAccountByUserIdAndFakeid,
} from '../src/shared/models/wechat_bound_account';
import {
  getWechatArticlesCountForUser,
  getWechatArticlesForUser,
  isWechatDirectLinkArticle,
  upsertWechatArticleLinkForUser,
} from '../src/shared/services/wechat/articles';
import { findWechatArticleById } from '../src/shared/models/wechat_article';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { extractWechatArticleSummaryFromHtml } from '../src/extensions/wechat-exporter-core/html';
import { createWechatArticle } from '../src/shared/models/wechat_article';
import { md5 } from '../src/shared/lib/hash';

interface QueriedWechatArticle {
  title: string;
}

const fixtureDir = path.join(process.cwd(), 'tests/fixtures/wechat-export');

test('wechat direct-link detection identifies placeholder fakeid', () => {
  assert.equal(isWechatDirectLinkArticle('SINGLE_LINK'), true);
  assert.equal(isWechatDirectLinkArticle('MzIyMzA5NjEyMA=='), false);
});

test('wechat article links can be registered as exportable article rows', async () => {
  const userId = '1ae41aee-e4e6-4c95-a3ac-6f353c6a7878';
  const article = await upsertWechatArticleLinkForUser({
    userId,
    url: 'https://mp.weixin.qq.com/s?__biz=MzIyMzA5NjEyMA==&mid=2647682189&idx=1',
  });

  assert.equal(article.userId, userId);
  assert.equal(article.fakeid, 'MzIyMzA5NjEyMA==');
  assert.equal(article.articleStatus, 'direct_link');
  assert.match(article.metadataJson || '', /2647682189/);

  const stored = await findWechatArticleById(article.id);
  assert.equal(stored?.id, article.id);
});

test('wechat article summary extraction falls back safely when html lacks article metadata', async () => {
  const html = await readFile(path.join(fixtureDir, 'article.html'), 'utf8');
  const summary = extractWechatArticleSummaryFromHtml(html);

  assert.equal(summary.title, '未获取标题的文章链接');
  assert.equal(summary.author, '');
  assert.equal(summary.fakeid, '');
});

test('wechat direct-link upsert enriches title when article html is accessible', async () => {
  const userId = '1ae41aee-e4e6-4c95-a3ac-6f353c6a7878';
  const article = await upsertWechatArticleLinkForUser({
    userId,
    url: 'https://mp.weixin.qq.com/s?__biz=MzIyMzA5NjEyMA==&mid=2647682189&idx=1',
  });

  assert.equal(article.title.length > 0, true);

  const boundAccount = await findWechatBoundAccountByUserIdAndFakeid(
    userId,
    article.fakeid
  );
  assert.equal(!!boundAccount, true);
});

test('wechat article summary ignores bogus create_time and placeholder biz values', () => {
  const html = `
    <!DOCTYPE html>
    <html>
      <body>
        <div id="js_article">
          <h1 id="activity-name">真实标题</h1>
          <span id="js_author_name_text">真实作者</span>
        </div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            title: '真实标题',
            author: '真实作者',
            biz: '${'${window.biz}'}',
            create_time: '2024'
          };
        </script>
      </body>
    </html>
  `;

  const summary = extractWechatArticleSummaryFromHtml(html);

  assert.equal(summary.fakeid, '');
  assert.equal(summary.publishAt, null);
  assert.equal(summary.title, '真实标题');
  assert.equal(summary.author, '真实作者');
  assert.equal(summary.accountName, '真实作者');
});

test('wechat article queries can separate synced rows from direct-link rows', async () => {
  const userId = '1ae41aee-e4e6-4c95-a3ac-6f353c6a7878';
  const uniqueSuffix = Date.now().toString();
  const syncedTitle = `synced-title-${uniqueSuffix}`;
  const directTitle = `direct-title-${uniqueSuffix}`;
  const directLink = `https://mp.weixin.qq.com/s/direct-${uniqueSuffix}`;

  await createWechatArticle({
    id: md5(`${userId}:${syncedTitle}`),
    userId,
    fakeid: 'fakeid-synced-test',
    title: syncedTitle,
    author: 'tester',
    link: `https://mp.weixin.qq.com/s/synced-${uniqueSuffix}`,
    linkHash: md5(`https://mp.weixin.qq.com/s/synced-${uniqueSuffix}`),
    cover: null,
    digest: null,
    publishAt: null,
    isOriginal: false,
    isPaySubscribe: false,
    articleStatus: 'synced',
    metadataJson: JSON.stringify({ source: 'synced_test' }),
    deletedAt: null,
  });

  await createWechatArticle({
    id: md5(`${userId}:${directLink}`),
    userId,
    fakeid: 'fakeid-direct-test',
    title: directTitle,
    author: 'tester',
    link: directLink,
    linkHash: md5(directLink),
    cover: null,
    digest: null,
    publishAt: null,
    isOriginal: false,
    isPaySubscribe: false,
    articleStatus: 'direct_link',
    metadataJson: JSON.stringify({ source: 'direct_link', directLink: true }),
    deletedAt: null,
  });

  const syncedArticles = await getWechatArticlesForUser({
    userId,
    title: uniqueSuffix,
    articleType: 'synced',
    page: 1,
    limit: 20,
  });
  const directArticles = await getWechatArticlesForUser({
    userId,
    title: uniqueSuffix,
    articleType: 'direct_link',
    page: 1,
    limit: 20,
  });
  const syncedCount = await getWechatArticlesCountForUser({
    userId,
    title: uniqueSuffix,
    articleType: 'synced',
  });
  const directCount = await getWechatArticlesCountForUser({
    userId,
    title: uniqueSuffix,
    articleType: 'direct_link',
  });

  assert.equal(
    syncedArticles.some(
      (article: QueriedWechatArticle) => article.title === syncedTitle
    ),
    true
  );
  assert.equal(
    syncedArticles.some(
      (article: QueriedWechatArticle) => article.title === directTitle
    ),
    false
  );
  assert.equal(
    directArticles.some(
      (article: QueriedWechatArticle) => article.title === directTitle
    ),
    true
  );
  assert.equal(
    directArticles.some(
      (article: QueriedWechatArticle) => article.title === syncedTitle
    ),
    false
  );
  assert.equal(syncedCount >= 1, true);
  assert.equal(directCount >= 1, true);
});

test('wechat article keyword queries match both title and author', async () => {
  const userId = '1ae41aee-e4e6-4c95-a3ac-6f353c6a7878';
  const uniqueSuffix = Date.now().toString();
  const articleId = md5(`${userId}:keyword-${uniqueSuffix}`);
  const title = `keyword-title-${uniqueSuffix}`;
  const author = `keyword-author-${uniqueSuffix}`;
  const link = `https://mp.weixin.qq.com/s/keyword-${uniqueSuffix}`;

  await createWechatArticle({
    id: articleId,
    userId,
    fakeid: 'fakeid-keyword-test',
    title,
    author,
    link,
    linkHash: md5(link),
    cover: null,
    digest: null,
    publishAt: null,
    isOriginal: false,
    isPaySubscribe: false,
    articleStatus: 'synced',
    metadataJson: JSON.stringify({ source: 'keyword_test' }),
    deletedAt: null,
  });

  const byTitle = await getWechatArticlesForUser({
    userId,
    keyword: uniqueSuffix,
    articleType: 'synced',
    page: 1,
    limit: 20,
  });
  const byAuthor = await getWechatArticlesForUser({
    userId,
    keyword: author,
    articleType: 'synced',
    page: 1,
    limit: 20,
  });

  assert.equal(
    byTitle.some((article: QueriedWechatArticle) => article.title === title),
    true
  );
  assert.equal(
    byAuthor.some((article: QueriedWechatArticle) => article.title === title),
    true
  );
});
