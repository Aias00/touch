export function extractWechatCommentId(html: string): string | null {
  const patterns = [
    /var comment_id = '(\d+)' \|\| '0';/,
    /comment_id:\s*JsDecode\('(\d+)'\)/,
    /d\.comment_id\s*=\s*xml \? getXmlValue\('comment_id\.DATA'\) : '(\d+)';/,
    /window\.comment_id\s*=\s*'(\d+)'/,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}
