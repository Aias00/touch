import { getApiErrorMessage } from '@/shared/lib/errors';
import { respData, respErr } from '@/shared/lib/resp';
import { getSignUser } from '@/shared/models/user';
import { quoteHotExport } from '@/shared/services/hot/export-tasks';

export async function POST(request: Request) {
  try {
    const user = await getSignUser();
    if (!user) {
      return respErr('no auth, please sign in');
    }

    const { itemIds = [] } = await request.json();
    const quote = await quoteHotExport({ itemIds });

    return respData({ quote });
  } catch (error: any) {
    console.log('quote hot export failed', error);
    return respErr(getApiErrorMessage(error, 'quote hot export failed'));
  }
}
