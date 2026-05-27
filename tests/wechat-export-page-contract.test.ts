import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import path from 'node:path';

test('wechat export activity pages and locale files exist', async () => {
  const filePaths = [
    'src/app/[locale]/(landing)/activity/wechat-export/layout.tsx',
    'src/app/[locale]/(landing)/activity/wechat-export/page.tsx',
    'src/app/[locale]/(landing)/activity/wechat-export/session/page.tsx',
    'src/app/[locale]/(landing)/activity/wechat-export/accounts/page.tsx',
    'src/app/[locale]/(landing)/activity/wechat-export/articles/page.tsx',
    'src/app/[locale]/(landing)/activity/wechat-export/tasks/page.tsx',
  ];

  await Promise.all(
    filePaths.map((filePath) => access(path.join(process.cwd(), filePath)))
  );

  const locales = await Promise.all([
    import('../src/config/locale/messages/en/activity/wechat-export.json'),
    import('../src/config/locale/messages/zh/activity/wechat-export.json'),
  ]);

  for (const localeModule of locales) {
    assert.equal(typeof localeModule.default.title, 'string');
  }
});
