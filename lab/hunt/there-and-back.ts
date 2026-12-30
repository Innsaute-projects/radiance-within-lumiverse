// What a story says must not depend on the way it got there. Random stories (twin.ts), and then one step away and back again:
// the next reply has to be told the same as before. twin.ts shows that the port does what the original does; this looks for
// what both do wrong, so what it finds is most likely the original's own.
//   scripts/bun.sh lab/hunt/there-and-back.ts [--rounds 100] [--seed 1] [--steps 8] [--only way]
import { Twin, difference, story, type Act } from './twin';
import { EDITS, page } from './edits';

const flag = (name: string) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? undefined : process.argv[at + 1]; };
const act = (what: string, more: Partial<Act> = {}): Act => ({ do: what, n: 0, text: '', says: '', key: '', look: false, ...more });
const X = 'He leaves.\n\n<!--\n<World_Update>\nLoc: Far tower, Kesh\nTomas.Mood: Furious\nThread+: Find the lost key\n</World_Update>\n<Inventory_Update>\nItem+: silver spoon x3\nWealth: 999 silver\n</Inventory_Update>\n<Body_Update>\nHead: severe | bleeding | a blow\nBlood: 3000/5000 | the wound\n</Body_Update>\n<Bonds_Update>\nTomas.Trust: -5 (the shove)\nTomas.Start: Affection 1, Trust 2, Standing 3 (first sight)\n</Bonds_Update>\n<Quests_Update>\nOffered: The lost key | Type: Task | From: Tomas | Goal: find the key 0/1 | Reward: none\n</Quests_Update>\n<Abilities_Update>\nLearned: Stone Skin | Type: Spell | Level: Novice | Does: hard skin\n</Abilities_Update>\n<Notebook_Update>\nTruth+: T9 The key was never lost.\nHidden from: Ari\nComes out when: asked\n</Notebook_Update>\n<Seeds_Update>\nPlanted: S9 | threat | the tower falls | When: within 2 days | Changes it: a warning | Known: no\n</Seeds_Update>\n<Fame_Update>\nDeed: Stole the key | Among: Kesh | Seen as: condemned | Weight: major | Source: Tomas | About: at the tower\n</Fame_Update>\n<Rivals_Update>\nTomas.New: hostile | Cause: declared | Tie: stranger | Said: I will find you | Wants: the key\n</Rivals_Update>\n<Family_Update>\nFamily: Otto | Uncle of Tomas | Kind: story | Age: 60\n</Family_Update>\n<Relations_Update>\nNew: Tomas (smith) & Otto (guard) | Friends, warm | They met at the tower | Ari knows: yes\n</Relations_Update>\n-->';
/** Without those that count what was ever written: the first filling, asked for once, and the numbers of truths and seeds. A page's save makes them stay (the original's own). */
const LESS = X.replace(/<(Abilities|Notebook|Fame|Seeds)_Update>[^]*?<\/\1_Update>\n/g, '');
/** Each way there and back. False when it does not fit the chat. */
const WAYS: Record<string, (twin: any, n: number) => Promise<boolean>> = {
  'another version, and back': async twin => { const last = twin.st.chat.at(-1), at = last.swipe_id; if (last.is_user || last.is_system || twin.st.chat.length < 2) return false; await twin.act(act('swipe', { text: X })); return await twin.act(act('swipeTo', { n: at })) !== 'skip'; },
  'another version, deleted': async twin => { const last = twin.st.chat.at(-1), { swipe_id: at, swipes } = last; if (last.is_user || last.is_system || twin.st.chat.length < 2 || at !== swipes.length - 1) return false; await twin.act(act('swipe', { text: X })); return await twin.act(act('dropSwipe')) !== 'skip'; },
  'one more turn, deleted': async twin => { await twin.act(act('say', { says: 'I go.', text: X })); await twin.act(act('delete')); await twin.act(act('delete')); return true; },
  'one more turn, taken in by a page, deleted': async twin => { await twin.act(act('say', { says: 'I go.', text: LESS })); await twin.workspace(1, (bridge: any) => { const open = page(bridge); for (const id of ['world', 'bonds', 'abilities', 'quests', 'body', 'family', 'reputation', 'rivals', 'relationships', 'notebook', 'seeds']) { const on = open.state.values; const before = { ...on }; EDITS[`system ${id}`]!(open, 0); EDITS[`system ${id}`]!(open, 0); for (const key of Object.keys(on)) if (/\.(?:tracking|enabled)$|blockStack\.order|systems\.left/.test(key)) on[key] = before[key]; } open.save(); }); await twin.act(act('delete')); await twin.act(act('delete')); return true; },
  'rewritten, and back': async twin => { const at = twin.st.chat.findLastIndex((message: any) => !message.is_user && !message.is_system); if (at < 1) return false; const { chat } = twin.st, all = chat.flatMap((message: any, index: number) => !message.is_user && !message.is_system ? [index] : []), n = all.indexOf(at), text = chat[at].mes; await twin.act(act('edit', { n, text: X })); await twin.act(act('edit', { n, text })); return true; },
  'the pages opened and saved': async twin => { await twin.workspace(1, (bridge: any) => { page(bridge).save(); }); return true; },
  'loaded anew': async twin => { await twin.act(act('restart')); return true; },
  'a branch at the end': async twin => { await twin.act(act('branch', { n: twin.st.chat.length - 1 })); return true; },
  'another chat, and back': async twin => { const { chat, chats } = twin; await twin.act(act('newChat')); await twin.act(act('open', { n: chats.indexOf(chat) })); return true; },
  'another persona, and back': async twin => { await twin.act(act('persona')); await twin.act(act('persona')); return true; },
  'hidden, and shown again': async (twin, n) => { await twin.act(act('hide', { n })); await twin.act(act('hide', { n })); return true; },
  'one set of settings, and not': async twin => { await twin.act(act('sharing')); await twin.act(act('sharing')); return true; },
  'every system off, and on': async twin => { await twin.workspace(1, (bridge: any) => { const open = page(bridge); for (const id of ['world', 'inventory', 'bonds', 'abilities', 'quests', 'body', 'family', 'reputation', 'rivals', 'relationships', 'notebook', 'seeds']) { const key = `system ${id}`, before = JSON.stringify(open.state.values['blockStack.order']); EDITS[key]!(open, 0); EDITS[key]!(open, 0); open.state.values['blockStack.order'] = JSON.parse(before); } open.save(); }); return true; },
};
const ask = async (twin: any): Promise<string> => { const { prompt, breakdown } = await twin.host.generate(twin.chat, 'normal', { dry: true }); await twin.host.settle(); return breakdown.map((item: any) => prompt[item.messageIndex].content).join('\n'); };

