import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import { envConfigs } from '@/config';
import { canAccessAdmin } from '@/core/rbac/permission';
import { getSignUser } from '@/shared/models/user';
import { importDefaultHotFeedSnapshot } from '@/shared/services/hot-feed-store';

export async function POST() {
  const user = await getSignUser();
  if (!user) {
    return NextResponse.json(
      {
        code: -1,
        message: 'User not authenticated',
      },
      { status: 401 }
    );
  }

  const allowed = await canAccessAdmin(user.id);
  if (!allowed) {
    return NextResponse.json(
      {
        code: -1,
        message: 'Permission denied',
      },
      { status: 403 }
    );
  }

  await importDefaultHotFeedSnapshot();

  const requestHeaders = await headers();
  const referer = requestHeaders.get('referer');
  const fallbackUrl = new URL('/zh/admin/hot/sources', envConfigs.app_url);
  const redirectUrl = referer ? new URL(referer) : fallbackUrl;

  return NextResponse.redirect(redirectUrl, {
    status: 303,
  });
}
