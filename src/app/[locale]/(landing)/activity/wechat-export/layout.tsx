import { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';

export default async function WechatExportLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = await getTranslations('activity.wechat-export');

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">{t('title')}</h2>
        <p className="text-muted-foreground text-sm">{t('description')}</p>
      </div>

      {children}
    </div>
  );
}
