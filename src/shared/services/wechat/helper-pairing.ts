import { createHash, randomBytes } from 'node:crypto';

import { envConfigs } from '@/config';
import { ClientError } from '@/shared/lib/errors';
import {
  createWechatHelperPairing,
  findWechatHelperPairingById,
  findWechatHelperPairingByUserId,
  updateWechatHelperPairingById,
  WechatHelperPairing,
} from '@/shared/models/wechat_helper_pairing';
import {
  decryptWechatSecretPayload,
  encryptWechatSecretPayload,
} from '@/shared/lib/wechat-crypto';
import { getUuid } from '@/shared/lib/hash';
import {
  buildCapturedWechatCredential,
  WechatCapturedCredentialRecord,
} from '@/shared/lib/wechat-credential-capture';
import { upsertWechatCredentialsForUser } from '@/shared/services/wechat/credentials';

export type WechatHelperPairingStatus =
  | 'pending'
  | 'attached'
  | 'captured'
  | 'completed'
  | 'expired'
  | 'failed';

export interface WechatHelperPairingCaptureSummary {
  biz: string;
  nickname?: string;
  time: string;
  valid: boolean;
}

function getWechatPairingSecret() {
  return envConfigs.auth_secret || '';
}

function hashPairingToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function buildPairingToken() {
  return randomBytes(24).toString('hex');
}

export function buildWechatHelperPairingExpiry() {
  return new Date(Date.now() + 10 * 60 * 1000);
}

export function serializeWechatHelperPairingSummary(
  pairing: WechatHelperPairing,
  captureSummaries: WechatHelperPairingCaptureSummary[] = []
) {
  const expired =
    !!pairing.expiresAt && new Date(pairing.expiresAt).getTime() <= Date.now();

  return {
    id: pairing.id,
    targetFakeid: pairing.targetFakeid,
    status: expired ? 'expired' : pairing.status,
    deviceId: pairing.deviceId,
    helperVersion: pairing.helperVersion,
    captureCount: pairing.captureCount,
    attachedAt: pairing.attachedAt,
    lastSeenAt: pairing.lastSeenAt,
    lastCaptureAt: pairing.lastCaptureAt,
    expiresAt: pairing.expiresAt,
    errorMessage: pairing.errorMessage || '',
    captures: captureSummaries,
  };
}

export async function createWechatHelperPairingForUser({
  userId,
  targetFakeid,
}: {
  userId: string;
  targetFakeid: string;
}) {
  const pairingToken = buildPairingToken();
  const pairing = await createWechatHelperPairing({
    id: getUuid(),
    userId,
    targetFakeid,
    status: 'pending',
    tokenHash: hashPairingToken(pairingToken),
    deviceId: '',
    helperVersion: '',
    helperMetaJson: '{}',
    capturesEncrypted: '',
    captureCount: 0,
    attachedAt: null,
    lastSeenAt: null,
    lastCaptureAt: null,
    expiresAt: buildWechatHelperPairingExpiry(),
    errorMessage: '',
    deletedAt: null,
  });

  return {
    pairing,
    pairingToken,
  };
}

export async function getWechatHelperPairingSummaryForUser(
  userId: string,
  id: string
) {
  const pairing = await findWechatHelperPairingByUserId(userId, id);
  if (!pairing) {
    throw new ClientError('wechat helper pairing not found');
  }

  const captures = await readWechatHelperPairingCaptures(pairing);
  return serializeWechatHelperPairingSummary(pairing, captures);
}

export async function attachWechatHelperPairing({
  id,
  pairingToken,
  deviceId,
  helperVersion,
  helperMeta,
}: {
  id: string;
  pairingToken: string;
  deviceId: string;
  helperVersion: string;
  helperMeta?: Record<string, unknown>;
}) {
  const pairing = await findWechatHelperPairingById(id);
  if (!pairing || pairing.tokenHash !== hashPairingToken(pairingToken)) {
    throw new ClientError('invalid pairing token');
  }

  if (pairing.expiresAt && new Date(pairing.expiresAt).getTime() <= Date.now()) {
    throw new ClientError('pairing expired');
  }

  return updateWechatHelperPairingById(pairing.id, {
    status: pairing.captureCount > 0 ? 'captured' : 'attached',
    deviceId,
    helperVersion,
    helperMetaJson: JSON.stringify(helperMeta || {}),
    attachedAt: pairing.attachedAt || new Date(),
    lastSeenAt: new Date(),
    errorMessage: '',
  });
}

