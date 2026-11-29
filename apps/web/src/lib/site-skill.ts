/** The website's own skill: every part of the page can be reached by voice or typing. Client-safe. */
import { validateSkill, type Skill } from '@entoli/sdk/skill';

export const SECTIONS = [
  { value: 'how', label: 'How it works', aliases: ['how it works', 'the steps', 'how does it work'] },
  { value: 'modes', label: 'Text and voice', aliases: ['text mode', 'voice mode', 'modes'] },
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
    { topic: 'text mode and voice mode', can: true, answer: 'In text mode people type what they want into your app\'s bar. In voice mode they say it, and Entoli can answer out loud. Both reach the same features, with the same safety.', phrases: ['difference between text and voice', 'text mode', 'voice mode'] },
    { topic: 'layer 1 and layer 2', can: true, answer: 'Layer 1: the menus answer, matched on the device, with no AI and no running cost. Layer 2: Entoli\'s AI understands whole sentences and answers questions about your app, then acts through your menus.', phrases: ['layers', 'which layer'] },
    { topic: 'price', can: true, answer: 'Three ways: Layer 1, Layer 2 with the integration done for you, and Teams, where we do it all. Each month brings tokens, and unused tokens stay yours. The prices are in the Pricing section.', phrases: ['how much', 'price', 'cost'] },
    { topic: 'the name entoli', can: true, answer: 'Entoli comes from the Greek ἐντολή, a command. The chevron is the command line; the bars are a voice.', phrases: ['what does entoli mean', 'the name', 'why entoli'] },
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
