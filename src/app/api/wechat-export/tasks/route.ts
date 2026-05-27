import { PERMISSIONS } from '@/core/rbac';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { hasPermission } from '@/shared/services/rbac';
import {
  createWechatExportTaskForUser,
  listWechatExportTasksForUser,
} from '@/shared/services/wechat/tasks';

export async function GET(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get('page') || '1', 10) || 1;
    const pageSize =
      Number.parseInt(searchParams.get('pageSize') || '20', 10) || 20;
    const status = searchParams.get('status') || undefined;

    const result = await listWechatExportTasksForUser({
      userId: user.id,
      status,
      page,
      limit: pageSize,
    });

    return respData(result);
  } catch (error: any) {
    console.log('list wechat export tasks failed', error);
    return respErr(error?.message || 'list wechat export tasks failed');
  }
}

export async function POST(request: Request) {
  try {
    const user = await getUserInfo();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const {
      articleIds = [],
      formats = [],
      includeComments = false,
      includeMetadata = false,
      retentionDays,
    } = await request.json();
    const canUseEnhancedData = await hasPermission(
      user.id,
      PERMISSIONS.ADMIN_ACCESS
    );

    const result = await createWechatExportTaskForUser({
      userId: user.id,
      articleIds,
      formats,
      includeComments: canUseEnhancedData ? includeComments : false,
      includeMetadata: canUseEnhancedData ? includeMetadata : false,
      retentionDays,
    });

    return respData({
      task: result.task,
      quote: result.quote,
      selectedArticleCount: result.selectedArticles.length,
    });
  } catch (error: any) {
    console.log('create wechat export task failed', error);
    return respErr(error?.message || 'create wechat export task failed');
  }
}
