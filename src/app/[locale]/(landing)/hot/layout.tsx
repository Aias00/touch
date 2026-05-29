import { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';

import { ConsoleLayout } from '@/shared/blocks/console/layout';

export default async function HotLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = await getTranslations('hot.sidebar');

  return (
    <ConsoleLayout
      title={t('title')}
      nav={t.raw('nav')}
      showHeader={false}
      className="py-16 md:py-20"
    >
      {children}
    </ConsoleLayout>
  );
}
