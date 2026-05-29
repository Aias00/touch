import { getApiErrorMessage } from '@/shared/lib/errors';
import { respErr } from '@/shared/lib/resp';
import { getSignUser } from '@/shared/models/user';
import { findHotExportArtifactById } from '@/shared/models/hot_export_artifact';
import { getStorageService } from '@/shared/services/storage';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSignUser();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const probe = searchParams.get('probe') === '1';

    const artifact = await findHotExportArtifactById(id);
    if (!artifact) {
      return respErr('artifact not found');
    }
    if (artifact.userId !== user.id) {
      return respErr('no permission');
    }

    if (probe) {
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

    if (!artifact.downloadUrl) {
      return respErr('artifact has no download url');
    }

    const storageService = await getStorageService();
    const result = await storageService.downloadObject({
      key: artifact.storageKey,
    });

    if (!result || !result.body) {
      return respErr('failed to download artifact');
    }

    const contentTypeMap: Record<string, string> = {
      html: 'text/html; charset=utf-8',
      txt: 'text/plain; charset=utf-8',
      markdown: 'text/markdown; charset=utf-8',
      json: 'application/json; charset=utf-8',
    };

    return new Response(Buffer.from(result.body), {
      headers: {
        'Content-Type': contentTypeMap[artifact.format] || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(artifact.fileName)}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: any) {
    console.log('download hot artifact failed', error);
    return respErr(getApiErrorMessage(error, 'download hot artifact failed'));
  }
}
