/**
 * What KIND of app is this? A store asks different questions from a game.
 *
 * Classified from evidence Entoli already has (the features, screens, routes and
 * dependencies the scan found, plus anything the person has said), never from
 * the app's name alone. Each category brings its own interview questions: the
 * things that matter for operating THAT kind of app by voice.
 */
import type { Skill } from '@entoli/sdk/skill';

export type CategoryId =
  | 'ecommerce' | 'restaurant' | 'booking' | 'social' | 'messaging' | 'productivity' | 'media' | 'game'
  | 'dashboard' | 'finance' | 'health' | 'education' | 'travel' | 'crm' | 'devtool' | 'marketplace' | 'general';

/** `covers`: generic topics this question answers too (so they are not asked again in other words). */
export type CategoryQuestion = { id: string; ask: string; weight: number; why: string; covers?: string[] };

export type Category = {
  id: CategoryId;
  label: string;
  /** Words in features, screens, routes or what the person said. */
  words: RegExp;
  /** Dependencies that are strong evidence. */
  deps?: RegExp;
  questions: CategoryQuestion[];
};

const q = (id: string, ask: string, why: string, weight = 6, covers?: string[]): CategoryQuestion => ({ id, ask, why, weight, ...(covers ? { covers } : {}) });

export const CATEGORIES: Category[] = [
  {
    id: 'ecommerce', label: 'Online store', words: /\b(cart|checkout|product|shop|store|order|basket|sku|catalog(ue)?|wishlist|coupon|shipping)\b/i, deps: /stripe|shopify|commerce|medusa|saleor|snipcart/i,
    questions: [
      q('buy-by-voice', 'Should people be able to buy by voice, or only search and fill their cart? Paying always shows exactly what will be charged and asks for a yes.', 'payments are the riskiest act in a store', 8),
      q('find-products', 'How do people usually look for a product: by name, by category, by size or colour, by price?', 'decides which filters become voice slots'),
      q('order-status', 'Can a customer ask about an order they already placed, like "where is my order"?', 'a common voice request'),
      q('returns', 'Can orders be cancelled or returned from the app, and until when?', 'decides undo for orders'),
    ],
  },
  {
    id: 'restaurant', label: 'Restaurant or menu', words: /\b(menu|dish|table|reservation|takeaway|delivery|order|kitchen|recipe|ingredient|allerg\w*)\b/i,
    questions: [
      q('order-flow', 'Walk me through an order: does someone pick dishes, choose options like size or sides, then confirm?', 'the order becomes one spoken sentence', 8, ['top-task']),
      q('allergens', 'Should Entoli answer questions about ingredients and allergens? Where does that information live?', 'knowledge that must be exact'),
      q('tables', 'Can people book a table, and for how many people at most?', 'booking slots and limits'),
    ],
  },
  {
    id: 'booking', label: 'Booking and scheduling', words: /\b(book(ing)?|appointment|reservation|calendar|schedule|slot|availability|event|meeting|reschedule)\b/i, deps: /fullcalendar|date-fns|dayjs|luxon|cal\.com/i,
    questions: [
      q('what-booked', 'What do people book: a time with someone, a room, a seat, a service?', 'the core act', 8, ['top-task']),
      q('reschedule', 'Can a booking be moved or cancelled after it is made? Is there a deadline or a fee?', 'decides undo and confirmation'),
      q('others', 'Does booking notify or involve another person, like a staff member or a guest?', 'acts that reach others always ask first'),
    ],
  },
  {
    id: 'social', label: 'Social or community', words: /\b(post|feed|follow(er)?s?|like|comment|share|profile|friend|story|reaction|mention|timeline)\b/i,
    questions: [
      q('posting', 'Can people publish by voice? A post is seen by others, so Entoli would always read it back and ask before publishing.', 'publishing reaches other people', 8),
      q('privacy', 'Who can see what someone posts: everyone, followers, or chosen people?', 'decides how careful posting must be'),
      q('moderation', 'Are there things Entoli must never do for a user, like deleting someone else\'s comment or blocking people?', 'what stays manual'),
    ],
  },
  {
    id: 'messaging', label: 'Messaging or chat', words: /\b(message|chat|inbox|conversation|thread|reply|send|dm|channel|notification)\b/i, deps: /socket\.io|pusher|ably|stream-chat|twilio/i,
    questions: [
      q('send', 'When someone dictates a message, should Entoli send it straight away or read it back first?', 'sending reaches another person', 8),
      q('read-out', 'Should Entoli read new messages out loud when asked?', 'a voice-first feature'),
      q('groups', 'Are there group conversations, and can people be added or removed by voice?', 'acts that affect others'),
    ],
  },
  {
    id: 'productivity', label: 'Productivity (notes, tasks, projects)', words: /\b(note|todo|task|project|board|list|checklist|reminder|tag|label|folder|document|doc|kanban)\b/i,
    questions: [
      q('capture', 'What is the one thing people do most: add a note, add a task, move something along?', 'the act that should be fastest by voice', 8, ['top-task']),
      q('organise', 'How are things organised: tags, folders, projects, due dates, priorities?', 'these become slots people say'),
      q('shared', 'Is anything shared with other people, like a team board or a shared list?', 'shared changes always ask first'),
    ],
  },
  {
    id: 'media', label: 'Media (video, music, articles)', words: /\b(video|play(er|list)?|music|song|track|album|podcast|episode|article|blog|stream|watch|listen|subtitle)\b/i,
    questions: [
      q('playback', 'Which controls matter by voice: play, pause, skip, volume, speed, subtitles?', 'hands-free control is why people use voice here', 8, ['top-task']),
      q('discover', 'How do people find something to watch, listen to or read?', 'search and recommendations'),
      q('library', 'Can people save things, make playlists, or download for later?', 'library acts'),
    ],
  },
  {
    id: 'game', label: 'Game', words: /\b(game|level|score|player|lives|enemy|quest|inventory|leaderboard|match|round|board|card|puzzle|spawn)\b/i, deps: /phaser|three|pixi|babylon|kaboom|excalibur|matter-js|cannon/i,
    questions: [
      q('controls', 'Which in-game actions make sense by voice: menus and settings only, or moves in the game itself?', 'real-time play is too fast for voice; menus are not', 8, ['top-task']),
      q('pause', 'Should "pause", "resume" and "restart" always work by voice?', 'the safest wins'),
      q('purchases', 'Are there purchases or anything that spends real money? Those stay manual or always ask.', 'never by accident', 7),
    ],
  },
  {
    id: 'dashboard', label: 'Dashboard or admin', words: /\b(dashboard|admin|report|chart|metric|analytics|kpi|filter|export|table|users?|role|permission|audit)\b/i, deps: /recharts|chart\.js|echarts|d3|tremor|ag-grid|tanstack\/react-table/i,
    questions: [
      q('questions', 'What do people ask this dashboard most: a number, a trend, a comparison, a list?', 'questions become read-only acts that answer instantly', 8, ['top-task']),
      q('filters', 'Which filters matter: date ranges, teams, regions, products?', 'these become slots'),
      q('admin-acts', 'Which admin actions change other people\'s accounts (roles, access, deletion)? Those always ask first, or stay manual.', 'reaches others'),
    ],
  },
  {
    id: 'finance', label: 'Finance or payments', words: /\b(payment|invoice|budget|transaction|wallet|bank|balance|transfer|expense|income|tax|subscription|billing|payout)\b/i,
    questions: [
      q('money-moves', 'Can money move from this app (pay, transfer, refund)? Entoli would show exactly the amount and recipient and ask for a yes, every time.', 'the most sensitive acts', 9),
      q('read-only', 'What should people be able to ask without changing anything: balances, recent spending, upcoming bills?', 'safe, useful voice answers'),
      q('limits', 'Are there limits or approvals, like a second person signing off?', 'decides what stays manual'),
    ],
  },
  {
    id: 'health', label: 'Health or fitness', words: /\b(workout|exercise|meal|calorie|step|sleep|weight|symptom|medication|dose|heart|run|training|habit|water)\b/i,
    questions: [
      q('logging', 'What do people log most: a workout, a meal, a dose, a mood? Logging by voice is usually the biggest win.', 'hands-free logging', 8, ['top-task']),
      q('medical', 'Is any of this medical advice or medication? Entoli would only repeat what the app already says, never give advice.', 'knowledge must stay exact'),
      q('sharing', 'Is anything shared with a coach, doctor or family?', 'reaches others'),
    ],
  },
  {
    id: 'education', label: 'Education or learning', words: /\b(course|lesson|quiz|exam|student|teacher|class|grade|assignment|module|flashcard|lecture)\b/i,
    questions: [
      q('learner', 'Who uses it: students, teachers, or both? What does each do most?', 'different acts per role', 8, ['top-task']),
      q('quiz', 'Should a learner be able to answer a quiz by voice, or only navigate?', 'what voice can be trusted with'),
      q('grades', 'Can grades or submissions be changed after they are made?', 'undo and who it affects'),
    ],
  },
  {
    id: 'travel', label: 'Travel or maps', words: /\b(map|trip|route|hotel|flight|destination|itinerary|location|directions|booking|place|nearby)\b/i, deps: /leaflet|mapbox|google-maps|maplibre/i,
    questions: [
      q('find-place', 'What do people look for: a place, a route, a booking, things nearby?', 'the core act', 8, ['top-task']),
      q('location', 'Can Entoli use the person\'s location? It would always ask the browser first.', 'privacy'),
      q('book', 'Can trips or bookings be paid for or cancelled in the app?', 'money and undo'),
    ],
  },
  {
    id: 'crm', label: 'CRM or sales', words: /\b(lead|deal|contact|pipeline|account|opportunity|customer|prospect|follow[- ]?up|crm|quote)\b/i,
    questions: [
      q('log-activity', 'After a call or meeting, what do people record: a note, a next step, a deal stage?', 'voice logging right after a call', 8, ['top-task']),
      q('outreach', 'Can the app email or message customers? Entoli would always read it back first.', 'reaches customers'),
      q('pipeline', 'What do people ask about their pipeline: totals, who to call next, deals closing soon?', 'read-only questions'),
    ],
  },
  {
    id: 'devtool', label: 'Developer tool', words: /\b(deploy|build|repo|commit|branch|api key|token|webhook|log|environment|pipeline|release|server|database)\b/i,
    questions: [
      q('dangerous', 'Which actions affect production: deploys, rollbacks, deleting data, rotating keys? Those stay manual or ask with the exact target.', 'the costliest mistakes', 9),
      q('status', 'What do people ask most: build status, errors, usage, who changed what?', 'read-only answers'),
    ],
  },
  {
    id: 'marketplace', label: 'Marketplace', words: /\b(listing|seller|buyer|offer|bid|auction|vendor|marketplace|review|rating|payout)\b/i,
    questions: [
      q('roles', 'Who uses it: buyers, sellers, or both? What does each do most?', 'different acts per role', 8, ['top-task']),
      q('offers', 'Can people make offers or bids by voice? Those commit money and would always ask.', 'money'),
      q('listings', 'Can sellers create or edit a listing by voice, with photos added by hand?', 'what voice can do alone'),
    ],
  },
  { id: 'general', label: 'General app', words: /$^/, questions: [] },
];

