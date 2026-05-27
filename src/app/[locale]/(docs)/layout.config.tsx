import Image from 'next/image';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

import { i18n } from '@/core/docs/source';
import { envConfigs } from '@/config';

export function baseOptions(locale: string): BaseLayoutProps {
  const prefix = `/${locale === 'zh' ? 'zh' : 'en'}`;
  const copy = {
    zh: {
      hot: '热点',
      export: '微信导出',
      pricing: '价格',
      docs: '文档',
    },
    en: {
      hot: 'Hot Topics',
      export: 'WeChat Export',
      pricing: 'Pricing',
      docs: 'Docs',
    },
  }[locale === 'zh' ? 'zh' : 'en'];

  return {
    links: [
      {
        type: 'main',
        text: copy.hot,
        url: `${prefix}/hot`,
        active: 'nested-url',
      },
      {
        type: 'main',
        text: copy.export,
        url: `${prefix}/activity`,
        active: 'nested-url',
      },
      {
        type: 'main',
        text: copy.pricing,
        url: `${prefix}/pricing`,
        active: 'url',
      },
      {
        type: 'main',
        text: copy.docs,
        url: `${prefix}/docs`,
        active: 'nested-url',
      },
    ],
    nav: {
      title: (
        <div className="flex items-center gap-3">
          <Image
            src={envConfigs.app_logo}
            alt={envConfigs.app_name}
            width={28}
            height={28}
            className="rounded-sm"
          />
          <div className="flex flex-col leading-none">
            <span className="text-primary text-lg font-bold">
              {envConfigs.app_name}
            </span>
            <span className="text-muted-foreground text-[11px] font-medium uppercase tracking-[0.16em]">
              {copy.docs}
            </span>
          </div>
        </div>
      ),
      transparentMode: 'top',
      url: `${prefix}/docs`,
    },
    i18n,
  };
}
