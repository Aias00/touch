import { redirect } from '@/core/i18n/navigation';

export default async function AdminHotPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  redirect({ href: '/admin/hot/sources', locale });
}
