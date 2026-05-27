import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function deriveWechatEncryptionKey(secret: string): Buffer {
  const normalizedSecret = String(secret || '').trim();
  if (normalizedSecret.length < 16) {
    throw new Error('wechat encryption secret is too short');
  }

  return createHash('sha256').update(normalizedSecret).digest();
}

export async function encryptWechatSecretPayload(
  payload: unknown,
  secret: string
): Promise<string> {
  const encryptionKey = deriveWechatEncryptionKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, encryptionKey, iv);
  const serializedPayload = Buffer.from(JSON.stringify(payload), 'utf8');
  const encryptedPayload = Buffer.concat([
    cipher.update(serializedPayload),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64url'),
    tag: authTag.toString('base64url'),
    data: encryptedPayload.toString('base64url'),
  });
}

export async function decryptWechatSecretPayload<T>(
  encryptedPayload: string,
  secret: string
): Promise<T> {
  if (!encryptedPayload) {
    throw new Error('encrypted payload is required');
  }

  const encryptionKey = deriveWechatEncryptionKey(secret);
  const payloadEnvelope = JSON.parse(encryptedPayload);

  if (!payloadEnvelope?.iv || !payloadEnvelope?.tag || !payloadEnvelope?.data) {
    throw new Error('invalid encrypted payload');
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    encryptionKey,
    Buffer.from(payloadEnvelope.iv, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(payloadEnvelope.tag, 'base64url'));

  const decryptedPayload = Buffer.concat([
    decipher.update(Buffer.from(payloadEnvelope.data, 'base64url')),
    decipher.final(),
  ]);

  return JSON.parse(decryptedPayload.toString('utf8')) as T;
}
