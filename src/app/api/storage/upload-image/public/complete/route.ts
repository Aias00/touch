import { respData } from '@/shared/lib/resp';
import { completeImageUpload } from '@/shared/lib/upload-image-server';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { key, uploadToken } = body as {
      key?: string;
      uploadToken?: string;
    };

    if (!key || !uploadToken) {
      return Response.json(
        {
          code: -1,
          message: 'Invalid upload completion payload',
        },
        { status: 400 }
      );
    }

    const result = await completeImageUpload({
      key,
      token: uploadToken,
    });

    return respData(result);
  } catch (e: any) {
    return Response.json(
      {
        code: -1,
        message: e?.message || 'upload completion failed',
      },
      { status: 400 }
    );
  }
}
