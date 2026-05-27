import type { MetadataRoute } from 'next';

import { envConfigs } from '@/config';
import { defaultLocale, locales } from '@/config/locale';
import { docsSource, pagesSource, postsSource } from '@/core/docs/source';

const PUBLIC_ROUTES = [
  '',
  '/pricing',
  '/showcases',
  '/hot',
  '/blog',
  '/updates',
  '/ai-image-generator',
  '/ai-video-generator',
  '/ai-music-generator',
  '/chat',
];

function getBaseUrl() {
  return envConfigs.app_url.replace(/\/$/, '');
}

function localizePath(path: string, locale: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (locale === defaultLocale) {
    return normalizedPath === '/' ? '' : normalizedPath;
  }

  return normalizedPath === '/' ? `/${locale}` : `/${locale}${normalizedPath}`;
}

function normalizeSourceUrl(url: string) {
  if (!url) return '/';
  return url.startsWith('/') ? url : `/${url}`;
}

function buildLocalizedUrl(path: string, locale: string) {
  return `${getBaseUrl()}${localizePath(path, locale) || '/'}`;
}

function getStaticEntries(): MetadataRoute.Sitemap {
  const now = new Date();

  return locales.flatMap((locale) =>
    PUBLIC_ROUTES.map((path) => ({
      url: buildLocalizedUrl(path || '/', locale),
      lastModified: now,
      changeFrequency: path === '' ? 'weekly' : 'monthly',
      priority: path === '' ? 1 : 0.7,
    }))
  );
}

function getContentEntries(): MetadataRoute.Sitemap {
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const now = new Date();

  for (const locale of locales) {
    const docsPages = docsSource.getPages(locale) || [];
    const staticPages = pagesSource.getPages(locale) || [];
    const blogPosts = postsSource.getPages(locale) || [];

    for (const page of [...docsPages, ...staticPages, ...blogPosts]) {
      const path = normalizeSourceUrl(page.url);
      const url = buildLocalizedUrl(path, locale);

      entries.set(url, {
        url,
        lastModified: now,
        changeFrequency: path.startsWith('/blog/') ? 'monthly' : 'weekly',
        priority: path === '/docs' ? 0.8 : 0.7,
      });
    }
  }

  return Array.from(entries.values());
}

export default function sitemap(): MetadataRoute.Sitemap {
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();

  for (const entry of [...getStaticEntries(), ...getContentEntries()]) {
    entries.set(entry.url, entry);
  }

  return Array.from(entries.values());
}
