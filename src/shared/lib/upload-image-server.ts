import { getUuid } from '@/shared/lib/hash';
import {
  buildUploadObjectKey,
  detectImageMimeTypeFromBytes,
  normalizeImageMimeType,
  type UploadVisibility,
  validateUploadCandidates,
} from '@/shared/lib/upload-policy';
import {
  createUploadToken,
  type UploadTokenPayload,
  verifyUploadToken,
} from '@/shared/lib/upload-token';
import { envConfigs } from '@/config';
import { getStorageService } from '@/shared/services/storage';

export async function prepareImageUpload({
  file,
  visibility,
  userId,
  maxBytes,
  expiresIn = 300,
}: {
  file: {
    name: string;
    size: number;
    type: string;
    signatureBytes: Uint8Array;
  };
  visibility: UploadVisibility;
  userId?: string;
  maxBytes: number;
  expiresIn?: number;
}) {
  const declaredMimeType = normalizeImageMimeType(file.type);

  const validationError = validateUploadCandidates(
    [
      {
        name: file.name,
        size: file.size,
        type: declaredMimeType,
      },
    ],
    {
      visibility,
      maxFiles: 1,
      maxBytes,
    }
  );

  if (validationError) {
    throw new Error(validationError);
  }

  const sniffedMimeType = normalizeImageMimeType(
    detectImageMimeTypeFromBytes(file.signatureBytes) || ''
  );
  if (!sniffedMimeType || sniffedMimeType !== declaredMimeType) {
    throw new Error(`File ${file.name} does not match its declared image type.`);
  }

  const key = buildUploadObjectKey({
    visibility,
    mimeType: sniffedMimeType,
    userId,
    id: getUuid(),
  });

  const storageService = await getStorageService();
  const presigned = await storageService.createPresignedUpload({
    key,
    contentType: sniffedMimeType,
    disposition: 'inline',
    expiresIn,
  });

  const uploadToken = await createUploadToken(
    {
      key,
      contentType: sniffedMimeType,
      size: file.size,
      visibility,
      userId,
      expiresAt: Date.now() + expiresIn * 1000,
    },
    envConfigs.auth_secret
  );

  return {
    ...presigned,
    uploadToken,
  };
}

export async function completeImageUpload({
  token,
  key,
  userId,
}: {
  token: string;
  key: string;
  userId?: string;
}) {
  const payload = await verifyUploadToken(token, envConfigs.auth_secret);

  if (payload.key !== key) {
    throw new Error('Upload key does not match token');
  }

  if (payload.visibility === 'private' && payload.userId !== userId) {
    throw new Error('Upload token does not belong to the current user');
  }

  const storageService = await getStorageService();
  const metadata = await storageService.headObject({ key: payload.key });

  if (!metadata.exists) {
    throw new Error('Uploaded object not found');
  }

  const actualMimeType = normalizeImageMimeType(metadata.contentType || '');
  const expectedMimeType = normalizeImageMimeType(payload.contentType);

  if (actualMimeType !== expectedMimeType) {
    await storageService.deleteObject({ key: payload.key });
    throw new Error('Uploaded object content type does not match the prepared upload');
  }

  if (
    typeof metadata.contentLength === 'number' &&
    metadata.contentLength !== payload.size
  ) {
    await storageService.deleteObject({ key: payload.key });
    throw new Error('Uploaded object size does not match the prepared upload');
  }

  const url = storageService.getPublicUrl({ key: payload.key });
  if (!url) {
    throw new Error('Unable to resolve uploaded object URL');
  }

  return {
    key: payload.key,
    url,
  };
}
