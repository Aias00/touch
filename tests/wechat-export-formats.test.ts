import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import ExcelJS from 'exceljs';

import {
  exportWechatArticleAsDocx,
  exportWechatArticleAsExcel,
  exportWechatArticleAsHtml,
  exportWechatArticleAsJson,
  exportWechatArticleAsMarkdown,
  exportWechatArticleAsText,
} from '../src/extensions/wechat-exporter-core/exporter';

const fixtureDir = path.join(process.cwd(), 'tests/fixtures/wechat-export');

async function loadFixtures() {
  const [html, commentsRaw, metadataRaw] = await Promise.all([
    readFile(path.join(fixtureDir, 'article.html'), 'utf8'),
    readFile(path.join(fixtureDir, 'comment.json'), 'utf8'),
    readFile(path.join(fixtureDir, 'metadata.json'), 'utf8'),
  ]);

  return {
    html,
    comments: JSON.parse(commentsRaw),
    metadata: JSON.parse(metadataRaw),
  };
}

test('wechat html export keeps original structure while normalizing lazy images', async () => {
  const { html } = await loadFixtures();
  const output = exportWechatArticleAsHtml(html);

  assert.match(output, /Fixture Article Title/);
  assert.match(output, /src="https:\/\/example.com\/image\.png"/);
  assert.match(output, /console\.log/);
  assert.match(output, /<!DOCTYPE html>/i);
});

test('wechat html export decodes cloudflare protected email addresses', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"></script>
      </head>
      <body>
        <div id="js_article">
          <a class="__cf_email__" data-cfemail="6f071d2f19061d170e0c1b410c0002">[email&#160;protected]</a>
        </div>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsHtml(rawHtml);

  assert.match(output, /hr@virxact\.com/);
  assert.match(output, /mailto:hr@virxact\.com/);
  assert.doesNotMatch(output, /cloudflare-static\/email-decode/);
});

test('wechat html export uses a dedicated renderer for text-share articles', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 10,
            title: '2026，你想象不到我们现在有多缺人。',
            nick_name: '数字生命卡兹克',
            round_head_img: 'https://example.com/avatar.png',
            text_page_info: {
              is_user_title: 1,
              content_noencode: '第一段\\n第二行\\n\\n第二段'
            }
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsHtml(rawHtml);

  assert.match(output, /wechat-text-share-render/);
  assert.match(output, /数字生命卡兹克/);
  assert.match(output, /轻触查看原文/);
  assert.match(output, /向上滑动看下一个/);
  assert.match(output, /<p>第一段<br\s*\/?>第二行<\/p>/);
  assert.match(output, /<p>第二段<\/p>/);
});

test('wechat html export uses a dedicated renderer for normal articles', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '普通图文标题',
            nick_name: '普通图文作者',
            author: '普通图文作者',
            round_head_img: 'https://example.com/avatar.png',
            create_time: '2026-05-21',
            content_noencode: '<p><span style="font-size:16px;">第一段</span></p><p><img data-src="https://example.com/article.png" /></p>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsHtml(rawHtml);

  assert.match(output, /wechat-article-render/);
  assert.match(output, /普通图文标题/);
  assert.match(output, /普通图文作者/);
  assert.match(output, /https:\/\/example.com\/article\.png/);
  assert.doesNotMatch(output, /window\.cgiDataNew/);
  assert.doesNotMatch(output, /wechat-export-fallback/);
});

test('wechat html export rewrites WeChat code snippets into stable static code blocks', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '代码块文章',
            nick_name: '代码作者',
            author: '代码作者',
            content_noencode: '<section class="code-snippet__fix code-snippet__js"><ul class="code-snippet__line-index code-snippet__js"><li></li><li></li><li></li></ul><pre class="code-snippet__js" data-lang="java"><code><span class="code-snippet_outer"><span class="code-snippet__keyword">public</span> class <span class="code-snippet__title">ThreadPoolExecutorDeadTest</span> {</span></code><code><span class="code-snippet_outer"><br></span></code><code><span class="code-snippet_outer">System.out.println(<span class="code-snippet__string">\\"hello\\"</span>);</span></code></pre></section>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsHtml(rawHtml);

  assert.match(output, /wechat-export-code-block/);
  assert.match(output, /wechat-export-code-language\">java<\/div>/);
  assert.match(output, /ThreadPoolExecutorDeadTest/);
  assert.match(output, /System\.out\.println\("hello"\);/);
  assert.doesNotMatch(output, /code-snippet__line-index/);
  assert.doesNotMatch(output, /code-snippet__keyword/);
});

