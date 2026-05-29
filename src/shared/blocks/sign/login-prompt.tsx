'use client';

import { useTranslations } from 'next-intl';

import { useAppContext } from '@/shared/contexts/app';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent } from '@/shared/components/ui/card';

export function LoginPrompt({
  total,
}: {
  total: number;
}) {
  const t = useTranslations('pages.blog');
  const { setIsShowSignModal } = useAppContext();

  return (
    <Card className="bg-muted/40 border-dashed">
      <CardContent className="flex flex-col items-center gap-4 py-8 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="space-y-1">
          <p className="text-foreground font-medium">
            {t('messages.login_prompt', { total })}
          </p>
          <p className="text-muted-foreground text-sm">
            {t('messages.summary')}
          </p>
        </div>
        <Button onClick={() => setIsShowSignModal(true)} size="lg">
          {t('messages.login_button')}
        </Button>
      </CardContent>
    </Card>
  );
}
