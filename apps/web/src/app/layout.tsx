import { Analytics } from '@vercel/analytics/next';
import type { Metadata } from 'next';
import './globals.css';
import { Tour } from '@/components/Tour';
import { THEME_SCRIPT } from '@/components/ThemeToggle';

const SITE = (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/$/, '');
const DESCRIPTION = 'Entoli learns your app, asks you about it, and ships voice menus into your code.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Entoli · Your app, by voice', template: '%s · Entoli' },
  description: DESCRIPTION,
  openGraph: { type: 'website', siteName: 'Entoli', title: 'Entoli · Your app, by voice', description: DESCRIPTION, url: '/' },
  twitter: { card: 'summary_large_image', title: 'Entoli · Your app, by voice', description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
      </head>
      <body>{children}<Tour /><Analytics /></body>
    </html>
  );
}
