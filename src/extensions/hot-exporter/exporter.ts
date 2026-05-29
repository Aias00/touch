export interface HotItemHtmlInput {
  title: string;
  body: string | null;
  summary: string | null;
  reason: string | null;
  quoted: string | null;
  sourceName: string;
  sourceHandle: string;
  badge: string;
  score: number | null;
  tags: string[];
  publishedAt: string;
  canonicalUrl: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildItemHtml(item: HotItemHtmlInput): string {
  const parts: string[] = [];

  // Meta bar
  parts.push('<div class="meta">');
  if (item.publishedAt) {
    parts.push(`<span class="time">${escapeHtml(item.publishedAt)}</span>`);
  }
  if (item.sourceName) {
    parts.push(`<span class="source">${escapeHtml(item.sourceName)}</span>`);
  }
  if (item.badge) {
    parts.push(`<span class="badge">${escapeHtml(item.badge)}</span>`);
  }
  if (item.score !== null) {
    parts.push(`<span class="score">Score ${item.score}</span>`);
  }
  parts.push('</div>');

  // Title
  parts.push(`<h1>${escapeHtml(item.title)}</h1>`);

  // Summary
  if (item.summary) {
    parts.push(`<p class="summary">${escapeHtml(item.summary)}</p>`);
  }

  // Body
  if (item.body) {
    parts.push(`<div class="body">${escapeHtml(item.body)}</div>`);
  }

  // Reason
  if (item.reason) {
    parts.push(
      `<div class="reason"><strong>Recommendation:</strong> ${escapeHtml(item.reason)}</div>`
    );
  }

  // Quoted
  if (item.quoted) {
    parts.push(
      `<blockquote>${escapeHtml(item.quoted)}</blockquote>`
    );
  }

  // Tags
  if (item.tags.length > 0) {
    parts.push(
      `<div class="tags">${item.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>`
    );
  }

  // Original link
  if (item.canonicalUrl) {
    parts.push(
      `<p class="original-link"><a href="${escapeHtml(item.canonicalUrl)}" target="_blank" rel="noopener">View original →</a></p>`
    );
  }

  return parts.join('\n');
}

export function buildHotItemHtmlDocument(items: HotItemHtmlInput[]): string {
  const itemsHtml = items.map(buildItemHtml).join('\n<hr>\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Hot Topics Export</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif;
    line-height: 1.75;
    color: #1a1a1a;
    background: #fafafa;
    padding: 24px 16px 80px;
  }
  .container {
    max-width: 720px;
    margin: 0 auto;
  }
  .header {
    text-align: center;
    padding: 32px 0 24px;
    border-bottom: 1px solid #e5e5e5;
    margin-bottom: 32px;
  }
  .header h1 {
    font-size: 24px;
    font-weight: 700;
    color: #111;
  }
  .header p {
    font-size: 13px;
    color: #999;
    margin-top: 8px;
  }
  hr {
    border: none;
    border-top: 1px dashed #e0e0e0;
    margin: 32px 0;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: 16px;
    font-size: 13px;
    color: #666;
  }
  .meta .time { font-family: monospace; }
  .meta .source { font-weight: 500; color: #333; }
  .meta .badge {
    background: #f0f0f0;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
  }
  .meta .score {
    border: 1px solid #ddd;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
  }
  .summary {
    color: #555;
    font-size: 15px;
    margin: 12px 0;
  }
  .body {
    font-size: 16px;
    color: #222;
    margin: 16px 0;
    white-space: pre-line;
  }
  .reason {
    background: #f5f7fa;
    border-left: 3px solid #4a90d9;
    padding: 12px 16px;
    border-radius: 0 6px 6px 0;
    margin: 16px 0;
    font-size: 14px;
    color: #444;
  }
  blockquote {
    border-left: 3px solid #ccc;
    padding-left: 16px;
    color: #666;
    font-size: 14px;
    margin: 16px 0;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 12px 0;
  }
  .tag {
    font-size: 12px;
    padding: 2px 10px;
    border: 1px solid #ddd;
    border-radius: 12px;
    color: #777;
  }
  .original-link {
    margin: 12px 0;
  }
  .original-link a {
    color: #4a90d9;
    text-decoration: none;
    font-size: 14px;
  }
  .original-link a:hover { text-decoration: underline; }
  @media (max-width: 600px) {
    body { padding: 16px 12px 60px; }
    .container { max-width: 100%; }
  }
</style>
</head>
<body>
<div class="container">
<div class="header">
  <h1>Hot Topics</h1>
  <p>${items.length} item${items.length !== 1 ? 's' : ''} · Exported on ${new Date().toISOString().slice(0, 10)}</p>
</div>
${itemsHtml}
</div>
</body>
</html>`;
}
