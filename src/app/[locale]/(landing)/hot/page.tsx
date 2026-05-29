import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ExternalLink, Search } from 'lucide-react';

import { Empty } from '@/shared/blocks/common';
import { LoginPrompt } from '@/shared/blocks/sign/login-prompt';
import { ExportButton } from '@/shared/blocks/hot/export-button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Link } from '@/core/i18n/navigation';
import { getSignUser } from '@/shared/models/user';
import { getPostsAndCategories } from '@/shared/models/post';
import { getHotItemsForDisplay, groupHotItemsByDay, countHotItems } from '@/shared/models/hot_item';

export const revalidate = 3600;

export default async function HotPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const { q = '' } = await searchParams;
  const t = await getTranslations('pages.blog');

  const sessionUser = await getSignUser();
  const isLoggedIn = !!sessionUser;

  const PUBLIC_PREVIEW_LIMIT = 5;

  const [hotItems, totalCount, localContent] = await Promise.all([
    getHotItemsForDisplay({
      query: isLoggedIn ? q : '',
      limit: isLoggedIn ? 160 : PUBLIC_PREVIEW_LIMIT,
    }),
    countHotItems(),
    getPostsAndCategories({
      locale,
      page: 1,
      limit: 6,
      postPrefix: '/hot/',
      categoryPrefix: '/hot/category/',
    }),
  ]);

  const displayItems = isLoggedIn
    ? hotItems
    : hotItems.map((item) => ({ ...item, body: null, reason: null, quoted: null }));

  const groupedItems = groupHotItemsByDay(displayItems);

  return (
    <section>
      <div className="container space-y-12">
        <div className="space-y-4 text-center">
          <h1 className="text-foreground text-3xl font-bold md:text-4xl">
            {t('page.title')}
          </h1>
          <p className="text-muted-foreground mx-auto max-w-3xl text-balance text-base md:text-lg">
            {t('page.sections.blog.description')}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('messages.crumb')}</CardTitle>
            <CardDescription>{t('messages.summary')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form action={`/${locale === 'en' ? '' : locale}/hot`.replace('//', '/')} className="flex flex-wrap gap-3">
              <div className="relative min-w-0 flex-1">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  name="q"
                  defaultValue={q}
                  placeholder={isLoggedIn
                    ? (locale === 'zh' ? '搜索标题、摘要、来源或标签' : 'Search title, summary, source or tag')
                    : (locale === 'zh' ? '登录后可搜索全部内容' : 'Sign in to search')
                  }
                  disabled={!isLoggedIn}
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="outline" disabled={!isLoggedIn}>
                {locale === 'zh' ? '筛选' : 'Filter'}
              </Button>
              {q && isLoggedIn ? (
                <Button asChild variant="ghost">
                  <Link href="/hot">{locale === 'zh' ? '清空' : 'Clear'}</Link>
                </Button>
              ) : null}
            </form>

            {groupedItems.length === 0 ? (
              <div className="text-muted-foreground py-8 text-sm">
                {t('messages.no_content')}
              </div>
            ) : (
              <div className="space-y-10">
                {groupedItems.map(([day, items]) => (
                  <section key={day} className="space-y-4">
                    <div className="border-border flex items-baseline justify-between border-b pb-2">
                      <h2 className="text-foreground text-lg font-semibold">{day}</h2>
                      {!isLoggedIn && (
                        <span className="text-muted-foreground text-xs">
                          {locale === 'zh'
                            ? `预览 ${PUBLIC_PREVIEW_LIMIT}/${totalCount} 条`
                            : `Preview ${PUBLIC_PREVIEW_LIMIT} of ${totalCount}`}
                        </span>
                      )}
                    </div>
                    <div className="space-y-4">
                      {items.map((item) => (
                        <Card key={item.id}>
                          <CardContent className="space-y-4 p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                  <span className="font-mono tabular-nums">{item.timeLabel}</span>
                                  <Badge variant="secondary">{item.badge || '精选'}</Badge>
                                  {item.score !== null ? (
                                    <Badge variant="outline">
                                      {t('messages.score_label')} {item.score}
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="text-muted-foreground text-sm">
                                  {item.sourceName}
                                  {item.sourceHandle ? ` · ${item.sourceHandle}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-1">
                                {isLoggedIn ? (
                                  <ExportButton
                                    itemId={item.id}
                                    triggerLabel={locale === 'zh' ? '导出原文' : 'Source'}
                                    title={t('export_dialog.title')}
                                    description={t('export_dialog.description')}
                                    submitLabel={t('export_dialog.submit')}
                                    cancelLabel={t('export_dialog.cancel')}
                                  />
                                ) : null}
                                {item.canonicalUrl ? (
                                  <Button asChild variant="ghost" size="sm">
                                    <a href={item.canonicalUrl} target="_blank" rel="noreferrer">
                                      <ExternalLink className="mr-1 size-4" />
                                      {locale === 'zh' ? '查看原文' : 'Open'}
                                    </a>
                                  </Button>
                                ) : null}
                              </div>
                            </div>

                            {item.title ? (
                              <h3 className="text-foreground text-xl font-semibold text-balance">
                                {item.title}
                              </h3>
                            ) : null}

                            {item.body ? (
                              <p className="text-foreground/90 whitespace-pre-line text-sm leading-7 md:text-base">
                                {item.body}
                              </p>
                            ) : null}

                            {item.quoted ? (
                              <blockquote className="text-muted-foreground border-border border-l-2 pl-4 text-sm leading-7">
                                {item.quoted}
                              </blockquote>
                            ) : null}

                            {item.reason ? (
                              <div className="bg-muted/40 rounded-lg px-4 py-3 text-sm leading-7">
                                <span className="font-medium">
                                  {locale === 'zh' ? '推荐理由：' : 'Why it matters: '}
                                </span>
                                {item.reason}
                              </div>
                            ) : null}

                            {item.tags.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {item.tags.map((tag) => (
                                  <Badge key={tag} variant="outline">
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </section>
                ))}

                {!isLoggedIn && (
                  <LoginPrompt total={totalCount} />
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{locale === 'zh' ? '深度观察' : 'Deep Dives'}</CardTitle>
            <CardDescription>
              {locale === 'zh'
                ? '除了热点列表，这里还收录了可长期阅读和沉淀的观察稿。'
                : 'Beyond the live topic stream, keep long-form observations and reusable analysis here.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {localContent.posts.length === 0 ? (
              <Empty message={t('messages.no_content')} />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {localContent.posts.map((post) => (
                  <Card key={post.slug}>
                    <CardContent className="space-y-3 p-5">
                      <div className="text-muted-foreground text-sm">{post.created_at}</div>
                      <h3 className="text-foreground text-lg font-semibold text-balance">
                        {post.title}
                      </h3>
                      <p className="text-muted-foreground text-sm leading-7">
                        {post.description}
                      </p>
                      <Button asChild variant="outline" size="sm">
                        <Link href={post.url || '/hot'}>{locale === 'zh' ? '阅读详情' : 'Read more'}</Link>
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </section>
  );
}
