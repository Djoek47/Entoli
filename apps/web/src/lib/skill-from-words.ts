/**
 * A first skill from the owner's own words, without a model.
 *
 * "Customers book an appointment, pick a time slot, reschedule or cancel" →
 * appointment.book, slot.pick, appointment.reschedule, appointment.cancel.
 *
 * Deliberately careful: anything that pays, sends, orders or deletes cannot be
 * undone and asks first (radius "external" for what leaves the app). The
 * interview, the Map tab or a model refine it later; they may only make it
 * stricter.
 */
import { validateSkill, type Skill, type SkillAct } from '@entoli/sdk/skill';

const VERBS = [
  'add', 'book', 'browse', 'buy', 'cancel', 'change', 'chat', 'check', 'checkout', 'choose', 'clear', 'comment', 'complete', 'create', 'delete',
  'edit', 'export', 'filter', 'find', 'follow', 'invite', 'join', 'like', 'list', 'log', 'make', 'mark', 'message', 'move', 'mute', 'open', 'order',
  'pause', 'pay', 'pick', 'plan', 'play', 'post', 'rate', 'read', 'record', 'remove', 'rename', 'reply', 'reschedule', 'reserve', 'restart', 'resume',
  'save', 'schedule', 'search', 'see', 'select', 'send', 'set', 'share', 'show', 'skip', 'sort', 'start', 'stop', 'submit', 'switch', 'track',
  'transfer', 'update', 'upload', 'view', 'block', 'write', 'review', 'return', 'refund', 'compare', 'subscribe', 'archive', 'assign', 'approve',
];
/** Leaves the app (money, other people, the outside world): never silent, never "self". */
const EXTERNAL = new Set(['buy', 'checkout', 'order', 'pay', 'send', 'transfer', 'invite', 'message', 'post', 'share', 'submit', 'subscribe', 'refund', 'book', 'reserve', 'comment', 'reply']);
/** Gone for good, or someone else is affected. */
const NO_UNDO = new Set(['delete', 'remove', 'cancel', 'clear', 'refund', 'transfer', 'pay', 'buy', 'checkout', 'order', 'send', 'submit']);
/** Only looks: nothing changes. */
const LOOK = new Set(['browse', 'find', 'search', 'see', 'show', 'view', 'list', 'filter', 'sort', 'open', 'check', 'track', 'compare', 'read']);
const STOP = new Set(['a', 'an', 'the', 'my', 'your', 'their', 'his', 'her', 'its', 'our', 'some', 'any', 'all', 'new', 'one', 'it', 'them', 'up']);
const PREP = new Set(['with', 'by', 'for', 'on', 'at', 'in', 'to', 'from', 'of', 'into', 'about', 'without', 'within', 'via', 'per', 'between', 'and', 'or', 'then', 'that', 'which', 'who', 'when']);
const MODAL = new Set(['can', 'could', 'will', 'should', 'may', 'must', 'also', 'quickly', 'easily', 'then', 'just', 'to']);

const verbOf = (w: string): string | null => {
  const x = w.toLowerCase();
  for (const v of [x, x.replace(/es$/, ''), x.replace(/s$/, '')]) if (VERBS.includes(v)) return v;
  return x === 'sees' ? 'see' : null;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'app';
const singular = (w: string) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);

type Found = { verb: string; object: string; prep: string; text: string };

const SUBJECTS = new Set(['i', 'you', 'we', 'they', 'he', 'she', 'people', 'customers', 'players', 'users', 'guests', 'members', 'students', 'buyers', 'sellers', 'visitors', 'admins', 'staff', 'owners', 'clients', 'patients', 'teams', 'everyone', 'anyone']);

/** Verb phrases in the description, with the thing each acts on. */
export function featuresIn(description: string): Found[] {
  const out: Found[] = [];
  for (const sentence of description.split(/[.;:!?\n]+/)) {
    const mine: Found[] = [];
    for (const clause of sentence.split(/,|\band\b|\bor\b|\bthen\b/i)) {
      const words = clause.trim().split(/\s+/).filter(Boolean);
      const i = words.findIndex((w, k) => {
        const v = verbOf(w);
        if (!v) return false;
        if (k === 0) return true;
        const prev = words[k - 1]!.toLowerCase();
        return MODAL.has(prev) || SUBJECTS.has(prev) || (k <= 3 && (w.toLowerCase() !== v || (/s$/.test(prev) && !STOP.has(prev))));
      });
      if (i < 0) continue;
      const verb = verbOf(words[i]!)!;
      const rest = words.slice(i + 1).map((w) => w.toLowerCase().replace(/[^a-z0-9'-]/g, '')).filter(Boolean);
      const obj: string[] = [];
      let prep = '';
      let j = 0;
      while (j < rest.length && STOP.has(rest[j]!)) j++;
      if (j < rest.length && PREP.has(rest[j]!) && !['and', 'or', 'then', 'that', 'which', 'who', 'when'].includes(rest[j]!)) { prep = rest[j]!; j++; while (j < rest.length && STOP.has(rest[j]!)) j++; }
      for (; j < rest.length && obj.length < 2; j++) {
        const w = rest[j]!;
        if (PREP.has(w) || (verbOf(w) && !obj.length && j > 0 && !STOP.has(rest[j - 1]!))) break;
        if (!STOP.has(w)) obj.push(w);
      }
      const text = [verb, ...words.slice(i + 1)].join(' ').replace(/[^A-Za-z0-9 '-]/g, '').trim();
      mine.push({ verb, object: obj.join(' '), prep: obj.length ? prep : '', text });
    }
    // "reschedule or cancel" acts on what the sentence is about: its first object.
    const main = mine.find((f) => f.object)?.object ?? '';
    for (const f of mine) out.push(f.object ? f : { ...f, object: main });
  }
  return out;
}

/** A valid first skill from a description, or null when nothing in it reads as a feature. */
export function skillFromWords(name: string, description: string): Skill | null {
  const seen = new Set<string>();
  const phrases = new Set<string>();
  const acts: SkillAct[] = [];
  for (const f of featuresIn(description)) {
    const noun = singular((f.object.split(' ').pop() ?? '') || 'item');
    const actName = `${slug(noun)}.${f.verb}`;
    if (seen.has(actName) || acts.length >= 12) continue;
    seen.add(actName);
    const short = [f.verb, f.prep, f.object].filter(Boolean).join(' ');
    const mine = [short, f.text.split(' ').slice(0, 7).join(' '), f.object && !f.prep ? `${f.verb} the ${f.object}` : ''].map((p) => p.toLowerCase().trim()).filter((p, k, all) => p && all.indexOf(p) === k && !phrases.has(p));
    if (!mine.length) continue;
    mine.forEach((p) => phrases.add(p));
    const external = EXTERNAL.has(f.verb);
    const look = LOOK.has(f.verb);
    acts.push({
      name: actName,
      title: short.charAt(0).toUpperCase() + short.slice(1),
      screen: 'home',
      phrases: mine,
      radius: external ? 'external' : 'self',
      undo: look ? true : !(NO_UNDO.has(f.verb) || external),
      slots: {},
    } as SkillAct);
  }
  if (!acts.length) return null;
  const skill = { entoli: '0.1', app: { name, description }, layer: 'L1', mode: 'text', map: [{ id: 'home', kind: 'screen', title: 'Home', path: '/', selector: '[data-screen=home]' }], knowledge: [], acts } as Skill;
  return validateSkill(skill).ok ? skill : null;
}
