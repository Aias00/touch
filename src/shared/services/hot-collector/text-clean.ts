import * as cheerio from 'cheerio';

const BOILERPLATE_RE = /The post .+? appeared first on .+?[.!?](\s|$)/gi;
const WHITESPACE_RE = /\s+/g;
const SPACE_BEFORE_PUNCT_RE = /\s+([,.;:!?])/g;

export function cleanText(value: string | null | undefined): string {
  if (!value) return '';
  // Strip HTML tags + decode entities (e.g. &amp; → &) via cheerio
  let text = cheerio.load(value)('body').text();
  text = text.replace(BOILERPLATE_RE, ' ');
  text = text.replace(WHITESPACE_RE, ' ').trim();
  text = text.replace(SPACE_BEFORE_PUNCT_RE, '$1');
  return text;
}
