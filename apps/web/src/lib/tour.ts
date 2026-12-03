/**
 * The guided tour: Entoli shows itself, out loud. Each stop is a page, the element to look at, and what Entoli says.
 * `:app` in a path is the person's first app (found on the dashboard); stops that need an app are skipped without one.
 * Client-safe: no server imports.
 */
export type Stop = { path: string; target?: string; say: string; needsApp?: boolean };

export const SITE_TOUR: Stop[] = [
  { path: '/', target: '.lp-hero h1', say: 'Hi, I am Entoli. I make apps work by voice. Let me show you around: you will not need to click anything.' },
  { path: '/', target: '#how', say: 'Four steps. You connect your app, or just an idea. I read the code and interview you about it. You try your new voice menus on a phone. Then I ship them to your repository, and you approve.' },
  { path: '/', target: '#layers', say: 'Three layers, and you choose for each app. Layer one: I run some of your features, like a calendar or a menu. Layer two: the AI is woven into your app; without it, people can use only part of it. Layer three: the AI runs the whole app, and people just speak.' },
  { path: '/', target: '#modes', say: 'Two voices. Base: people speak, and I do it. Max: I also speak back. Layers two and three always have a voice.' },
  { path: '/', target: '#studio', say: 'The studio is where we work together. I ask, you answer out loud, and a bar shows how well I understand your app.' },
  { path: '/', target: '#safe', say: 'And it is safe by design. Anything that pays, sends or deletes waits for a yes. Small changes can be undone. And nothing reaches your code without your approval.' },
  { path: '/', target: '#pricing', say: 'One subscription, with tokens every month. You choose Layer one or Layer two for each app, at the same price. Or Teams, where we do it all for you. Tokens you do not use stay yours.' },
  { path: '/', target: '.lp-cta .btn.primary', say: 'That is the tour. Say "get started" whenever you are ready, or press the button.' },
];

export const APP_TOUR: Stop[] = [
  { path: '/dashboard', target: 'h1', say: 'These are your apps. Everything here works by voice: try "open" and the name of an app.' },
  { path: '/dashboard', target: '.page-head .btn.primary', say: 'To add one, press New app, or just say "connect" and your repository, like "connect acme slash shop".' },
  { path: '/dashboard', target: '.dock-fab', say: 'This button opens me anywhere. Press slash, or turn on live voice, and talk.' },
  { path: '/dashboard/apps/:app/studio', target: '.progress-card', say: 'This is the studio for :name. The bar fills as we go. It only reaches one hundred percent once you have tried the menus and told me they work.', needsApp: true },
  { path: '/dashboard/apps/:app/studio', target: '.steps-list', say: 'Six steps, one at a time. Read your app, tell me about it, match your style, integrate, try it on a phone, and ship.', needsApp: true },
  { path: '/dashboard/apps/:app/map', target: '.feature-list', say: 'Here are the features I found in your code. For each one you choose: Layer two, Layer one, or off.', needsApp: true },
  { path: '/dashboard/billing', target: 'h1', say: 'And here are your tokens: what you have, and what each thing costs. That is the tour. Say "interview me" in the studio when you want to start.' },
];

export type TourState = { tour: 'site' | 'app'; i: number; app?: string; name?: string };
export const TOUR_KEY = 'entoli:tour';
export const stopsOf = (t: TourState['tour']) => (t === 'site' ? SITE_TOUR : APP_TOUR);
