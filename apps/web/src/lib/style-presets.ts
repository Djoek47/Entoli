/** Ready-made looks for the Entoli bar and cards, for apps that want one instead of their own. Client-safe. */
import type { PartialTokens } from '@entoli/design';

export type Preset = { id: string; name: string; hint: string; tokens: PartialTokens };

const sans = "'Hanken Grotesk', system-ui, sans-serif";
export const PRESETS: Preset[] = [
  { id: 'entoli', name: 'Entoli', hint: 'Ink, paper, lime', tokens: { colors: { background: '#fafaf7', foreground: '#0e0f0c', accent: '#a6e01c', surface: '#ffffff', border: '#dedfdb', muted: '#6b6c68' }, radius: 14, shadow: 'hard' } },
  { id: 'midnight', name: 'Midnight', hint: 'Dark and calm', tokens: { colors: { background: '#0f1115', foreground: '#e8eaf0', accent: '#7c9cff', surface: '#171a21', border: '#2a2f3a', muted: '#9aa3b2' }, radius: 12, shadow: 'soft' } },
  { id: 'soft', name: 'Soft', hint: 'Round and gentle', tokens: { colors: { background: '#fbf8f4', foreground: '#2b2622', accent: '#e08a6b', surface: '#ffffff', border: '#ece4dc', muted: '#8b8078' }, radius: 22, shadow: 'soft' } },
  { id: 'bold', name: 'Bold', hint: 'High contrast', tokens: { colors: { background: '#ffffff', foreground: '#000000', accent: '#ff3d00', surface: '#ffffff', border: '#000000', muted: '#555555' }, radius: 4, shadow: 'hard' } },
  { id: 'ocean', name: 'Ocean', hint: 'Fresh blues', tokens: { colors: { background: '#f4f9fb', foreground: '#0b2a3a', accent: '#0ea5b7', surface: '#ffffff', border: '#d5e6ec', muted: '#5b7684' }, radius: 16, shadow: 'soft' } },
  { id: 'mono', name: 'Mono', hint: 'Plain and quiet', tokens: { colors: { background: '#f6f6f6', foreground: '#111111', accent: '#111111', surface: '#ffffff', border: '#e2e2e2', muted: '#777777' }, radius: 8, shadow: 'none', fonts: { body: sans, display: sans } } },
];
export const presetOf = (id: string) => PRESETS.find((p) => p.id === id) ?? null;
