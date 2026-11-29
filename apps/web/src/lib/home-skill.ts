/** The dashboard home's own skill: everything on it can be done by voice. Client-safe. */
import { validateSkill, type Skill } from '@entoli/sdk/skill';

const LEVEL = { type: 'choice' as const, label: 'Level', options: [
  { value: 'L1', label: 'Layer 1', aliases: ['layer one', 'layer 1', 'menus', 'the menus', 'device', 'no ai'] },
  { value: 'L2', label: 'Layer 2', aliases: ['layer two', 'layer 2', 'ai', 'with ai', 'the ai'] },
] };

export const HOME_SKILL: Skill = {
  entoli: '0.1', app: { name: 'Entoli' }, layer: 'L1', mode: 'voice',
  map: [{ id: 'apps', kind: 'screen', title: 'Your apps', path: '/dashboard' }, { id: 'billing', kind: 'screen', title: 'Billing', path: '/dashboard/billing' }],
  knowledge: [
    { topic: 'text mode and voice mode', can: true, answer: 'In text mode people type to your app\'s bar; in voice mode they speak to it, and Entoli can answer out loud. Both reach the same features with the same safety: anything that changes something shows a card and, when needed, asks for a yes.', phrases: ['text mode', 'voice mode', 'difference between text and voice'] },
    { topic: 'layer 1 and layer 2', can: true, answer: 'Layer 1: the menus answer. The device matches what people say to one of your features, with no AI and no running cost. Layer 2: Entoli\'s AI understands whole sentences, answers questions about your app and fills in details, then makes the change through your menus. Layer 2 goes deeper and uses more tokens.', phrases: ['layers', 'layer one', 'layer two', 'which layer'] },
    { topic: 'tokens', can: true, answer: 'Tokens pay for what costs money to run: reading your code, interview turns, live voice minutes, sandboxes. Your subscription adds them every month and unused tokens stay. Say "billing" to see yours.', phrases: ['how do tokens work', 'what are tokens'] },
  ],
  acts: [
    { name: 'home.tour', title: 'Show me around', phrases: ['show me around', 'give me a tour', 'walk me through', 'tour'], radius: 'self', undo: true, slots: {} },
    { name: 'home.tourNext', title: 'Next', phrases: ['next', 'continue', 'go on'], radius: 'self', undo: true, slots: {} },
    { name: 'home.tourStop', title: 'Stop the tour', phrases: ['stop the tour', 'end the tour', 'stop'], radius: 'self', undo: true, slots: {} },
    { name: 'home.open', title: 'Open an app', phrases: ['open', 'go to', 'show me', 'take me to'], radius: 'self', undo: true,
      slots: { app: { type: 'choice', required: true, label: 'App', prompt: 'Which app?' } } },
    { name: 'home.connect', title: 'Connect a repository', phrases: ['connect', 'connect my repo', 'connect a repository', 'add my app', 'add an app'], radius: 'self',
      slots: { repo: { type: 'freeText', required: true, label: 'Repository', prompt: 'Which repository? Say it like owner slash name.' }, level: LEVEL } },
    { name: 'home.start', title: 'Start an app from an idea', phrases: ['start a new project', 'build a new app', 'start from an idea', 'make an app'], radius: 'self',
      slots: { description: { type: 'freeText', required: true, label: 'The app', prompt: 'Describe the app in a sentence or two.' }, level: LEVEL } },
    { name: 'home.billing', title: 'Billing and tokens', phrases: ['billing', 'my tokens', 'show my tokens', 'my subscription'], radius: 'self', undo: true, slots: {} },
    { name: 'home.buy', title: 'Buy more tokens', phrases: ['buy tokens', 'top up', 'add tokens', 'more tokens'], radius: 'external', slots: {} },
    { name: 'home.subscribe', title: 'Subscription', phrases: ['subscribe', 'manage my subscription', 'cancel my subscription', 'invoices', 'change my card'], radius: 'external', slots: {} },
    { name: 'home.apps', title: 'Your apps', phrases: ['my apps', 'all apps', 'back to my apps', 'home'], radius: 'self', undo: true, slots: {} },
    { name: 'home.setup', title: 'Setup checklist (admins)', phrases: ['setup checklist', 'what is missing', 'go live', 'the setup'], radius: 'self', undo: true, slots: {} },
    { name: 'home.newApp', title: 'New app', phrases: ['new app', 'add a new app', 'create an app'], radius: 'self', undo: true, slots: {} },
  ],
};

const v = validateSkill(HOME_SKILL);
if (!v.ok) throw new Error(`home skill invalid: ${v.errors.join('; ')}`);

/** "acme slash shop", "github.com/acme/shop", "acme/shop" → "acme/shop". */
export function spokenRepo(s: string): string {
  return s.trim().replace(/\s+slash\s+/gi, '/').replace(/\s+dash\s+/gi, '-').replace(/\s+dot\s+/gi, '.').replace(/\s*\/\s*/g, '/').replace(/^(the\s+)?(repo(sitory)?\s+)?/i, '').replace(/[.,!?]+$/, '').replace(/\s+/g, '-');
}
