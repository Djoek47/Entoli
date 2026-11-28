import { describe, expect, it } from 'vitest';
import { pickVoice } from '../src/speech-voice.js';

const synth = (voices: { name: string; lang: string; localService?: boolean }[]) => ({ getVoices: () => voices });

describe('pickVoice', () => {
  it('speaks English on a French computer, preferring a natural voice', () => {
    const v = pickVoice(synth([
      { name: 'Microsoft Hortense - French (France)', lang: 'fr-FR', localService: true },
      { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true },
      { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false },
    ]));
    expect(v?.name).toMatch(/Aria Online \(Natural\)/);
  });
  it('falls back to any English voice, then to none (the browser default) when there is no English at all', () => {
    expect(pickVoice(synth([{ name: 'Daniel', lang: 'en-GB' }, { name: 'Thomas', lang: 'fr-FR' }]))?.name).toBe('Daniel');
    expect(pickVoice(synth([{ name: 'Thomas', lang: 'fr-FR' }]))).toBeNull();
    expect(pickVoice(undefined)).toBeNull();
  });
});
