import { redirect } from '@/core/i18n/navigation';

export default async function WechatExportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  redirect({ href: '/activity/wechat-export/session', locale });
}
