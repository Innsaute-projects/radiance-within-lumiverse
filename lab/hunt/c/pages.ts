// A change on the workspace against a prompt, from one page or two, also from one that was offline.
//   scripts/bun.sh lab/hunt/c/pages.ts [tries]
import { start, world, told, expected, firstDifference, change, until, ready } from '../c-kit.ts';
import { openPage } from './page.ts';
const tries = Number(process.argv[2] ?? 20), { lab, chatId, page } = await start('Pages'), second = await openPage(lab, chatId); await ready(second, chatId);
await lab.script([`She nods.${world('Loc: The mill, Harrow\nClock: 08:15\nMira.Mood: calm')}`]); await lab.send('I wave.', { chatId });
const outfit = (mark: string) => (values: Record<string, any>) => { values['world.player'] = { ...values['world.player'], outfit: mark }; };
const saved = (which = page) => until('confirmed', () => !which.client.waiting());
async function ask(id = chatId) { await lab.script(['Still.']); const user = await lab.addUserMessage('I wait.', id), from = lab.events.length, turn = await lab.generate({ chatId: id, wait: false }); return { user, async done() { await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId); return told(await lab.lastRequest()); } }; }
async function right(name: string, id = chatId, which = page) {
  await saved(which); const asked = await ask(id), text = await asked.done(), rows = await lab.messages(id);
  const problem = firstDifference(text, await expected(lab, which, id, { unseen: asked.user.id, messages: rows.slice(0, rows.findIndex(row => row.id === asked.user.id) + 1) }));
  if (problem) console.log(`${name}: the next prompt is WRONG: ${problem}`); return !problem;
}
for (const size of [0, 900_000]) {
  change(page, values => { values['world.notes'] = ''; values['npcRelations.notes'] = ''; values['blockStack.overrides.world.desc'] = 'x'.repeat(size); }); await saved();
  let missed = 0;
  // The save leaves by the socket and the send by a request of its own, in the same moment. User message first, so that nothing stands between them.
  for (let n = 0; n < tries; n++) { const mark = `coat ${size} ${n}`; await lab.script(['Still.']); await lab.addUserMessage('I wait.', chatId); const from = lab.events.length; change(page, outfit(mark)); const turn = await lab.generate({ chatId, wait: false }); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId); if (!told(await lab.lastRequest()).includes(mark)) missed++; await saved(); }
  console.log(`a save of ${size + 20_000} characters, sent in the same moment: ${missed} of ${tries} prompts without it; then ${await right('after')}`);
}
change(page, values => { delete values['blockStack.overrides.world.desc']; }); await saved();
let old = 0, now = 0, mixed = 0, later = 0;
for (let n = 0; n < tries; n++) {
  const mark = `hat ${n}`, asked = await ask(); await Bun.sleep(n * 2); change(page, values => { outfit(mark)(values); values['world.player'].position = mark; });
  const text = await asked.done(), seen = text.split(mark).length - 1; if (!seen) old++; else if (seen >= 2) now++; else mixed++;
  if (!await right(`changed ${n * 2} ms after the send`)) later++;
}
console.log(`changed while the prompt is written: ${old} with the old, ${now} with the new, ${mixed} mixed; ${later} wrong afterwards`);
let refused = 0, both = 0, wrong = 0; page.client.onRefused(() => refused++); second.client.onRefused(() => refused++);
for (let n = 0; n < tries; n++) {
  const asked = n % 2 ? await ask() : null; page.client.byHand(page.client.core!.workspaceScope()!); second.client.byHand(second.client.core!.workspaceScope()!);
  const before = refused; change(page, outfit(`one ${n}`)); change(second, values => { values['world.player'] = { ...values['world.player'], hands: `two ${n}` }; });
  await saved(); await saved(second); await asked?.done(); await Bun.sleep(30);
  const a = page.client.core!.storage.getItem(page.client.core!.workspaceScope()!)!, b = second.client.core!.storage.getItem(page.client.core!.workspaceScope()!)!;
  if (a !== b || (refused === before) || a.includes(`one ${n}`) === a.includes(`two ${n}`)) both++; if (!await right('two pages')) wrong++;
}
console.log(`two pages at once: ${refused} of ${tries} said to be refused, ${both} times the pages disagree or nobody was told, ${wrong} wrong prompts`);
let odd = 0;
for (let n = 0; n < Math.min(tries, 6); n++) {
  second.offline(); await Bun.sleep(100); change(second, outfit(`offline ${n}`)); second.client.send({ type: 'rw:settings-patch', clientId: second.client.clientId, id: `o${n}`, patch: { dock: { side: 'left' } } } as any);
  if (n % 2) { change(page, outfit(`meanwhile ${n}`)); await saved(); }
  const asked = await ask(); await Bun.sleep(30); second.online(); await asked.done(); await until('back', () => second.client.core && !second.client.waiting(), 20_000); await Bun.sleep(300);
  const text = page.client.core!.storage.getItem(page.client.core!.workspaceScope()!)!; if (!text.includes(n % 2 ? `meanwhile ${n}` : `offline ${n}`)) { odd++; console.log(`offline ${n}: not what should stand`); } if (!await right('offline')) odd++;
}
console.log(`a page that was offline: ${odd} odd`);
// One set of settings for every chat, switched during replies, with another chat that has settings of its own.
const other = await lab.newChat('Pages, the other'), third = await openPage(lab, other); await ready(third, other); await lab.script(['Hm.']); await lab.send('Hello.', { chatId: other });
change(third, values => { values['reputation.enabled'] = false; }); await until('saved', () => !third.client.waiting()); let bad = 0;
for (let n = 0; n < Math.min(tries, 8); n++) {
  const [a, b] = [await ask(), await ask(other)]; await Bun.sleep(n * 5); const core = (n % 4 < 2 ? page : third).client.core!; core.setSharing(!core.sharing(), core.workspaceScope()!);
  await a.done(); await b.done(); await saved(); await saved(third); await Bun.sleep(100); if (!await right('sharing, this chat')) bad++; if (!await right('sharing, the other', other, third)) bad++;
}
console.log(`"the same settings in every chat" switched during replies: ${bad} wrong prompts of ${Math.min(tries, 8) * 2}`);
for (const one of [page, second, third]) one.close(); lab.close(); process.exit();
