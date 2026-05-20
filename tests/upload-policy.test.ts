import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildUploadObjectKey,
  detectImageMimeTypeFromBytes,
  getAllowedImageMimeTypes,
  normalizeImageMimeType,
  validateUploadCandidates,
} from '../src/shared/lib/upload-policy';

test('private uploads allow gif while public uploads do not', () => {
  assert.equal(getAllowedImageMimeTypes('private').includes('image/gif'), true);
  assert.equal(getAllowedImageMimeTypes('public').includes('image/gif'), false);
});

test('private upload keys are namespaced by user and month', () => {
  const key = buildUploadObjectKey({
    visibility: 'private',
    mimeType: 'image/png',
    userId: 'user_123',
    id: 'asset_456',
    now: new Date('2026-05-20T00:00:00.000Z'),
  });

  assert.equal(key, 'users/user_123/uploads/2026/05/asset_456.png');
});

test('public upload keys use the temporary reference-images prefix', () => {
  const key = buildUploadObjectKey({
    visibility: 'public',
    mimeType: 'image/webp',
    id: 'asset_789',
    now: new Date('2026-05-20T00:00:00.000Z'),
  });

  assert.equal(
    key,
    'public-temp/reference-images/2026/05/asset_789.webp'
  );
});

test('public uploads reject too many files', () => {
  const error = validateUploadCandidates(
    [
      { name: '1.png', size: 1, type: 'image/png' },
      { name: '2.png', size: 1, type: 'image/png' },
      { name: '3.png', size: 1, type: 'image/png' },
      { name: '4.png', size: 1, type: 'image/png' },
    ],
    {
      visibility: 'public',
      maxFiles: 3,
      maxBytes: 5 * 1024 * 1024,
    }
  );

  assert.match(error || '', /at most 3 image files/i);
});

test('private uploads reject unsupported mime types', () => {
  const error = validateUploadCandidates(
    [{ name: 'vector.svg', size: 1024, type: 'image/svg+xml' }],
    {
      visibility: 'private',
      maxFiles: 5,
      maxBytes: 10 * 1024 * 1024,
    }
  );

  assert.match(error || '', /not a supported image type/i);
});

test('normalizeImageMimeType canonicalizes image/jpg to image/jpeg', () => {
  assert.equal(normalizeImageMimeType('image/jpg'), 'image/jpeg');
});

test('detectImageMimeTypeFromBytes detects png signatures', () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

  assert.equal(detectImageMimeTypeFromBytes(png), 'image/png');
});

test('detectImageMimeTypeFromBytes detects jpeg signatures', () => {
  const jpeg = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70]);

  assert.equal(detectImageMimeTypeFromBytes(jpeg), 'image/jpeg');
});

test('detectImageMimeTypeFromBytes returns null for unsupported signatures', () => {
  const text = new Uint8Array([60, 115, 118, 103, 62]);

  assert.equal(detectImageMimeTypeFromBytes(text), null);
});