test('wechat text export keeps human-readable content', async () => {
  const { html } = await loadFixtures();
  const output = exportWechatArticleAsText(html);

  assert.match(output, /Hello WeChat export/);
  assert.match(output, /Second paragraph/);
});

test('wechat markdown export creates markdown paragraphs', async () => {
  const { html } = await loadFixtures();
  const output = exportWechatArticleAsMarkdown(html);

  assert.match(output, /\*\*WeChat\*\*/);
  assert.match(output, /Second paragraph/);
});

test('wechat markdown export rewrites WeChat code snippets into fenced code blocks', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '代码块文章',
            nick_name: '代码作者',
            author: '代码作者',
            create_time: '2024-04-15 11:50',
            content_noencode: '<section class="code-snippet__fix code-snippet__js"><ul class="code-snippet__line-index code-snippet__js"><li></li><li></li><li></li></ul><pre class="code-snippet__js" data-lang="java"><code><span class="code-snippet_outer"><span class="code-snippet__keyword">public</span> class <span class="code-snippet__title">ThreadPoolExecutorDeadTest</span> {</span></code><code><span class="code-snippet_outer"><br></span></code><code><span class="code-snippet_outer">System.out.println(<span class="code-snippet__string">\\"hello\\"</span>);</span></code></pre></section>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsMarkdown(rawHtml);

  assert.match(output, /^# 代码块文章/m);
  assert.match(output, /代码作者 · 2024-04-15 11:50/);
  assert.match(output, /```java[\s\S]*ThreadPoolExecutorDeadTest[\s\S]*System\.out\.println\("hello"\);[\s\S]*```/);
  assert.doesNotMatch(output, /code-snippet__line-index/);
});

test('wechat markdown export strips javascript links and common trailing chrome', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '文章标题',
            nick_name: '公众号A',
            author: '作者A',
            content_noencode: '<p><a href="javascript:void(0);">公众号A</a></p><p>正文段落</p><p>推荐阅读</p><p><a href="https://example.com/1">扩展阅读</a></p><p>继续滑动看下一个</p>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsMarkdown(rawHtml);

  assert.match(output, /正文段落/);
  assert.match(output, /公众号A/);
  assert.doesNotMatch(output, /javascript:void/);
  assert.doesNotMatch(output, /推荐阅读/);
  assert.doesNotMatch(output, /继续滑动看下一个/);
  assert.doesNotMatch(output, /扩展阅读/);
});

