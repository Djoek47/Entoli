/**
 * Choose the voice the browser speaks with: one for the requested language (English by default, whatever the
 * computer's own language is), preferring the natural-sounding ones ("Natural", "Neural", "Online", Google's,
 * Apple's premium voices) over the robotic defaults.
 */
type VoiceLike = { name: string; lang: string; localService?: boolean; default?: boolean };
type SynthLike = { getVoices?(): VoiceLike[] };

const NATURAL = /natural|neural|online|premium|enhanced|google (us|uk) english|samantha|ava|allison|aria|jenny|guy|libby|sonia|serena|daniel/i;

export function pickVoice<V extends VoiceLike>(synth: SynthLike | undefined, lang = 'en-US'): V | null {
  const voices = (synth?.getVoices?.() ?? []) as V[];
  if (!voices.length) return null;
  const base = lang.slice(0, 2).toLowerCase();
  const exact = voices.filter((v) => v.lang?.toLowerCase() === lang.toLowerCase());
  const same = voices.filter((v) => v.lang?.toLowerCase().startsWith(base));
  const pool = exact.length ? exact : same;
  if (!pool.length) return null;
  return pool.find((v) => NATURAL.test(v.name)) ?? pool.find((v) => !v.localService) ?? pool[0]!;
}
