import type { UploadVisibility } from '@/shared/lib/upload-policy';

export interface UploadTokenPayload {
  key: string;
  contentType: string;
  size: number;
  visibility: UploadVisibility;
  userId?: string;
  expiresAt: number;
}

function assertUploadTokenSecret(secret: string) {
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET must be configured with at least 16 characters for upload tokens');
  }
}

function base64UrlEncode(value: string) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64url');
  }

  return btoa(value)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(value: string) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'base64url').toString('utf8');
  }

  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const normalized = padded + '='.repeat((4 - (padded.length % 4)) % 4);
  return atob(normalized);
}

async function signValue(value: string, secret: string) {
  assertUploadTokenSecret(secret);

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    {
      name: 'HMAC',
      hash: 'SHA-256',
    },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;

  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diff === 0;
}

export async function createUploadToken(
  payload: UploadTokenPayload,
  secret: string
) {
  assertUploadTokenSecret(secret);
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = await signValue(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export async function verifyUploadToken(token: string, secret: string) {
  assertUploadTokenSecret(secret);
  const [encodedPayload, signature] = token.split('.');
  if (!encodedPayload || !signature) {
    throw new Error('Invalid upload token');
  }

  const expectedSignature = await signValue(encodedPayload, secret);
  if (!constantTimeEqual(signature, expectedSignature)) {
    throw new Error('Invalid upload token signature');
  }

  const payload = JSON.parse(
    base64UrlDecode(encodedPayload)
  ) as UploadTokenPayload;

  if (!payload.expiresAt || payload.expiresAt < Date.now()) {
    throw new Error('Upload token expired');
  }

  return payload;
}
