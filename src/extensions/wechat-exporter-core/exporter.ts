import * as cheerio from 'cheerio';
import ExcelJS from 'exceljs';
import * as htmlDocx from 'html-docx-js-typescript';
import TurndownService from 'turndown';
import vm from 'node:vm';

export interface WechatExportMetadata {
  readNum?: number;
  oldLikeNum?: number;
  shareNum?: number;
  likeNum?: number;
  commentNum?: number;
}

export interface WechatJsonExportRecord {
  accountName: string;
  title: string;
  link: string;
  html: string;
  text: string;
  metadata?: WechatExportMetadata;
  comments?: any[];
}

export interface WechatExcelExportRecord {
  accountName: string;
  aid: string;
  link: string;
  title: string;
  cover?: string;
  digest?: string;
  createTime?: Date | null;
  publishTime?: Date | null;
  author?: string;
  content?: string;
  metadata?: WechatExportMetadata;
}

export interface WechatExportSupplement {
  metadata?: WechatExportMetadata;
  comments?: any[];
}

function extractWechatAssignedObjectSource(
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

function parseWechatCgiDataNew(rawHtml: string) {
  const $ = cheerio.load(rawHtml);
  const targetScript = $('script[type="text/javascript"][h5only]')
    .toArray()
    .map((element) => $(element).html() || '')
    .find((content) => content.includes('window.cgiDataNew = '));

  if (!targetScript) {
    return null;
  }

  const objectSource = extractWechatAssignedObjectSource(
    targetScript,
    'window.cgiDataNew = '
  );
  if (!objectSource) {
    return null;
  }

  return vm.runInNewContext(`(${objectSource})`, {});
}

function buildWechatContentFallback(rawHtml: string) {
  const cgiData = parseWechatCgiDataNew(rawHtml);
  if (!cgiData) {
    return null;
  }

  const fallbackHtml =
    cgiData.content_noencode ||
    cgiData.text_page_info?.content_noencode ||
    cgiData.page_content ||
    '';
  const fallbackTitle = cgiData.title || cgiData.msg_title || '';

  return {
    title: String(fallbackTitle || ''),
    contentHtml: String(fallbackHtml || ''),
  };
}

function escapeWechatHtml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function decodeCloudflareProtectedEmailMarkup(input: string) {
  return input.replace(
    /<a([^>]*?)class="__cf_email__"([^>]*?)data-cfemail="([0-9a-fA-F]+)"([^>]*)>\[email(?:&nbsp;|&#160;| )protected\]<\/a>/g,
    (match, beforeClass, beforeData, encodedValue, afterData) => {
      const decodedEmail = decodeCloudflareProtectedEmail(encodedValue);
      if (!decodedEmail) {
        return match;
      }

      return `<a${beforeClass}${beforeData}${afterData} href="mailto:${decodedEmail}">${decodedEmail}</a>`;
    }
  );
}

function renderWechatFallbackContent(contentHtml: string) {
  const decodedContentHtml = decodeCloudflareProtectedEmailMarkup(contentHtml);
  const hasHtmlTags = /<[^>]+>/.test(decodedContentHtml);
  if (hasHtmlTags) {
    return decodedContentHtml;
  }

  return decodedContentHtml
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => {
      const html = escapeWechatHtml(paragraph).replaceAll('\n', '<br />');
      return `<p>${html}</p>`;
    })
    .join('\n');
}

function decodeCloudflareProtectedEmail(encodedValue: string) {
  if (!encodedValue || encodedValue.length < 2 || encodedValue.length % 2 !== 0) {
    return '';
  }

  const xorKey = Number.parseInt(encodedValue.slice(0, 2), 16);
  if (!Number.isFinite(xorKey)) {
    return '';
  }

  let decodedEmail = '';
  for (let index = 2; index < encodedValue.length; index += 2) {
    const encodedByte = Number.parseInt(encodedValue.slice(index, index + 2), 16);
    if (!Number.isFinite(encodedByte)) {
      return '';
    }
    decodedEmail += String.fromCharCode(encodedByte ^ xorKey);
  }

  return decodedEmail;
}

function decodeCloudflareProtectedEmails($: cheerio.CheerioAPI) {
  $('a.__cf_email__, span.__cf_email__').each((_index, element) => {
    const $element = $(element);
    const encodedValue =
      $element.attr('data-cfemail') ||
      ($element.attr('href')?.match(/#([0-9a-fA-F]+)/)?.[1] ?? '');
    const decodedEmail = decodeCloudflareProtectedEmail(encodedValue);
    if (!decodedEmail) {
      return;
    }

    $element.text(decodedEmail);
    if ($element.is('a')) {
      $element.attr('href', `mailto:${decodedEmail}`);
    }
    $element.removeClass('__cf_email__');
    $element.removeAttr('data-cfemail');
  });

  $('script[src*="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"]').remove();
}

function buildWechatTextShareHtmlDocument(cgiData: any) {
  const title = String(cgiData.title || cgiData.msg_title || '');
  const nickname = String(cgiData.nick_name || cgiData.user_name || '');
  const avatar = String(cgiData.round_head_img || cgiData.hd_head_img || '');
  const contentSource = String(
    cgiData.text_page_info?.content_noencode ||
      cgiData.content_noencode ||
      cgiData.page_content ||
      ''
  );

  const $content = cheerio.load(
    `<div id="wechat-text-share-content">${renderWechatFallbackContent(
      contentSource
    )}</div>`
  );
  decodeCloudflareProtectedEmails($content);
  const contentHtml =
    $content('#wechat-text-share-content').html() ||
    renderWechatFallbackContent(contentSource);

  return `<!DOCTYPE html>
<html lang="zh_CN">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=0,viewport-fit=cover">
    <meta name="referrer" content="no-referrer">
    <title>${escapeWechatHtml(title)}</title>
    <style id="wechat-text-share-style">
      html, body {
        margin: 0;
        padding: 0;
        background: #181818;
        color: rgba(255, 255, 255, 0.92);
        font-family: "PingFang SC", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      }
      .wechat-text-share-render {
        max-width: 760px;
        margin: 0 auto;
        padding: 28px 18px 56px;
      }
      .wechat-text-share-render h1 {
        margin: 0 0 24px;
        font-size: 32px;
        line-height: 1.35;
        font-weight: 700;
        color: #ffffff;
      }
      .wechat-text-share-render p {
        margin: 0 0 1.35em;
        font-size: 17px;
        line-height: 1.9;
        word-break: break-word;
      }
      .wechat-text-share-render a {
        color: #8cb8ff;
        text-decoration: none;
        border-bottom: 1px solid rgba(140, 184, 255, 0.4);
      }
      .wechat-text-share-open {
        margin: 10px 0 24px;
      }
      .wechat-text-share-open button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        padding: 10px 18px;
        font-size: 15px;
        line-height: 1;
        cursor: default;
      }
      .wechat-text-share-profile {
        display: block;
        margin-top: 18px;
        padding: 24px;
        border-radius: 32px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.18);
      }
      .wechat-text-share-profile-media {
        display: flex;
        align-items: center;
        gap: 18px;
      }
      .wechat-text-share-avatar {
        width: 128px;
        height: 128px;
        border-radius: 9999px;
        object-fit: cover;
        display: block;
        flex-shrink: 0;
      }
      .wechat-text-share-nickname {
        font-size: 26px;
        line-height: 1.25;
        font-weight: 700;
        color: #ffffff;
        word-break: break-word;
      }
      .wechat-text-share-slide-tip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        margin-top: 14px;
        padding: 8px 12px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.08);
      }
      .wechat-text-share-slide-arrow {
        width: 8px;
        height: 8px;
        border-right: 2px solid rgba(255, 255, 255, 0.7);
        border-top: 2px solid rgba(255, 255, 255, 0.7);
        transform: rotate(-45deg);
      }
      .wechat-text-share-slide-text {
        font-size: 14px;
        line-height: 1.2;
        color: rgba(255, 255, 255, 0.72);
      }
    </style>
  </head>
  <body>
    <main class="wechat-text-share-render">
      ${title ? `<h1>${escapeWechatHtml(title)}</h1>` : ''}
      <section class="wechat-text-share-content">
        ${contentHtml}
      </section>
      <div class="wechat-text-share-open">
        <button type="button">轻触查看原文</button>
      </div>
      <section class="wechat-text-share-profile">
        <div class="wechat-text-share-profile-media">
          ${avatar ? `<img class="wechat-text-share-avatar" src="${avatar}" alt="${escapeWechatHtml(nickname)}" />` : ''}
          <div class="wechat-text-share-nickname">${escapeWechatHtml(
            nickname
          )}</div>
        </div>
      </section>
      <div class="wechat-text-share-slide-tip">
        <span class="wechat-text-share-slide-arrow"></span>
        <span class="wechat-text-share-slide-text">向上滑动看下一个</span>
      </div>
    </main>
  </body>
</html>`;
}

function rewriteWechatCodeSnippetBlocks($: cheerio.CheerioAPI, rootSelector: string) {
  $(`${rootSelector} .code-snippet__fix`).each((_index, element) => {
    const $snippet = $(element);
    const lang =
      $snippet.find('pre[data-lang]').attr('data-lang') ||
      ($snippet
        .attr('class')
        ?.split(/\s+/)
        .find((className) => className.startsWith('code-snippet__'))
        ?.replace('code-snippet__', '') ?? '');

    const lines = $snippet
      .find('pre > code')
      .toArray()
      .map((codeElement) => {
        const $codeElement = $(codeElement);
        const codeText = $codeElement.text().replace(/\u00a0/g, ' ');

        if (codeText) {
          return codeText;
        }

        return $codeElement.find('br').length > 0 ? '' : '';
      });

    const normalizedCode = lines.join('\n').replace(/\n+$/, '');
    const escapedCode = escapeWechatHtml(normalizedCode);
    const languageBadge = lang
      ? `<div class="wechat-export-code-language">${escapeWechatHtml(lang)}</div>`
      : '';

    $snippet.replaceWith(`
      <figure class="wechat-export-code-block">
        ${languageBadge}
        <pre><code>${escapedCode}</code></pre>
      </figure>
    `);
  });
}

function normalizeWechatContentFragment(contentHtml: string) {
  const $ = cheerio.load(`<div id="wechat-article-content">${contentHtml}</div>`);

  decodeCloudflareProtectedEmails($);
  rewriteWechatCodeSnippetBlocks($, '#wechat-article-content');

  $('#wechat-article-content img').each((_index, element) => {
    const $img = $(element);
    const src = $img.attr('src') || $img.attr('data-src');
    if (src) {
      $img.attr('src', src);
      $img.removeAttr('data-src');
    }
    $img.removeAttr('height');
    $img.attr('loading', 'eager');
  });

  $('#wechat-article-content script').remove();

  return $('#wechat-article-content').html() || '';
}

function normalizeWechatMarkdownFragment(contentHtml: string) {
  const $ = cheerio.load(`<div id="wechat-markdown-content">${contentHtml}</div>`);

  decodeCloudflareProtectedEmails($);
  rewriteWechatCodeSnippetBlocks($, '#wechat-markdown-content');

  $('#wechat-markdown-content img').each((_index, element) => {
    const $img = $(element);
    const src = $img.attr('src') || $img.attr('data-src');
    if (src) {
      $img.attr('src', src);
      $img.removeAttr('data-src');
    }
    $img.removeAttr('height');
    $img.attr('loading', 'eager');
  });

  $('#wechat-markdown-content script').remove();
  $('#wechat-markdown-content a[href^="javascript:"]').each((_index, element) => {
    const $element = $(element);
    $element.replaceWith($element.text());
  });

  const normalizedStandaloneChrome = new Set([
    '在小说阅读器读本章',
    '去阅读',
    '在小说阅读器中沉浸阅读',
    '求分享',
    '求点赞',
    '求在看',
    '微信扫一扫',
    '关注该公众号',
    '继续滑动看下一个',
  ]);
  const truncateTailMarkers = new Set(['推荐阅读', '修改于']);

  const normalizeText = (value: string) =>
    value.replace(/\s+/g, '').replace(/[：:·•▪\u200b]/g, '').trim();

  $('#wechat-markdown-content')
    .find('p,section,div,strong,span')
    .each((_index, element) => {
      const $element = $(element);
      const text = normalizeText($element.text());
      if (!text || !normalizedStandaloneChrome.has(text)) {
        return;
      }

      if (
        $element.find('img,video,iframe,pre,code,table,ul,ol,blockquote').length > 0
      ) {
        return;
      }

      $element.remove();
    });

  $('#wechat-markdown-content')
    .find('p,section,div,h1,h2,h3,h4,h5,h6,strong,span')
    .each((_index, element) => {
      const $element = $(element);
      const text = normalizeText($element.text());
      if (!truncateTailMarkers.has(text)) {
        return;
      }

      let $topLevelBlock = $element;
      while (
        $topLevelBlock.parent().length > 0 &&
        $topLevelBlock.parent().attr('id') !== 'wechat-markdown-content'
      ) {
        $topLevelBlock = $topLevelBlock.parent();
      }

      $topLevelBlock.nextAll().remove();
      $topLevelBlock.remove();
      return false;
    });

  return $('#wechat-markdown-content').html() || '';
}

function cleanupWechatMarkdown(markdown: string) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const removableStandaloneText = new Set([
    '在小说阅读器读本章',
    '去阅读',
    '在小说阅读器中沉浸阅读',
    'tech',
    '修改于',
    '微信扫一扫',
    '关注该公众号',
    '继续滑动看下一个',
    '求分享',
    '求点赞',
    '求在看',
  ]);

  const cleanedLines: string[] = [];
  for (const line of lines) {
    const normalizedLine = line
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const compactLine = normalizedLine
      .replace(/^#+\s*/, '')
      .replace(/[*_~`>#-]/g, '')
      .trim()
      .toLowerCase();

    if (!normalizedLine && cleanedLines[cleanedLines.length - 1] === '') {
      continue;
    }
    if (/^```/.test(normalizedLine)) {
      cleanedLines.push(line);
      continue;
    }
    if (/^#{1,6}\s*$/.test(normalizedLine)) {
      continue;
    }
    if (!compactLine && normalizedLine) {
      continue;
    }
    if (removableStandaloneText.has(compactLine)) {
      continue;
    }

    let rewrittenLine = normalizedLine ? line : '';

    const bareSectionNumber = normalizedLine.match(/^\*\*(\d{2})\*\*$/);
    if (bareSectionNumber) {
      rewrittenLine = `## ${bareSectionNumber[1]}`;
    } else {
      const wrappedHeading = normalizedLine.match(/^\*{1,2}\s*(.+?)\s*\*{1,2}$/);
      if (wrappedHeading?.[1]) {
        const headingText = wrappedHeading[1].trim();
        if (headingText.length <= 32) {
          rewrittenLine = `## ${headingText}`;
        }
      } else if (normalizedLine.startsWith('**') && !normalizedLine.endsWith('**')) {
        rewrittenLine = normalizedLine.replace(/^\*\*\s*/, '');
      }
    }

    cleanedLines.push(rewrittenLine);
  }

  const mergedLines: string[] = [];
  for (let index = 0; index < cleanedLines.length; index += 1) {
    const line = cleanedLines[index] || '';
    const trimmedLine = line.trim();
    const sectionNumberMatch = trimmedLine.match(/^##\s+(\d{2})$/);

    if (!sectionNumberMatch) {
      mergedLines.push(line);
      continue;
    }

    let lookaheadIndex = index + 1;
    while (lookaheadIndex < cleanedLines.length && !cleanedLines[lookaheadIndex]?.trim()) {
      lookaheadIndex += 1;
    }

    const nextLine = cleanedLines[lookaheadIndex] || '';
    const trimmedNextLine = nextLine.trim();
    const normalizedHeading = trimmedNextLine.replace(/^##\s+/, '').trim();

    if (
      normalizedHeading &&
      !/^```/.test(trimmedNextLine) &&
      !/^[-*]\s+/.test(trimmedNextLine) &&
      !/^!\[/.test(trimmedNextLine) &&
      normalizedHeading.length <= 40
    ) {
      mergedLines.push(`## ${sectionNumberMatch[1]} ${normalizedHeading}`);
      index = lookaheadIndex;
      continue;
    }

    mergedLines.push(line);
  }

  return mergedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildWechatArticleHtmlDocument(cgiData: any) {
  const title = String(cgiData.title || cgiData.msg_title || '');
  const nickname = String(cgiData.nick_name || cgiData.user_name || '');
  const author = String(cgiData.author || nickname || '');
  const avatar = String(cgiData.round_head_img || cgiData.hd_head_img || '');
  const createTime = String(cgiData.create_time || '');
  const ipWording = String(cgiData.ip_wording?.province_name || '');
  const contentHtml = normalizeWechatContentFragment(
    String(cgiData.content_noencode || cgiData.page_content || '')
  );

  return `<!DOCTYPE html>
<html lang="zh_CN">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=0,viewport-fit=cover">
    <meta name="referrer" content="no-referrer">
    <title>${escapeWechatHtml(title)}</title>
    <style id="wechat-article-style">
      html, body {
        margin: 0;
        padding: 0;
        background: #f3f5f7;
        color: #111111;
        font-family: "PingFang SC", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      }
      .wechat-article-render {
        max-width: 760px;
        margin: 0 auto;
        padding: 28px 18px 56px;
      }
      .wechat-article-render > * {
        box-sizing: border-box;
      }
      .wechat-article-title {
        margin: 0 0 20px;
        font-size: 32px;
        line-height: 1.35;
        font-weight: 700;
        color: #111111;
      }
      .wechat-article-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-bottom: 28px;
        color: rgba(0, 0, 0, 0.55);
        font-size: 14px;
        line-height: 1.6;
      }
      .wechat-article-meta-author {
        color: #576b95;
      }
      .wechat-article-content {
        padding: 32px 34px 40px;
        border-radius: 28px;
        background: #ffffff;
        box-shadow: 0 18px 44px rgba(15, 23, 42, 0.08);
        border: 1px solid rgba(15, 23, 42, 0.06);
        font-size: 17px;
        line-height: 1.9;
        color: #111111;
        word-break: break-word;
      }
      .wechat-article-content p,
      .wechat-article-content section,
      .wechat-article-content blockquote,
      .wechat-article-content ul,
      .wechat-article-content ol {
        margin-top: 0;
        margin-bottom: 1.35em;
      }
      .wechat-article-content img {
        display: block;
        max-width: 100%;
        height: auto;
        margin: 20px auto;
      }
      .wechat-article-content a {
        color: #576b95;
        text-decoration: none;
        border-bottom: 1px solid rgba(87, 107, 149, 0.28);
      }
      .wechat-article-content code:not(pre code) {
        font-family: "SFMono-Regular", ui-monospace, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
        font-size: 0.92em;
        padding: 0.12em 0.32em;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.06);
      }
      .wechat-export-code-block {
        margin: 0 0 1.5em;
        border-radius: 18px;
        overflow: hidden;
        background: #f7f8fb;
        border: 1px solid rgba(15, 23, 42, 0.08);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
      }
      .wechat-export-code-language {
        padding: 10px 16px;
        border-bottom: 1px solid rgba(15, 23, 42, 0.08);
        background: rgba(15, 23, 42, 0.03);
        color: rgba(15, 23, 42, 0.56);
        font-size: 12px;
        line-height: 1;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      .wechat-export-code-block pre {
        margin: 0;
        padding: 18px 20px;
        overflow-x: auto;
        overflow-y: hidden;
        background: transparent;
        color: #1f2937;
        font-family: "SFMono-Regular", ui-monospace, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
        font-size: 13px;
        line-height: 1.8;
        white-space: pre;
        word-break: normal;
        tab-size: 2;
      }
      .wechat-export-code-block code {
        display: block;
        font: inherit;
        color: inherit;
        background: transparent;
      }
      .wechat-article-footer {
        display: block;
        margin-top: 24px;
        padding: 24px;
        border-radius: 32px;
        background: #ffffff;
        border: 1px solid rgba(15, 23, 42, 0.06);
        box-shadow: 0 18px 40px rgba(15, 23, 42, 0.08);
      }
      .wechat-article-footer-media {
        display: flex;
        align-items: center;
        gap: 18px;
      }
      .wechat-article-avatar {
        width: 128px;
        height: 128px;
        border-radius: 9999px;
        object-fit: cover;
        display: block;
        flex-shrink: 0;
      }
      .wechat-article-footer-name {
        font-size: 26px;
        line-height: 1.25;
        font-weight: 700;
        color: #111111;
        word-break: break-word;
      }
    </style>
  </head>
  <body>
    <main class="wechat-article-render">
      ${title ? `<h1 class="wechat-article-title">${escapeWechatHtml(title)}</h1>` : ''}
      <div class="wechat-article-meta">
        ${author ? `<span class="wechat-article-meta-author">${escapeWechatHtml(author)}</span>` : ''}
        ${nickname && nickname !== author ? `<span>${escapeWechatHtml(nickname)}</span>` : ''}
        ${createTime ? `<span>${escapeWechatHtml(createTime)}</span>` : ''}
        ${ipWording ? `<span>${escapeWechatHtml(ipWording)}</span>` : ''}
      </div>
      <article class="wechat-article-content">
        ${contentHtml}
      </article>
      ${
        avatar || nickname
          ? `<section class="wechat-article-footer">
              <div class="wechat-article-footer-media">
                ${avatar ? `<img class="wechat-article-avatar" src="${avatar}" alt="${escapeWechatHtml(nickname || author)}" />` : ''}
                <div class="wechat-article-footer-name">${escapeWechatHtml(
                  nickname || author
                )}</div>
              </div>
            </section>`
          : ''
      }
    </main>
  </body>
</html>`;
}

function buildWechatDocxHtmlDocument(rawHtml: string) {
  const cgiData = parseWechatCgiDataNew(rawHtml);
  if (!cgiData) {
    return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <style>
      body {
        background: #ffffff;
        color: #111111;
        font-family: "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
        margin: 0;
      }
      .wechat-docx-render {
        max-width: 720px;
        margin: 0 auto;
        padding: 24px 24px 40px;
      }
    </style>
  </head>
  <body>
    <main class="wechat-docx-render">
      ${normalizeWechatContentFragment(rawHtml)}
    </main>
  </body>
</html>`;
  }

  const title = String(cgiData.title || cgiData.msg_title || '');
  const nickname = String(cgiData.nick_name || cgiData.user_name || '');
  const author = String(cgiData.author || nickname || '');
  const createTime = String(cgiData.create_time || '');
  const ipWording = String(cgiData.ip_wording?.province_name || '');

  const contentHtml =
    cgiData.item_show_type === 10
      ? (() => {
          const $content = cheerio.load(
            `<div id="wechat-docx-content">${renderWechatFallbackContent(
              String(
                cgiData.text_page_info?.content_noencode ||
                  cgiData.content_noencode ||
                  ''
              )
            )}</div>`
          );
          decodeCloudflareProtectedEmails($content);
          return $content('#wechat-docx-content').html() || '';
        })()
      : normalizeWechatContentFragment(
          String(cgiData.content_noencode || cgiData.page_content || '')
        );

  return `<!DOCTYPE html>
<html lang="zh_CN">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <style>
      @page {
        margin: 2cm 2.2cm 2.2cm;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #111111;
        font-family: "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
      }
      .wechat-docx-render {
        max-width: 720px;
        margin: 0 auto;
        padding: 12px 0 24px;
      }
      .wechat-docx-title {
        margin: 0 0 18px;
        font-size: 26px;
        line-height: 1.35;
        font-weight: 700;
        color: #111111;
      }
      .wechat-docx-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 24px;
        color: #5f6368;
        font-size: 12px;
        line-height: 1.6;
      }
      .wechat-docx-meta-author {
        color: #2b5dbb;
        font-weight: 600;
      }
      .wechat-docx-content {
        font-size: 15px;
        line-height: 1.9;
        color: #111111;
        word-break: break-word;
      }
      .wechat-docx-content p,
      .wechat-docx-content section,
      .wechat-docx-content blockquote,
      .wechat-docx-content ul,
      .wechat-docx-content ol {
        margin-top: 0;
        margin-bottom: 1.1em;
      }
      .wechat-docx-content img {
        display: block;
        max-width: 100%;
        height: auto;
        margin: 18px auto;
      }
      .wechat-docx-content a {
        color: #2b5dbb;
        text-decoration: underline;
      }
      .wechat-docx-footer {
        margin-top: 28px;
        padding-top: 14px;
        border-top: 1px solid #d9dde3;
        color: #5f6368;
        font-size: 12px;
        line-height: 1.7;
      }
    </style>
  </head>
  <body>
    <main class="wechat-docx-render">
      ${title ? `<h1 class="wechat-docx-title">${escapeWechatHtml(title)}</h1>` : ''}
      <div class="wechat-docx-meta">
        ${author ? `<span class="wechat-docx-meta-author">${escapeWechatHtml(author)}</span>` : ''}
        ${nickname && nickname !== author ? `<span>${escapeWechatHtml(nickname)}</span>` : ''}
        ${createTime ? `<span>${escapeWechatHtml(createTime)}</span>` : ''}
        ${ipWording ? `<span>${escapeWechatHtml(ipWording)}</span>` : ''}
      </div>
      <article class="wechat-docx-content">
        ${contentHtml}
      </article>
      <footer class="wechat-docx-footer">
        <div>公众号：${escapeWechatHtml(nickname || author || '')}</div>
      </footer>
    </main>
  </body>
</html>`;
}

function escapeWechatText(input: string) {
  return String(input || '').trim();
}

function formatWechatCommentTime(timestamp?: number | string) {
  if (!timestamp) {
    return '';
  }

  const numeric =
    typeof timestamp === 'string' ? Number.parseInt(timestamp, 10) : timestamp;
  if (!Number.isFinite(numeric)) {
    return '';
  }

  const date = new Date(Number(numeric) * 1000);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

function renderWechatMetadataSupplement(metadata?: WechatExportMetadata) {
  if (!metadata) {
    return '';
  }

  const rows = [
    ['阅读', metadata.readNum],
    ['点赞', metadata.oldLikeNum],
    ['分享', metadata.shareNum],
    ['喜欢', metadata.likeNum],
    ['评论', metadata.commentNum],
  ].filter(([, value]) => typeof value === 'number');

  if (rows.length === 0) {
    return '';
  }

  return `
    <section class="wechat-export-supplement">
      <h2>增强数据摘要</h2>
      <div class="wechat-export-metadata-list">
        ${rows
          .map(
            ([label, value]) => `
              <div class="wechat-export-metadata-item">
                <span>${escapeWechatHtml(String(label))}</span>
                <span>${escapeWechatHtml(String(value ?? 0))}</span>
              </div>
            `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderWechatCommentReplyItems(replyList: any[]) {
  if (!replyList || replyList.length === 0) {
    return '';
  }

  return `
    <ol class="wechat-export-comment-replies">
      ${replyList
        .map((reply) => {
          const replyAuthor = escapeWechatText(
            reply.nick_name || reply.name || reply.nickname || '匿名回复'
          );
          const replyContent = escapeWechatText(reply.content || '');
          if (!replyAuthor && !replyContent) {
            return '';
          }

          return `
            <li>
              <div class="wechat-export-comment-author">${escapeWechatHtml(replyAuthor)}</div>
              ${
                replyContent
                  ? `<div class="wechat-export-comment-content">${escapeWechatHtml(replyContent)}</div>`
                  : ''
              }
            </li>
          `;
        })
        .join('')}
    </ol>
  `;
}

function renderWechatCommentsSupplement(comments?: any[]) {
  if (!comments || comments.length === 0) {
    return '';
  }

  const items = comments
    .map((comment) => {
      const author = escapeWechatText(
        comment.nick_name || comment.nickname || comment.name || '匿名用户'
      );
      const content = escapeWechatText(comment.content || '');
      const commentTime = formatWechatCommentTime(comment.create_time);
      const likeCount = comment.like_num ?? comment.likeNum ?? 0;
      const replies = renderWechatCommentReplyItems(
        comment.$reply_list || comment.reply_list || comment.reply_new?.reply_list || []
      );

      if (!author && !content) {
        return '';
      }

      return `
        <li class="wechat-export-comment-item">
          <div class="wechat-export-comment-author">${escapeWechatHtml(author)}</div>
          ${content ? `<div class="wechat-export-comment-content">${escapeWechatHtml(content)}</div>` : ''}
          <div class="wechat-export-comment-meta">
            ${commentTime ? `<span>${escapeWechatHtml(commentTime)}</span>` : ''}
            <span>点赞：${escapeWechatHtml(String(likeCount))}</span>
          </div>
          ${replies}
        </li>
      `;
    })
    .filter(Boolean)
    .join('');

  if (!items) {
    return '';
  }

  return `
    <section class="wechat-export-supplement">
      <h2>评论与回复</h2>
      <ol class="wechat-export-comments">
        ${items}
      </ol>
    </section>
  `;
}

function buildWechatSupplementHtml({
  metadata,
  comments,
}: WechatExportSupplement = {}) {
  const metadataHtml = renderWechatMetadataSupplement(metadata);
  const commentsHtml = renderWechatCommentsSupplement(comments);

  if (!metadataHtml && !commentsHtml) {
    return '';
  }

  return `
    <section class="wechat-export-supplements">
      ${metadataHtml}
      ${commentsHtml}
    </section>
  `;
}

function getWechatSupplementStyles() {
  return `
    .wechat-export-supplements {
      margin-top: 40px;
      padding-top: 24px;
      border-top: 1px solid rgba(127, 127, 127, 0.25);
    }
    .wechat-export-supplement {
      margin-top: 18px;
    }
    .wechat-export-supplement h2 {
      margin: 0 0 14px;
      font-size: 22px;
      line-height: 1.35;
      font-weight: 700;
    }
    .wechat-export-metadata-list {
      display: grid;
      gap: 10px;
    }
    .wechat-export-metadata-item {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(127, 127, 127, 0.08);
      font-size: 15px;
      line-height: 1.6;
    }
    .wechat-export-comments,
    .wechat-export-comment-replies {
      margin: 0;
      padding-left: 20px;
    }
    .wechat-export-comment-item {
      margin-bottom: 18px;
    }
    .wechat-export-comment-author {
      font-weight: 600;
      margin-bottom: 6px;
    }
    .wechat-export-comment-content {
      margin-bottom: 6px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .wechat-export-comment-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 13px;
      opacity: 0.72;
      margin-bottom: 8px;
    }
    .wechat-export-comment-replies {
      margin-top: 8px;
    }
    .wechat-export-comment-replies li {
      margin-bottom: 10px;
    }
  `;
}

function injectWechatSupplementIntoHtmlDocument(
  htmlDocument: string,
  supplementHtml: string
) {
  if (!supplementHtml) {
    return htmlDocument;
  }

  const styleBlock = `<style id="wechat-export-supplement-style">${getWechatSupplementStyles()}</style>`;
  const withStyles = htmlDocument.includes('wechat-export-supplement-style')
    ? htmlDocument
    : htmlDocument.replace('</head>', `${styleBlock}\n  </head>`);

  if (withStyles.includes('</body>')) {
    return withStyles.replace('</body>', `${supplementHtml}\n  </body>`);
  }

  return `${withStyles}\n${supplementHtml}`;
}

function injectWechatSupplementIntoContent(
  contentHtml: string,
  supplementHtml: string
) {
  if (!supplementHtml) {
    return contentHtml;
  }

  return `${contentHtml}\n${supplementHtml}`;
}

function buildWechatHighFidelityHtml(
  rawHtml: string,
  supplement: WechatExportSupplement = {}
) {
  const $ = cheerio.load(rawHtml);
  let usedFallback = false;
  const fallbackContent = buildWechatContentFallback(rawHtml);
  const cgiData = parseWechatCgiDataNew(rawHtml);

  if (cgiData?.item_show_type === 0) {
    return injectWechatSupplementIntoHtmlDocument(
      buildWechatArticleHtmlDocument(cgiData),
      buildWechatSupplementHtml(supplement)
    );
  }

  $('#js_article #js_content').removeAttr('style');

  $('img').each((_index, element) => {
    const $img = $(element);
    const src = $img.attr('src') || $img.attr('data-src');
    if (src) {
      $img.attr('src', src);
    }
  });

  decodeCloudflareProtectedEmails($);

  const articleText = $('#js_article').text().trim();
  if (!articleText) {
    if (fallbackContent?.contentHtml) {
      usedFallback = true;
      const $articleRoot =
        $('#js_article').length > 0 ? $('#js_article') : $('body');
      const $existingContent = $articleRoot.find('#js_content');

      if ($existingContent.length > 0) {
        $existingContent.html(
          renderWechatFallbackContent(fallbackContent.contentHtml)
        );
        $existingContent.removeAttr('style');
      } else {
        $articleRoot.append(`
          <section id="wechat-export-fallback">
            ${
              fallbackContent.title
                ? `<h1>${fallbackContent.title}</h1>`
                : ''
            }
            ${renderWechatFallbackContent(fallbackContent.contentHtml)}
          </section>
        `);
      }
    }
  }

  if (usedFallback && cgiData?.item_show_type === 10) {
    return injectWechatSupplementIntoHtmlDocument(
      buildWechatTextShareHtmlDocument(cgiData),
      buildWechatSupplementHtml(supplement)
    );
  }

  if (usedFallback && $('head').find('#wechat-export-fallback-style').length === 0) {
    $('head').append(`
      <style id="wechat-export-fallback-style">
        #wechat-export-fallback {
          max-width: 720px;
          margin: 0 auto;
          padding: 24px 18px 48px;
          color: rgba(255, 255, 255, 0.92);
          font-family: "PingFang SC", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
        }
        #wechat-export-fallback h1 {
          margin: 0 0 24px;
          font-size: 32px;
          line-height: 1.35;
          font-weight: 700;
        }
        #wechat-export-fallback p {
          margin: 0 0 1.35em;
          font-size: 17px;
          line-height: 1.9;
          white-space: normal;
          word-break: break-word;
        }
        #wechat-export-fallback a {
          color: #7db3ff;
          text-decoration: none;
          border-bottom: 1px solid rgba(125, 179, 255, 0.45);
        }
        #wechat-export-fallback img {
          display: block;
          max-width: 100%;
          height: auto;
          margin: 20px auto;
        }
        #unlogin_bottom_bar,
        #article_bottom_bar_area,
        #stream_article_bottom_area,
        .interaction_bar__wrap,
        #js_stream_bottom_bar .interaction_bar {
          display: none !important;
        }
        .wx_expand_article {
          max-width: 720px;
          margin: 12px auto 56px;
          padding: 0 18px;
          color: rgba(255, 255, 255, 0.92);
          font-family: "PingFang SC", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
        }
        .wx_expand_article_gradient_background {
          display: none !important;
        }
        .wx_expand_article_bottom_area {
          padding: 0 !important;
          margin: 0 !important;
        }
        .wx_expand_article_button_wrap {
          margin: 0 0 18px;
        }
        .wx_expand_article_button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 0;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.18);
          color: #ffffff;
          padding: 10px 18px;
          font-size: 15px;
          line-height: 1;
          cursor: default;
        }
        .bottom_bar_placeholder {
          display: block;
        }
        .wx_follow_context {
          display: block;
          margin: 0;
          padding: 22px;
          border-radius: 28px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.18);
        }
        .wx_follow_media,
        .weui-flex.weui-flex_align-center {
          display: flex;
          align-items: center;
          gap: 18px;
        }
        .wx_follow_hd {
          flex-shrink: 0;
        }
        .wx_follow_avatar {
          display: block;
        }
        .wx_follow_avatar_pic {
          display: block;
          width: 128px;
          height: 128px;
          border-radius: 9999px;
          object-fit: cover;
          margin: 0;
        }
        .wx_follow_bd {
          min-width: 0;
          flex: 1;
        }
        .wx_follow_nickname {
          font-size: 26px;
          line-height: 1.25;
          font-weight: 700;
          color: #ffffff;
          word-break: break-word;
        }
        #wx_expand_slidetip {
          margin-top: 14px;
        }
        .wx_stream_article_slide_tip_wrp {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 9999px;
          background: rgba(255, 255, 255, 0.08);
        }
        .wx_stream_article_slide_tip_arrow {
          width: 8px;
          height: 8px;
          border-right: 2px solid rgba(255, 255, 255, 0.7);
          border-top: 2px solid rgba(255, 255, 255, 0.7);
          transform: rotate(-45deg);
        }
        .wx_stream_article_slide_tip_text {
          font-size: 14px;
          line-height: 1.2;
          color: rgba(255, 255, 255, 0.72);
        }
      </style>
    `);
  }

  const serializedHtml = $.html();
  const documentHtml = /^<!doctype/i.test(rawHtml.trim())
    ? serializedHtml
    : `<!DOCTYPE html>\n${serializedHtml}`;

  return injectWechatSupplementIntoHtmlDocument(
    documentHtml,
    buildWechatSupplementHtml(supplement)
  );
}

function normalizeWechatHtml(rawHtml: string) {
  const $ = cheerio.load(rawHtml);
  const $articleRoot = $('#js_article').length > 0 ? $('#js_article') : $('body');

  $articleRoot.find('#js_top_ad_area').remove();
  $articleRoot.find('#js_tags_preview_toast').remove();
  $articleRoot.find('#content_bottom_area').remove();
  $articleRoot.find('script').remove();

  $articleRoot.find('#js_content').removeAttr('style');

  $articleRoot.find('img').each((_index, element) => {
    const $img = $(element);
    const src = $img.attr('src') || $img.attr('data-src');
    if (src) {
      $img.attr('src', src);
    }
  });

  let normalizedBody = $('<div>').append($articleRoot.clone()).html() || '';
  const normalizedText = $articleRoot.text().trim();

  if (!normalizedText) {
    const fallbackContent = buildWechatContentFallback(rawHtml);
    if (fallbackContent?.contentHtml) {
      normalizedBody = `
        <article id="wechat-export-fallback">
          ${fallbackContent.title ? `<h1>${fallbackContent.title}</h1>` : ''}
          <section>${fallbackContent.contentHtml}</section>
        </article>
      `;
    }
  }

  return {
    $,
    articleRoot: $articleRoot,
    normalizedBody,
    htmlDocument: `<!DOCTYPE html>
<html lang="zh_CN">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=0,viewport-fit=cover">
    <meta name="referrer" content="no-referrer">
    <style>
      body { font-family: "PingFang SC", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif; }
      img { max-width: 100%; }
    </style>
  </head>
  <body class="${$('body').attr('class') || ''}">
    ${normalizedBody}
  </body>
</html>`,
  };
}

export function exportWechatArticleAsHtml(
  rawHtml: string,
  supplement: WechatExportSupplement = {}
) {
  return buildWechatHighFidelityHtml(rawHtml, supplement);
}

export function exportWechatArticleAsText(
  rawHtml: string,
  supplement: WechatExportSupplement = {}
) {
  const { articleRoot, normalizedBody } = normalizeWechatHtml(rawHtml);
  const text = articleRoot
    .text()
    .trim()
    .replace(/\n+/g, '\n')
    .replace(/[ \t]+/g, ' ');

  const normalizedText = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

  if (normalizedText) {
    if (!supplement.metadata && !supplement.comments?.length) {
      return normalizedText;
    }

    return exportWechatArticleAsMarkdown(rawHtml, supplement)
      .replace(/^#+\s*/gm, '')
      .replace(/[*_`>#-]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return exportWechatArticleAsMarkdown(rawHtml, supplement)
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`>#-]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function exportWechatArticleAsMarkdown(
  rawHtml: string,
  supplement: WechatExportSupplement = {}
) {
  const cgiData = parseWechatCgiDataNew(rawHtml);
  const title = String(cgiData?.title || cgiData?.msg_title || '').trim();
  const author = String(cgiData?.author || cgiData?.nick_name || '').trim();
  const accountName = String(cgiData?.nick_name || cgiData?.user_name || '').trim();
  const createTime = String(cgiData?.create_time || '').trim();

  const normalizedBody =
    cgiData?.item_show_type === 10
      ? (() => {
          const contentSource = String(
            cgiData?.text_page_info?.content_noencode ||
              cgiData?.content_noencode ||
              cgiData?.page_content ||
              ''
          );
          return normalizeWechatMarkdownFragment(
            renderWechatFallbackContent(contentSource)
          );
        })()
      : cgiData
        ? normalizeWechatMarkdownFragment(
            String(cgiData.content_noencode || cgiData.page_content || '')
          )
        : normalizeWechatMarkdownFragment(normalizeWechatHtml(rawHtml).normalizedBody);

  const turndownService = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
  });

  turndownService.addRule('wechat-code-block', {
    filter: (node) =>
      node.nodeName === 'FIGURE' &&
      (node as HTMLElement).classList?.contains('wechat-export-code-block'),
    replacement: (_content, node) => {
      const element = node as HTMLElement;
      const language = element
        .querySelector('.wechat-export-code-language')
        ?.textContent?.trim();
      const code = element.querySelector('pre code')?.textContent || '';
      const fence = `\`\`\`${language || ''}`.trimEnd();
      return `\n\n${fence}\n${code.replace(/\n+$/, '')}\n\`\`\`\n\n`;
    },
  });

  turndownService.addRule('wechat-javascript-link', {
    filter: (node) =>
      node.nodeName === 'A' &&
      ((node as HTMLElement).getAttribute('href') || '').startsWith('javascript:'),
    replacement: (content) => content,
  });

  const markdownBody = turndownService
    .turndown(
      injectWechatSupplementIntoContent(
        normalizedBody,
        buildWechatSupplementHtml(supplement)
      )
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const metaLine = [author, accountName && accountName !== author ? accountName : '', createTime]
    .filter(Boolean)
    .join(' · ');

  return cleanupWechatMarkdown(
    [title ? `# ${title}` : '', metaLine, markdownBody]
    .filter(Boolean)
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  );
}

export function exportWechatArticleAsJson(record: WechatJsonExportRecord) {
  return {
    accountName: record.accountName,
    title: record.title,
    link: record.link,
    html: exportWechatArticleAsHtml(record.html),
    text: record.text,
    metadata: record.metadata || {},
    comments: record.comments || [],
  };
}

export async function exportWechatArticleAsExcel(
  rows: WechatExcelExportRecord[]
) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Sheet1');

  worksheet.columns = [
    { header: '公众号', key: 'accountName', width: 20 },
    { header: 'ID', key: 'aid', width: 20 },
    { header: '链接', key: 'link', width: 50 },
    { header: '标题', key: 'title', width: 50 },
    { header: '封面', key: 'cover', width: 40 },
    { header: '摘要', key: 'digest', width: 50 },
    { header: '创建时间', key: 'createTime', width: 25 },
    { header: '发布时间', key: 'publishTime', width: 25 },
    { header: '阅读', key: 'readNum', width: 10 },
    { header: '点赞', key: 'oldLikeNum', width: 10 },
    { header: '分享', key: 'shareNum', width: 10 },
    { header: '喜欢', key: 'likeNum', width: 10 },
    { header: '留言', key: 'commentNum', width: 10 },
    { header: '作者', key: 'author', width: 20 },
    { header: '文章内容', key: 'content', width: 80 },
  ];

  rows.forEach((row) => {
    worksheet.addRow({
      accountName: row.accountName,
      aid: row.aid,
      link: row.link,
      title: row.title,
      cover: row.cover || '',
      digest: row.digest || '',
      createTime: row.createTime ? row.createTime.toISOString() : '',
      publishTime: row.publishTime ? row.publishTime.toISOString() : '',
      readNum: row.metadata?.readNum || 0,
      oldLikeNum: row.metadata?.oldLikeNum || 0,
      shareNum: row.metadata?.shareNum || 0,
      likeNum: row.metadata?.likeNum || 0,
      commentNum: row.metadata?.commentNum || 0,
      author: row.author || '',
      content: row.content || '',
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as unknown as Uint8Array);
}

export async function exportWechatArticleAsDocx(
  rawHtml: string,
  supplement: WechatExportSupplement = {}
) {
  const result = await htmlDocx.asBlob(
    injectWechatSupplementIntoHtmlDocument(
      buildWechatDocxHtmlDocument(rawHtml),
      buildWechatSupplementHtml(supplement)
    )
  );
  if (Buffer.isBuffer(result)) {
    return result;
  }

  const arrayBuffer = await result.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
