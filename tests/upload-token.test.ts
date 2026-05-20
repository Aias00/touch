import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createUploadToken,
  verifyUploadToken,
} from '../src/shared/lib/upload-token';

const secret = 'test-secret-value-123';

test('createUploadToken and verifyUploadToken round-trip payloads', async () => {
  const token = await createUploadToken(
    {
      key: 'users/user_123/uploads/2026/05/file.png',
      contentType: 'image/png',
      size: 1024,
      visibility: 'private',
      userId: 'user_123',
      expiresAt: Date.now() + 60_000,
    },
    secret
  );

  const payload = await verifyUploadToken(token, secret);

  assert.equal(payload.key, 'users/user_123/uploads/2026/05/file.png');
  assert.equal(payload.contentType, 'image/png');
  assert.equal(payload.size, 1024);
  assert.equal(payload.visibility, 'private');
  assert.equal(payload.userId, 'user_123');
});

test('verifyUploadToken rejects tampered tokens', async () => {
  const token = await createUploadToken(
    {
      key: 'public-temp/reference-images/2026/05/file.png',
      contentType: 'image/png',
      size: 1024,
      visibility: 'public',
      expiresAt: Date.now() + 60_000,
    },
    secret
  );

  const tampered =
    token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');

  await assert.rejects(() => verifyUploadToken(tampered, secret));
});

test('verifyUploadToken rejects expired tokens', async () => {
  const token = await createUploadToken(
    {
      key: 'public-temp/reference-images/2026/05/file.png',
      contentType: 'image/png',
      size: 1024,
      visibility: 'public',
      expiresAt: Date.now() - 1_000,
    },
    secret
  );

  await assert.rejects(() => verifyUploadToken(token, secret));
});

test('createUploadToken rejects missing or weak secrets', async () => {
  await assert.rejects(() =>
    createUploadToken(
      {
        key: 'public-temp/reference-images/2026/05/file.png',
        contentType: 'image/png',
        size: 1024,
        visibility: 'public',
        expiresAt: Date.now() + 60_000,
      },
      ''
    )
  );
});
