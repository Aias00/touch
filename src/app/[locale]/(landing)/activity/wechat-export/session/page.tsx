import { getTranslations } from 'next-intl/server';

import { Empty } from '@/shared/blocks/common';
import { getUserInfo } from '@/shared/models/user';
import { getLatestWechatSessionSummary } from '@/shared/services/wechat/session';
import { SessionPanel } from '@/shared/blocks/wechat-export/session-panel';

export default async function WechatExportSessionPage() {
  const user = await getUserInfo();
  if (!user) {
    return <Empty message="no auth, please sign in" />;
  }

  const t = await getTranslations('activity.wechat-export.session');
  const session = await getLatestWechatSessionSummary(user.id);

  return (
    <SessionPanel
      session={session}
      title={t('title')}
      description={t('description')}
      labels={{
        connected: t('connected'),
        notConnected: t('not_connected'),
        openQrcode: t('open_qrcode'),
        polling: t('polling'),
        logout: t('logout'),
        refresh: t('refresh'),
        expiresAt: t('expires_at'),
        lastValidatedAt: t('last_validated_at'),
        unknown: t('unknown'),
      }}
    />
  );
}
