import { respData } from '@/shared/lib/resp';
import { enforceMinIntervalRateLimit } from '@/shared/lib/rate-limit';
import { prepareImageUpload } from '@/shared/lib/upload-image-server';
import { getUserInfo } from '@/shared/models/user';

export async function POST(req: Request) {
  const limited = enforceMinIntervalRateLimit(req, {
    intervalMs: 1_000,
    keyPrefix: 'storage-upload-private',
  });
  if (limited) {
    return limited;
  }

  try {
    const user = await getUserInfo();
    if (!user?.id) {
      return Response.json(
        {
          code: -1,
          message: 'Authentication required',
        },
        { status: 401 }
      );
    }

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
      visibility: 'private',
      userId: user.id,
      maxBytes: 10 * 1024 * 1024,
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
