import { respData } from '@/shared/lib/resp';
import { enforceMinIntervalRateLimit } from '@/shared/lib/rate-limit';
import { prepareImageUpload } from '@/shared/lib/upload-image-server';

export async function POST(req: Request) {
  const limited = enforceMinIntervalRateLimit(req, {
    intervalMs: 1_500,
    keyPrefix: 'storage-upload-public',
  });
  if (limited) {
    return limited;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { filename, contentType, size, signatureBytes } = body as {
      filename?: string;
      contentType?: string;
      size?: number;
      signatureBytes?: number[];
    };

    if (
      !filename ||
      !contentType ||
      !size ||
      !Array.isArray(signatureBytes)
    ) {
      return Response.json(
        {
          code: -1,
          message: 'Invalid upload metadata',
        },
        { status: 400 }
      );
    }

    const result = await prepareImageUpload({
      file: {
        name: filename,
        size,
        type: contentType,
        signatureBytes: new Uint8Array(signatureBytes),
      },
      visibility: 'public',
      maxBytes: 5 * 1024 * 1024,
    });

    return respData(result);
  } catch (e: any) {
    return Response.json(
      {
        code: -1,
        message: e?.message || 'upload image failed',
      },
      { status: 400 }
    );
  }
}
