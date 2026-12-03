/**
 * The three layers and the two voices, in one place: every screen, the website, the docs and the voice answers
 * read them from here. Client-safe.
 *
 *   Layer 1 · Menus          Entoli runs some features (a calendar, a menu). Text, Base or Max.
 *   Layer 2 · Deep           The AI is woven into the app: without it the app works, but only partly. Base or Max.
 *   Layer 3 · Full control   The AI runs the app: navigation, access, everything. People just speak. Base or Max.
 *
 *   Base: people speak (or type), it acts and shows what it did.    Max: the same, and it speaks back.
 */
export type Level = 'L1' | 'L2' | 'L3';
export type Voice = 'text' | 'voice' | 'max';

export type LevelInfo = { id: Level; name: string; short: string; detail: string; voices: Voice[]; interviewWeight: number };

export const LEVELS: LevelInfo[] = [
  {
    id: 'L1', name: 'Layer 1 · Menus', short: 'Entoli runs some of your features: a calendar, a menu, a form.',
    detail: 'A light integration. People speak or type to the features you pick; their own device understands them, with no AI cost at runtime. The rest of your app stays exactly as it is.',
    voices: ['text', 'voice', 'max'], interviewWeight: 1,
  },
  {
    id: 'L2', name: 'Layer 2 · Deep', short: 'The AI is woven into your app.',
    detail: 'People can still use your app without the AI, but only part of it: the AI unlocks the rest. It understands whole sentences, answers questions about your app and fills in the details, then acts through your features. Needs a voice (Base or Max), and uses more tokens.',
    voices: ['voice', 'max'], interviewWeight: 2,
  },
  {
    id: 'L3', name: 'Layer 3 · Full control', short: 'The AI runs your app. People just speak.',
    detail: 'People log in and talk. The AI does the rest: it moves through your screens, opens what they need and does it for them, inside the rules you set. Needs a voice (Base or Max), and takes the most tokens to set up.',
    voices: ['voice', 'max'], interviewWeight: 3,
  },
];

export const VOICES: { id: Voice; name: string; short: string }[] = [
  { id: 'text', name: 'Text', short: 'People type. Layer 1 only.' },
  { id: 'voice', name: 'Base', short: 'People speak (or type); it acts and shows what it did.' },
  { id: 'max', name: 'Max', short: 'Like Base, and it speaks back.' },
];

export const levelOf = (l: string | null | undefined): LevelInfo => LEVELS.find((x) => x.id === l) ?? LEVELS[0]!;
export const parseLevel = (v: unknown): Level => (v === 'L3' ? 'L3' : v === 'L2' ? 'L2' : 'L1');
/** A voice that fits the layer: Layers 2 and 3 always have a voice (text becomes Base). */
export const fitVoice = (level: Level, v: unknown): Voice => {
  const want: Voice = v === 'max' ? 'max' : v === 'text' ? 'text' : 'voice';
  return level !== 'L1' && want === 'text' ? 'voice' : want;
};
export const voiceName = (v: string | null | undefined) => VOICES.find((x) => x.id === v)?.name ?? 'Base';
/** "Layer 2 · Max": the short label for an app. */
export const shortLabel = (level: string | null | undefined, voice?: string | null) => `${levelOf(level).name.split(' · ')[0]}${voice ? ` · ${voiceName(voice)}` : ''}`;