async function writeWechatHelperPairingCaptures(
  pairing: WechatHelperPairing,
  records: WechatCapturedCredentialRecord[]
) {
  const capturesEncrypted = await encryptWechatSecretPayload(
    records,
    getWechatPairingSecret()
  );

  return updateWechatHelperPairingById(pairing.id, {
    status: records.length > 0 ? 'captured' : pairing.status,
    capturesEncrypted,
    captureCount: records.length,
    lastSeenAt: new Date(),
    lastCaptureAt: records.length > 0 ? new Date() : pairing.lastCaptureAt,
    errorMessage: '',
  });
}

export async function saveWechatHelperPairingCaptures({
  id,
  pairingToken,
  deviceId,
  helperVersion,
  helperMeta,
  captures,
}: {
  id: string;
  pairingToken: string;
  deviceId: string;
  helperVersion: string;
  helperMeta?: Record<string, unknown>;
  captures: WechatCapturedCredentialRecord[];
}) {
  const attachedPairing = await attachWechatHelperPairing({
    id,
    pairingToken,
    deviceId,
    helperVersion,
    helperMeta,
  });
  if (!attachedPairing) {
    throw new Error('failed to attach helper pairing');
  }

  const updated = await writeWechatHelperPairingCaptures(attachedPairing, captures);
  const pairing = updated || attachedPairing;
  const summaries = await readWechatHelperPairingCaptures(pairing);

  return serializeWechatHelperPairingSummary(pairing, summaries);
}

export async function readWechatHelperPairingRawCaptures(
  pairing: Pick<WechatHelperPairing, 'capturesEncrypted'>
) {
  if (!pairing.capturesEncrypted) {
    return [] as WechatCapturedCredentialRecord[];
  }

  return decryptWechatSecretPayload<WechatCapturedCredentialRecord[]>(
    pairing.capturesEncrypted,
    getWechatPairingSecret()
  );
}

export async function readWechatHelperPairingCaptures(pairing: WechatHelperPairing) {
  const rawCaptures = await readWechatHelperPairingRawCaptures(pairing);
  return rawCaptures
    .map((record) => buildCapturedWechatCredential(record))
    .filter((capture): capture is NonNullable<typeof capture> => !!capture)
    .map((capture) => ({
      biz: capture.biz,
      nickname: capture.nickname,
      time: capture.time,
      valid: capture.valid,
    }));
}

export async function importWechatHelperPairingCaptureForUser({
  userId,
  pairingId,
  biz,
}: {
  userId: string;
  pairingId: string;
  biz: string;
}) {
  const pairing = await findWechatHelperPairingByUserId(userId, pairingId);
  if (!pairing) {
    throw new ClientError('wechat helper pairing not found');
  }

  const rawCaptures = await readWechatHelperPairingRawCaptures(pairing);
  const targetRecord = rawCaptures.find((record) => {
    const capture = buildCapturedWechatCredential(record);
    return capture?.biz === biz;
  });
  if (!targetRecord) {
    throw new ClientError('captured credential not found');
  }

  const capture = buildCapturedWechatCredential(targetRecord);
  if (!capture) {
    throw new ClientError('captured credential is invalid');
  }

  await upsertWechatCredentialsForUser({
    id: getUuid(),
    userId,
    fakeid: biz,
    source: 'helper_pairing',
    payload: capture as unknown as Record<string, unknown>,
    status: 'active',
  });

  await updateWechatHelperPairingById(pairing.id, {
    status: 'completed',
    lastSeenAt: new Date(),
    errorMessage: '',
  });

  return capture;
}
