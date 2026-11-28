import { Analytics } from '@vercel/analytics/next';
import type { Metadata } from 'next';
import './globals.css';
import { Tour } from '@/components/Tour';
import { THEME_SCRIPT } from '@/components/ThemeToggle';

export const metadata: Metadata = {
  title: { default: 'Entoli', template: '%s · Entoli' },
  description: 'The AIUIC for developers: make your app operable by intent, typed or spoken.',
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
