/** The website's own skill: every part of the page can be reached by voice or typing. Client-safe. */
import { validateSkill, type Skill } from '@entoli/sdk/skill';

export const SECTIONS = [
  { value: 'how', label: 'How it works', aliases: ['how it works', 'the steps', 'how does it work'] },
  { value: 'modes', label: 'Base and Max', aliases: ['base', 'max', 'base and max', 'voice', 'text mode', 'voice mode', 'modes'] },
  { value: 'layers', label: 'Layers', aliases: ['layers', 'layer one', 'layer two', 'depth'] },
  { value: 'studio', label: 'Studio', aliases: ['the studio', 'studio', 'interview'] },
  { value: 'safe', label: 'Safety', aliases: ['safety', 'safe', 'is it safe', 'undo', 'integration', 'integrate', 'ship', 'github'] },
  { value: 'pricing', label: 'Pricing', aliases: ['pricing', 'price', 'cost', 'tokens', 'plans'] },
];

export const SITE_SKILL: Skill = {
  entoli: '0.1', app: { name: 'Entoli' }, layer: 'L1', mode: 'voice',
  map: [{ id: 'home', kind: 'screen', title: 'Entoli', path: '/' }],
  knowledge: [
    { topic: 'what is entoli', can: true, answer: 'Entoli makes your app work by voice: it reads your code, asks you about your app, builds voice menus in your style and ships them to your repository for you to approve.', phrases: ['what is this', 'what does entoli do', 'what is entoli'] },
    { topic: 'base and max', can: true, answer: 'Base: people speak (or type) and Entoli does it, showing what it did. Max: the same, and Entoli speaks back. Layers 2 and 3 always have a voice; Layer 1 can also be typing only.', phrases: ['base and max', 'what is max', 'what is base', 'text mode', 'voice mode', 'does it talk back'] },
    { topic: 'the three layers', can: true, answer: 'Layer 1, Menus: Entoli runs some of your features, like a calendar or a menu, on the device. Layer 2, Deep: the AI is woven into your app; without it people can use only part of the app. Layer 3, Full control: the AI runs the whole app and people just speak. You choose per app, all in the same plan.', phrases: ['what are the layers', 'layer 1', 'layer 2', 'layer 3', 'the layers', 'how deep'] },
    { topic: 'price', can: true, answer: 'One subscription: Layer 1, 2 or 3, your choice for each app, with tokens every month that stay yours. Or Teams, where we do it all for you. The price is in the Pricing section.', phrases: ['how much', 'price', 'cost'] },
    { topic: 'the name entoli', can: true, answer: 'Entoli comes from the Greek ἐντολή, a command. The chevron is the command line; the bars are a voice.', phrases: ['what does entoli mean', 'the name', 'why entoli'] },
    { topic: 'approvals and briefs', can: true, answer: 'Yes, on Layer 3. A feature can need someone\'s yes: a child asks, the request waits, and a parent says yes or no on their own phone or in the dashboard. And the AI can start the conversation with a daily brief, like "three chores are overdue, shall I move them?", which still waits for a yes.', phrases: ['parent approval', 'ask a parent', 'needs approval', 'daily brief', 'can it remind'] },
    { topic: 'mobile apps', can: false, answer: 'Not yet. Entoli works in web apps; native iOS and Android apps are not supported yet.', phrases: ['ios app', 'android app', 'react native', 'native app'] },
  ],
  acts: [
    { name: 'site.tour', title: 'Show me around', phrases: ['show me around', 'give me a tour', 'walk me through', 'tour'], radius: 'self', undo: true, slots: {} },
    { name: 'site.tourNext', title: 'Next', phrases: ['next', 'continue', 'go on'], radius: 'self', undo: true, slots: {} },
    { name: 'site.tourStop', title: 'Stop the tour', phrases: ['stop the tour', 'end the tour', 'stop'], radius: 'self', undo: true, slots: {} },
    { name: 'site.go', title: 'Go to a section', phrases: ['go to', 'show me', 'take me to', 'scroll to'], radius: 'self', undo: true,
      slots: { section: { type: 'choice', required: true, label: 'Section', options: SECTIONS } } },
    { name: 'site.start', title: 'Get started', phrases: ['get started', 'sign in', 'log in', 'start', 'open the dashboard', 'sign up'], radius: 'self', undo: true, slots: {} },
    { name: 'site.about', title: 'About Entoli', phrases: ['about', 'about entoli', 'the brand', 'the name'], radius: 'self', undo: true, slots: {} },
    { name: 'site.top', title: 'Back to the top', phrases: ['back to the top', 'top of the page', 'scroll up'], radius: 'self', undo: true, slots: {} },
  ],
};

const v = validateSkill(SITE_SKILL);
if (!v.ok) throw new Error(`site skill invalid: ${v.errors.join('; ')}`);
