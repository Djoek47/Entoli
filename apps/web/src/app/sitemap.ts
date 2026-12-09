import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';

/** The public pages; the dashboard and the APIs are not for search engines. */
const PAGES = ['', '/pricing', '/about', '/docs', '/docs/skill', '/docs/layer3', '/docs/voice', '/docs/safety', '/terms', '/privacy'];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PAGES.map((p) => ({ url: `${base}${p}`, changeFrequency: p ? 'monthly' : 'weekly', priority: p ? 0.6 : 1 }));
}