test('wechat markdown export removes empty headings and reader chrome copy', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '文章标题',
            nick_name: '公众号A',
            author: '作者A',
            create_time: '2024-04-15 11:50',
            content_noencode: '<h1><br></h1><p>在小说阅读器读本章</p><p>去阅读</p><p>正文内容</p><p>Tech</p>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsMarkdown(rawHtml);

  assert.match(output, /^# 文章标题/m);
  assert.match(output, /正文内容/);
  assert.doesNotMatch(output, /^#\s*$/m);
  assert.doesNotMatch(output, /在小说阅读器读本章/);
  assert.doesNotMatch(output, /^Tech$/m);
});

test('wechat markdown export normalizes wrapped short headings', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '文章标题',
            nick_name: '公众号A',
            author: '作者A',
            content_noencode: '<p><strong>01</strong></p><p><strong>代码验证</strong></p><p><strong>线程异常后，线程池会如何处理？</strong></p><p>正文内容</p>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsMarkdown(rawHtml);

  assert.match(output, /^## 01 代码验证$/m);
  assert.match(output, /^## 线程异常后，线程池会如何处理？$/m);
});

test('wechat markdown export merges split numeric section headings', () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 0,
            title: '文章标题',
            nick_name: '公众号A',
            author: '作者A',
            content_noencode: '<p><strong>01</strong></p><p>线程异常后，线程池会如何处理？</p><p>正文A</p><p><strong>02</strong></p><p><strong>代码验证</strong></p><p>正文B</p>'
          };
        </script>
      </body>
    </html>
  `;

  const output = exportWechatArticleAsMarkdown(rawHtml);

  assert.match(output, /^## 01 线程异常后，线程池会如何处理？$/m);
  assert.match(output, /^## 02 代码验证$/m);
  assert.doesNotMatch(output, /^## 01$/m);
  assert.doesNotMatch(output, /^## 02$/m);
});

test('wechat html export appends metadata and comments when requested', async () => {
  const fixtures = await loadFixtures();
  const output = exportWechatArticleAsHtml(fixtures.html, {
    metadata: fixtures.metadata,
    comments: fixtures.comments,
  });

  assert.match(output, /增强数据摘要/);
  assert.match(output, /<span>阅读<\/span>\s*<span>1234<\/span>/);
  assert.match(output, /评论与回复/);
  assert.match(output, /Reader A/);
  assert.match(output, /Nice article/);
});

test('wechat markdown export appends metadata and comments when requested', async () => {
  const fixtures = await loadFixtures();
  const output = exportWechatArticleAsMarkdown(fixtures.html, {
    metadata: fixtures.metadata,
    comments: fixtures.comments,
  });

  assert.match(output, /增强数据摘要/);
  assert.match(output, /阅读 1234/);
  assert.match(output, /评论与回复/);
  assert.match(output, /Reader A/);
  assert.match(output, /Nice article/);
});

test('wechat json export preserves metadata and comments', async () => {
  const fixtures = await loadFixtures();
  const output = exportWechatArticleAsJson({
    accountName: 'Fixture Account',
    title: 'Fixture Article Title',
    link: 'https://mp.weixin.qq.com/s/example',
    html: fixtures.html,
    text: exportWechatArticleAsText(fixtures.html),
    metadata: fixtures.metadata,
    comments: fixtures.comments,
  });

  assert.equal(output.accountName, 'Fixture Account');
  assert.equal(output.metadata.readNum, 1234);
  assert.equal(output.comments[0].nick_name, 'Reader A');
});

test('wechat excel export writes article rows', async () => {
  const fixtures = await loadFixtures();
  const buffer = await exportWechatArticleAsExcel([
    {
      accountName: 'Fixture Account',
      aid: 'aid_1',
      link: 'https://mp.weixin.qq.com/s/example',
      title: 'Fixture Article Title',
      cover: 'https://example.com/cover.png',
      digest: 'Fixture digest',
      createTime: new Date('2026-05-21T00:00:00.000Z'),
      publishTime: new Date('2026-05-21T00:00:00.000Z'),
      author: 'Fixture Author',
      content: exportWechatArticleAsText(fixtures.html),
      metadata: fixtures.metadata,
    },
  ]);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as any);
  const sheet = workbook.getWorksheet(1);

  assert.equal(sheet?.getCell('A2').value, 'Fixture Account');
  assert.equal(sheet?.getCell('D2').value, 'Fixture Article Title');
});

test('wechat docx export returns a docx zip buffer', async () => {
  const { html } = await loadFixtures();
  const buffer = await exportWechatArticleAsDocx(html);

  assert.equal(Buffer.isBuffer(buffer), true);
  assert.equal(buffer.subarray(0, 2).toString(), 'PK');
});

test('wechat docx export uses a document-oriented light theme html source', async () => {
  const rawHtml = `
    <!DOCTYPE html>
    <html>
      <head></head>
      <body class="wx_article">
        <div id="js_article"></div>
        <script type="text/javascript" h5only>
          window.cgiDataNew = {
            item_show_type: 10,
            title: 'Docx 测试标题',
            nick_name: 'Docx 作者',
            round_head_img: 'https://example.com/avatar.png',
            text_page_info: {
              is_user_title: 1,
              content_noencode: '第一段\\n第二行\\n\\n第二段'
            }
          };
        </script>
      </body>
    </html>
  `;

  const buffer = await exportWechatArticleAsDocx(rawHtml);
  const docxPath = path.join(process.cwd(), 'tests/fixtures/wechat-export/docx-theme-check.docx');
  await writeFile(docxPath, buffer);
  try {
    const embeddedHtml = execFileSync(
      'python3',
      [
        '-c',
        `
import zipfile, sys
zf = zipfile.ZipFile(sys.argv[1])
print(zf.read('word/afchunk.mht').decode('utf-8', 'ignore'))
        `.trim(),
        docxPath,
      ],
      { encoding: 'utf8' }
    );

    assert.match(embeddedHtml, /wechat-docx-render/);
    assert.match(embeddedHtml, /background:\s*#ffffff/i);
    assert.doesNotMatch(embeddedHtml, /background:\s*#181818/i);
  } finally {
    await rm(docxPath, { force: true });
  }
});