const first = Number(flag('seed') ?? 1), rounds = Number(flag('rounds') ?? 100), steps = Number(flag('steps') ?? 8), only = flag('only'), kinds = new Map<string, string[]>(), tried = new Map<string, number>();
for (let seed = first; seed < first + rounds; seed++) for (const [name, way] of Object.entries(WAYS)) {
  if (only && name !== only) continue;
  const acts = story(seed, steps), run = async (some: Act[]): Promise<string[] | null> => {
    const twin: any = new Twin(false);
    try { await twin.open(some[0]?.do === 'setup' ? some[0] : act('setup', { n: 1, says: 'Ari' })); for (const one of some) if (one.do !== 'setup' && !/^(?:request|report|fact)$/.test(one.do)) await twin.act(one); const before = await ask(twin); if (!before || !await way(twin, seed)) return null; return difference(before, await ask(twin)); }
    catch (error) { return [`threw ${(error as Error).message}`]; } finally { twin.close(); }
  };
  const found = await run(acts);
  if (found) tried.set(name, (tried.get(name) ?? 0) + 1);
  if (!found?.length) continue;
  const sign = `${name}: ${found[0]!.replace(/\d+/g, '#').slice(0, 90)}`, known = kinds.get(sign);
  if (known) { known.push(String(seed)); continue; }
  let small = acts;
  for (let size = Math.ceil(small.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) for (let at = 0; at < small.length;) { const fewer = [...small.slice(0, at), ...small.slice(at + size)]; if (fewer.length && (await run(fewer))?.length) small = fewer; else at += size; }
  const end = (await run(small)) ?? found;
  kinds.set(sign, [String(seed)]);
  console.log(`\n== seed ${seed}: ${name}, after ${small.map(one => one.do === 'page' ? `"${one.key}"` : one.do).join(', ')}`);
  for (const line of end.slice(0, 6)) console.log(`   ${line.replace('- original', '- before').replace('+ port    ', '+ after ')}`);
  for (const one of small) if (one.text && /say|swipe|edit|regen|continue|stop/.test(one.do)) console.log(`   ${one.do}: ${JSON.stringify(one.text).slice(0, 380)}`);
}
console.log(`\n${[...tried].map(([name, times]) => `${name} ${times}`).join(', ')}`);
for (const [sign, seeds] of kinds) if (seeds.length > 1) console.log(`   ${seeds.length} times: ${sign}`);
process.exit(kinds.size ? 1 : 0);
