// Compares src/backend/world-info.ts with Lumiverse's own scan on made-up lorebooks and chats: what the host wakes
// once the named entries are left out has to be what it wakes when the hidden blocks were never there.
//   bun lab/lore-fuzz.ts [rounds] [seed]
import { join } from 'node:path';
import { LUMIVERSE_SOURCE } from './config';
import { hiddenWakes } from '../src/backend/world-info';
import { strip } from '../src/backend/prompt';

const { activateWorldInfo } = await import(join(LUMIVERSE_SOURCE, 'src/services/world-info-activation.service.ts'));
const rounds = Number(process.argv[2] ?? 20_000);
let seed = Number(process.argv[3] ?? 1);
const chance = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = <T>(list: readonly T[]) => list[Math.floor(chance() * list.length)]!;
const some = <T>(list: readonly T[], most: number) => Array.from({ length: Math.floor(chance() * (most + 1)) }, () => pick(list));
const WORDS = ['Tomas', 'tomas', 'TOMAS', 'Tom', 'gate', 'Gate', 'İpek', 'ipek', 'Σίγμα', 'x', 'old gate', '夜', '(ferry)', 'Mira', 'tomasina', '_gate'];
const text = (most: number) => some(WORDS, most).join(pick([' ', ', ', '', '. ']));

let voted = 0, asleep = 0, doubt = 0, bad = 0;
for (let round = 0; round < rounds && bad < 5; round++) {
  const exact = chance() < 0.8; // else with settings no extension is told about
  const entries = Array.from({ length: 1 + Math.floor(chance() * 7) }, (_, id) => ({
    id: `e${id}`, uid: `u${id}`, world_book_id: 'b', comment: '', key: some(WORDS, 2), keysecondary: some(WORDS, 2), content: text(3), position: 0, depth: 4, role: null, order_value: id, priority: 10,
    disabled: chance() < 0.05, constant: chance() < 0.1, selective: chance() < 0.4, selective_logic: Math.floor(chance() * 4), group_name: '', group_override: false, group_weight: 100, probability: 100, use_probability: true,
    scan_depth: chance() < 0.3 ? Math.floor(chance() * 4) : null, case_sensitive: chance() < 0.3, match_whole_words: chance() < 0.4, use_regex: chance() < 0.15, prevent_recursion: chance() < 0.2, exclude_recursion: chance() < 0.2,
    delay_until_recursion: chance() < 0.15, exclude_greeting: false, sticky: 0, cooldown: chance() < 0.1 ? 2 : 0, delay: chance() < 0.15 ? 1 + Math.floor(chance() * 3) : 0, vectorized: false, automation_id: null, extensions: {}, outlet_name: null,
  }));
  const wiState: any = {};
  for (const { uid } of entries) if (chance() < 0.2) wiState[uid] = { stickyLeft: 0, cooldownLeft: chance() < 0.5 ? 1 : 0, delayCount: Math.floor(chance() * 3), active: false };
  const messages = Array.from({ length: 1 + Math.floor(chance() * 5) }, (_, index) => {
    const block = chance() < 0.6 ? `\n\n<!--\n<World_Update>\nOffscreen: ${text(3)}\n</World_Update>\n-->` : '';
    return { id: `m${index}`, index_in_chat: index, is_user: false, content: `${text(3)}${block}` };
  });
  const settings = { globalScanDepth: chance() < 0.3 ? 1 + Math.floor(chance() * 3) : null, maxRecursionPasses: Math.floor(chance() * 4), ...(exact ? {} : { forceCaseSensitive: chance() < 0.5, forceMatchWholeWords: chance() < 0.5 }) };
  const run = (list: any[], chat: any[]): string[] => activateWorldInfo({ entries: list, messages: chat, chatTurn: chat.length, wiState: structuredClone(wiState), settings, random: () => 0 }).activatedEntries.map((entry: any) => entry.id).sort();
  const shown = messages.map(message => ({ ...message, content: strip(message.content, []) }));
  const wanted = run(entries, shown), before = run(entries, messages);
  const out = await hiddenWakes({
    entries: entries as any, scanDepth: settings.globalScanDepth, passes: settings.maxRecursionPasses, cooling: Object.values(wiState).some((state: any) => state.cooldownLeft > 0), messages: messages.map(({ content }, index) => ({ text: content, shown: shown[index]!.content })),
    look: async entry => { const state = wiState[entry.id.replace('e', 'u')]; return { vectorized: false, stickyLeft: 0, cooldownLeft: state?.cooldownLeft ?? 0, delayCount: state?.delayCount ?? 0 }; },
  });
  const after = run(entries.map(entry => out.includes(entry.id) ? { ...entry, disabled: true } : entry), messages);
  voted += out.length;
  const tooMany = after.filter(id => !wanted.includes(id)), missing = wanted.filter(id => !after.includes(id)), wrong = out.filter(id => wanted.includes(id));
  // A "not" key in a hidden block keeps an entry asleep, and an extension can only leave out, not wake.
  const nots = entries.some(entry => entry.selective && [1, 3].includes(entry.selective_logic) && entry.keysecondary.length);
  if (missing.length) asleep++;
  // Nor does it learn whether case and whole words are forced, so a "not" key seen only in another form decides nothing.
  if (tooMany.length && nots) doubt++;
  if (wrong.length || (!nots && (missing.length || (exact && tooMany.length)))) {
    bad++;
    if (process.argv[4] === 'short') { const odd = entries.find(entry => entry.id === (wrong[0] ?? missing[0] ?? tooMany[0]))!; console.log(JSON.stringify({ kind: wrong.length ? 'wrong' : missing.length ? 'missing' : 'tooMany', passes: settings.maxRecursionPasses, wanted, before, out, after, odd: { id: odd.id, key: odd.key, second: odd.keysecondary, selective: odd.selective, logic: odd.selective_logic, regex: odd.use_regex, whole: odd.match_whole_words, cased: odd.case_sensitive, depth: odd.scan_depth, delay: odd.delay, late: odd.delay_until_recursion, never: odd.exclude_recursion }, state: wiState[odd.uid], texts: messages.map(message => message.content) })); continue; }
    console.log(JSON.stringify({ round, settings, exact, wanted, before, out, after, wrong, missing, tooMany, wiState, messages: messages.map(message => message.content), entries: entries.map(({ id, key, keysecondary, content, ...rest }) => ({ id, key, keysecondary, content, ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value && value !== 100 && value !== 10)) })) }, null, 1));
  }
}
console.log(`${rounds} rounds, ${voted} entries left out, ${asleep} rounds with an entry a "not" key kept asleep, ${doubt} with one left alone in doubt over a "not" key, ${bad} wrong`);
process.exit(bad ? 1 : 0);
