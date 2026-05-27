import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  buildWechatArtifactExpiry,
  buildWechatArtifactStorageKey,
  buildWechatTaskCompletionStatus,
  buildWechatTaskLeaseUntil,
  runWechatExportFormats,
} from '../src/shared/services/wechat/export-runner';
import { buildWechatArtifactDownloadResponse } from '../src/shared/services/wechat/artifacts';

test('wechat task lease extends from the current time', () => {
  const leaseUntil = buildWechatTaskLeaseUntil(
    new Date('2026-05-21T00:00:00.000Z'),
    5 * 60 * 1000
  );

  assert.equal(leaseUntil.toISOString(), '2026-05-21T00:05:00.000Z');
});

test('wechat task completion status reflects partial success', () => {
  assert.equal(
    buildWechatTaskCompletionStatus({ successfulCount: 10, failedCount: 0 }),
    'completed'
  );
  assert.equal(
    buildWechatTaskCompletionStatus({ successfulCount: 8, failedCount: 2 }),
    'completed_with_errors'
  );
  assert.equal(
    buildWechatTaskCompletionStatus({ successfulCount: 0, failedCount: 5 }),
    'failed'
  );
});

test('wechat artifact storage keys are namespaced by user and task', () => {
  const key = buildWechatArtifactStorageKey({
    userId: 'user_123',
    taskId: 'task_456',
    fileName: 'Fixture Article Title.html',
    now: new Date('2026-05-21T00:00:00.000Z'),
  });

  assert.equal(
    key,
    'users/user_123/wechat-export/2026/05/task_456/Fixture_Article_Title.html'
  );
});

test('wechat artifact downloads use an HTTP redirect response', () => {
  const response = buildWechatArtifactDownloadResponse(
    'https://static.cloudbase.eu.org/example.md'
  );

  assert.equal(response.status, 302);
  assert.equal(
    response.headers.get('location'),
    'https://static.cloudbase.eu.org/example.md'
  );
});

test('wechat artifact expiry adds retention days from the completion time', () => {
  const expiresAt = buildWechatArtifactExpiry(
    new Date('2026-05-21T00:00:00.000Z'),
    7
  );

  assert.equal(expiresAt.toISOString(), '2026-05-28T00:00:00.000Z');
});

test('wechat export runner writes the requested output formats', async () => {
  const outputDir = await mkdtemp(
    path.join(os.tmpdir(), 'wechat-export-runner-')
  );

  try {
    const files = await runWechatExportFormats({
      outputDir,
      taskId: 'task_fixture',
      formats: ['txt', 'markdown', 'json', 'excel', 'html', 'docx'],
      articles: [
        {
          accountName: 'Fixture Account',
          aid: 'aid_1',
          link: 'https://mp.weixin.qq.com/s/example',
          title: 'Fixture Article Title',
          html: '<div id="js_article"><div id="js_content"><p>Hello export runner</p></div></div>',
          metadata: {
            readNum: 123,
            commentNum: 4,
          },
          comments: [{ nick_name: 'Reader A', content: 'Nice article' }],
          author: 'Fixture Author',
          digest: 'Fixture digest',
          cover: 'https://example.com/cover.png',
          publishTime: new Date('2026-05-21T00:00:00.000Z'),
          createTime: new Date('2026-05-21T00:00:00.000Z'),
        },
      ],
    });

    const fileNames = files.map((file) => path.basename(file.filePath)).sort();

    assert.deepEqual(fileNames, [
      'Fixture_Article_Title.docx',
      'Fixture_Article_Title.html',
      'Fixture_Article_Title.md',
      'Fixture_Article_Title.txt',
      'wechat-export-task_fixture.json',
      'wechat-export-task_fixture.xlsx',
    ]);

    const jsonFile = files.find((file) => file.format === 'json');
    const jsonContent = await readFile(jsonFile!.filePath, 'utf8');
    assert.match(jsonContent, /Fixture Account/);

    const docxFile = files.find((file) => file.format === 'docx');
    const docxStats = await stat(docxFile!.filePath);
    assert.equal(docxStats.size > 0, true);

    const directoryEntries = await readdir(outputDir);
    assert.equal(directoryEntries.length, 6);
  } finally {
    await rm(outputDir, { recursive: true, force: true });
  }
});
