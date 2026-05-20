export type UploadVisibility = 'private' | 'public';

export interface UploadCandidate {
  name: string;
  size: number;
  type: string;
}

export interface UploadValidationOptions {
  visibility: UploadVisibility;
  maxFiles: number;
  maxBytes: number;
}

const PRIVATE_ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

const PUBLIC_ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function normalizeImageMimeType(mimeType: string) {
  if (mimeType === 'image/jpg') {
    return 'image/jpeg';
  }

  return mimeType;
}

export function getAllowedImageMimeTypes(visibility: UploadVisibility) {
  const allowed =
    visibility === 'public'
      ? [...PUBLIC_ALLOWED_IMAGE_MIME_TYPES]
      : [...PRIVATE_ALLOWED_IMAGE_MIME_TYPES];

  return allowed.map((mimeType) => normalizeImageMimeType(mimeType));
}

export function getImageExtensionFromMimeType(mimeType: string) {
  return MIME_TO_EXTENSION[normalizeImageMimeType(mimeType)] || '';
}

export function detectImageMimeTypeFromBytes(bytes: Uint8Array) {
  if (bytes.length >= 8) {
    const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
    const isPng = pngSignature.every((value, index) => bytes[index] === value);
    if (isPng) {
      return 'image/png';
    }
  }

  if (bytes.length >= 3) {
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (isJpeg) {
      return 'image/jpeg';
    }
  }

  if (bytes.length >= 6) {
    const header = String.fromCharCode(...bytes.slice(0, 6));
    if (header === 'GIF87a' || header === 'GIF89a') {
      return 'image/gif';
    }
  }

  if (bytes.length >= 12) {
    const riff = String.fromCharCode(...bytes.slice(0, 4));
    const webp = String.fromCharCode(...bytes.slice(8, 12));
    if (riff === 'RIFF' && webp === 'WEBP') {
      return 'image/webp';
    }
  }

  return null;
}

export function validateUploadCandidates(
  files: UploadCandidate[],
  options: UploadValidationOptions
) {
  if (!files.length) {
    return 'No files provided';
  }

  if (files.length > options.maxFiles) {
    return `Please upload at most ${options.maxFiles} image files.`;
  }

  const allowedMimeTypes = getAllowedImageMimeTypes(options.visibility);

  for (const file of files) {
    if (!allowedMimeTypes.includes(normalizeImageMimeType(file.type) as any)) {
      return `File ${file.name} is not a supported image type.`;
    }

    if (file.size > options.maxBytes) {
      return `File ${file.name} exceeds the upload size limit.`;
    }
  }

  return null;
}

export function buildUploadObjectKey({
  visibility,
  mimeType,
  id,
  now = new Date(),
  userId,
}: {
  visibility: UploadVisibility;
  mimeType: string;
  id: string;
  now?: Date;
  userId?: string;
}) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const ext = getImageExtensionFromMimeType(mimeType) || 'bin';

  if (visibility === 'private') {
    if (!userId) {
      throw new Error('userId is required for private uploads');
    }

    return `users/${userId}/uploads/${year}/${month}/${id}.${ext}`;
  }

  return `public-temp/reference-images/${year}/${month}/${id}.${ext}`;
}
