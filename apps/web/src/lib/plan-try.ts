/** Layer 3: the sentence to try in the phone preview, two features at once (the same one the sandbox checks). */
import type { Skill } from '@entoli/sdk/skill';

export const PLAN = 'plan';

export function planToTry(skill: Pick<Skill, 'layer' | 'acts'> | null): string | null {
  if (!skill || skill.layer !== 'L3') return null;
  const two = skill.acts.filter((a) => a.layer !== 'off' && a.kind !== 'setting' && a.phrases[0]).slice(0, 2);
  return two.length === 2 ? two.map((a) => a.phrases[0]).join(' and ') : null;
}