export type Classification = { category: CategoryId; label: string; confidence: number; runnerUp: CategoryId | null; evidence: string[] };

/** Classify from the skill (features, screens, routes), dependencies and anything said so far. */
export function classify(input: { skill?: Skill | null; deps?: string[]; text?: string; kind?: string }): Classification {
  const parts: string[] = [];
  const skill = input.skill;
  if (skill) {
    parts.push(skill.app.name);
    for (const a of skill.acts) parts.push(a.name.replace(/[._-]/g, ' '), a.title ?? '', a.description ?? '', ...a.phrases);
    for (const n of skill.map) parts.push(n.title, n.path ?? '');
    for (const k of skill.knowledge) parts.push(k.topic);
  }
  if (input.text) parts.push(input.text, input.text); // what the person said counts double
  const hay = parts.join(' \n ').replace(/([a-z])([A-Z])/g, '$1 $2');
  const deps = (input.deps ?? []).join(' ');
  const scores = CATEGORIES.filter((c) => c.id !== 'general').map((c) => {
    const words = hay.match(new RegExp(c.words.source, 'gi')) ?? [];
    const distinct = new Set(words.map((w) => w.toLowerCase()));
    const depHit = c.deps && c.deps.test(deps) ? 3 : 0;
    return { c, score: distinct.size * 2 + Math.min(words.length, 12) * 0.5 + depHit, words: [...distinct], depHit };
  }).sort((a, b) => b.score - a.score);
  const [top, second] = scores;
  if (input.kind === 'react-native' || !top || top.score < 3) return { category: 'general', label: 'General app', confidence: 0, runnerUp: top && top.score > 0 ? top.c.id : null, evidence: [] };
  const confidence = Math.min(0.95, top.score / (top.score + (second?.score ?? 0) + 2));
  return {
    category: top.c.id, label: top.c.label, confidence: Math.round(confidence * 100) / 100, runnerUp: second && second.score > 0 ? second.c.id : null,
    evidence: [...top.words.slice(0, 6).map((w) => `"${w}"`), ...(top.depHit ? ['its dependencies'] : [])],
  };
}

export const categoryOf = (id: CategoryId): Category => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES.at(-1)!;
