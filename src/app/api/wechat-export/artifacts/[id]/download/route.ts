import { getApiErrorMessage } from '@/shared/lib/errors';
import { respErr } from '@/shared/lib/resp';
import { findWechatExportArtifactById } from '@/shared/models/wechat_export_artifact';
import { getStorageService } from '@/shared/services/storage';
import { getUserInfo } from '@/shared/models/user';

function buildAsciiFallbackFileName(fileName: string) {
  const normalized = fileName.normalize('NFKD').replace(/[^\x20-\x7E]/g, '');
  const sanitized = normalized.replace(/["\\]/g, '_').trim();
  return sanitized || 'wechat-export';
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { id } = await params;
    const artifact = await findWechatExportArtifactById(id);
    if (!artifact || artifact.userId !== user.id) {
      return respErr('wechat export artifact not found');
    }
    if (artifact.deletedAt || !artifact.downloadUrl) {
      return respErr('wechat export artifact is unavailable');
    }

    const { searchParams } = new URL(request.url);
    if (searchParams.get('probe') === '1') {
      return Response.json({
        code: 0,
        message: 'ok',
        data: {
          id: artifact.id,
          fileName: artifact.fileName,
          format: artifact.format,
        },
      });
    }

    const storageService = await getStorageService();
    const object = await storageService.downloadObject({
      key: artifact.storageKey,
    });
    const fallbackFileName = buildAsciiFallbackFileName(artifact.fileName);

    return new Response(Buffer.from(object.body), {
      headers: {
        'Content-Type': object.contentType || 'application/octet-stream',
        'Content-Length': String(object.contentLength || object.body.byteLength),
        'Content-Disposition': `attachment; filename="${fallbackFileName}"; filename*=UTF-8''${encodeURIComponent(
          artifact.fileName
        )}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: any) {
    console.log('download wechat export artifact failed', error);
    return respErr(getApiErrorMessage(error, 'download wechat export artifact failed'));
  }
}
