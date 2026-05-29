import { getApiErrorMessage } from '@/shared/lib/errors';
import { PERMISSIONS } from '@/core/rbac';
import { respData, respErr } from '@/shared/lib/resp';
import { getUserInfo } from '@/shared/models/user';
import { hasPermission } from '@/shared/services/rbac';
import { quoteWechatExportTask } from '@/shared/services/wechat/tasks';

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

    const result = await quoteWechatExportTask({
      userId: user.id,
      articleIds,
      formats,
      includeComments: canUseEnhancedData ? includeComments : false,
      includeMetadata: canUseEnhancedData ? includeMetadata : false,
      retentionDays,
    });

    return respData({
      quote: result.quote,
      selectedArticleCount: result.selectedArticles.length,
    });
  } catch (error: any) {
    console.log('quote wechat export task failed', error);
    return respErr(getApiErrorMessage(error, 'quote wechat export task failed'));
  }
}
