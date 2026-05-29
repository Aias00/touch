import { ClientError } from '@/shared/lib/errors';
import {
  createWechatCredentials,
  findWechatCredentialsByUserIdAndFakeid,
  NewWechatCredentials,
  WechatCredentials,
  updateWechatCredentialsById,
} from '@/shared/models/wechat_credentials';
import { decryptWechatSecretPayload, encryptWechatSecretPayload } from '@/shared/lib/wechat-crypto';
import { envConfigs } from '@/config';

export type WechatCredentialsStatus = 'active' | 'invalid' | 'expired';

function getWechatCredentialsSecret(): string {
  return envConfigs.auth_secret || '';
}

export async function buildWechatCredentialsRecord(
  {
    id,
    userId,
    fakeid,
    status,
    source,
    payload,
  }: {
    id: string;
    userId: string;
    fakeid: string;
    status: WechatCredentialsStatus;
    source: string;
    payload: Record<string, unknown>;
  },
  secret: string
): Promise<NewWechatCredentials> {
  return {
    id,
    userId,
    fakeid,
    credentialsEncrypted: await encryptWechatSecretPayload(payload, secret),
    status,
    source,
    capturedAt: new Date(),
    lastValidatedAt: null,
    deletedAt: null,
  };
}

export async function readWechatCredentialsPayload<T>(
  credentials: Pick<WechatCredentials, 'credentialsEncrypted'>,
  secret: string
): Promise<T> {
  return decryptWechatSecretPayload<T>(
    credentials.credentialsEncrypted,
    secret
  );
}

export function assertWechatCredentialsAccess<
  T extends Pick<WechatCredentials, 'userId' | 'fakeid'>
>(credentials: T, userId: string, fakeid: string): T {
  if (credentials.userId !== userId) {
    throw new ClientError('no permission');
  }
  if (credentials.fakeid !== fakeid) {
    throw new ClientError('invalid target account');
  }

  return credentials;
}

export function hasWechatEnhancedDataReady(
  credentials: Pick<WechatCredentials, 'status'>
): boolean {
  return credentials.status === 'active';
}

export async function upsertWechatCredentialsForUser({
  userId,
  fakeid,
  source,
  payload,
  status = 'active',
  id,
}: {
  userId: string;
  fakeid: string;
  source: string;
  payload: Record<string, unknown>;
  status?: WechatCredentialsStatus;
  id: string;
}) {
  const existingRecord = await findWechatCredentialsByUserIdAndFakeid(
    userId,
    fakeid
  );
  const nextRecord = await buildWechatCredentialsRecord(
    {
      id: existingRecord?.id || id,
      userId,
      fakeid,
      source,
      status,
      payload,
    },
    getWechatCredentialsSecret()
  );

  if (!existingRecord) {
    return createWechatCredentials(nextRecord);
  }

  return updateWechatCredentialsById(existingRecord.id, {
    credentialsEncrypted: nextRecord.credentialsEncrypted,
    status: nextRecord.status,
    source: nextRecord.source,
    capturedAt: nextRecord.capturedAt,
    deletedAt: null,
  });
}

export async function getWechatCredentialsSummary(
  userId: string,
  fakeid: string
) {
  const credentials = await findWechatCredentialsByUserIdAndFakeid(
    userId,
    fakeid
  );
  if (!credentials) {
    return null;
  }

  return {
    id: credentials.id,
    fakeid: credentials.fakeid,
    status: credentials.status,
    source: credentials.source,
    capturedAt: credentials.capturedAt,
    lastValidatedAt: credentials.lastValidatedAt,
    ready: hasWechatEnhancedDataReady(credentials),
  };
}

export async function getWechatCredentialsPayloadForUser<T>(
  userId: string,
  fakeid: string
) {
  const credentials = await findWechatCredentialsByUserIdAndFakeid(
    userId,
    fakeid
  );
  if (!credentials || credentials.status !== 'active') {
    return null;
  }

  return readWechatCredentialsPayload<T>(credentials, getWechatCredentialsSecret());
}
