// A few awkward sequences whose outcome was worked out by hand first: what the model has to be told after each. twin.ts shows
// that both sides say the same; here both are held against what the story means.
//   scripts/bun.sh lab/hunt/by-hand.ts
import { Table, change, hidden } from '../../tests/engine/harness';

let failed = 0, checks = 0;
const block = (tag: string, lines: string) => hidden([`${tag}_Update`, lines]);
/** The lines of an instruction between two marks, or that hold a word. */
const part = (text: string, tag: string) => new RegExp(`<${tag}>\n([^]*?)\n</${tag}>`).exec(text)?.[1] ?? '';
function is(what: string, got: unknown, wanted: unknown): void {
  checks++;
  const ok = wanted instanceof RegExp ? wanted.test(String(got)) : JSON.stringify(got) === JSON.stringify(wanted);
  if (!ok) { failed++; console.log(`NOT AS EXPECTED: ${what}\n   got ${JSON.stringify(got)?.slice(0, 500)}\n   wanted ${wanted instanceof RegExp ? wanted : JSON.stringify(wanted)}`); }
}
async function at(name: string, task: (tools: any) => Promise<void>): Promise<void> {
  const table = new Table(), { host } = table, chat = host.newChat(), view = await table.view(chat);
  const items = (text: string) => (/\nItems: (.*)/.exec(text)?.[1] ?? ''), money = (text: string) => /\nWealth: (.*)/.exec(text)?.[1] ?? '';
  try { await task({ table, host, chat, view, items, money, say: (text: string, says = 'I wait.') => table.play(chat, says, `He nods.${text}`), ask: (id = chat) => table.peek(id), edit: (edit: any) => change(view.client, host, edit) }); }
  catch (error) { failed++; console.log(`${name} threw: ${(error as Error).stack?.slice(0, 600)}`); }
  view.dispose(); table.backend.dispose();
}

await at('things', async ({ say, ask, items, money, table, chat, host }) => {
  await say(block('Inventory', 'Item+: rope x2\nWealth: 10 silver'));
  await say(block('Inventory', 'Item-: rope x1 | Why: tied the boat\nWealth: 7 silver'));
  let told = await ask(); is('one rope is left', items(told), /rope(?! x)/); is('and seven silver', money(told), /7 silver/);
  await table.redo(chat, 'swipe', `No.${block('Inventory', 'Item+: rope x3')}`);
  told = await ask(); is('the other version adds three to two', items(told), /rope x5/); is('and spends nothing', money(told), /10 silver/);
  host.swipeTo(host.last(chat).id, 0); await host.settle();
  told = await ask(); is('back at the first version', [/rope x/.test(items(told)), /7 silver/.test(money(told))], [false, true]);
  await table.redo(chat, 'continue', ` More.${block('Inventory', 'Item+: lamp')}`);
  told = await ask(); is('a Continue adds to the same reply, once', [/lamp/.test(items(told)), /rope x/.test(items(told)), /7 silver/.test(money(told))], [true, false, true]);
  host.remove(host.last(chat).id); await host.settle();
  told = await ask(); is('without that reply', [/rope x2/.test(items(told)), /lamp/.test(items(told)), /10 silver/.test(money(told))], [true, false, true]);
  host.hide(host.messages(chat)[2].id, true); await host.settle();
  told = await ask(); is('a hidden reply still counts', items(told), /rope x2/);
});
await at('a branch', async ({ say, items, money, table, chat, host, view, edit }) => {
  await say(block('Inventory', 'Item+: rope\nWealth: 10 silver')); await say(block('Inventory', 'Item+: lamp\nWealth: 20 silver')); await say(block('Inventory', 'Item+: axe\nWealth: 30 silver'));
  const early = host.branch(chat, host.messages(chat)[2].id); await host.settle(400);
  let told = await table.peek(early); is('a branch at the first reply knows nothing of the later ones', [/rope/.test(items(told)), /lamp|axe/.test(items(told)), /10 silver/.test(money(told))], [true, false, true]);
  // Taken into the records of the first chat by a change of its own.
  await edit((values: any) => { values['world.cast'] = [{ name: 'Wren', present: true, note: '', outfit: '', position: '', condition: '', mood: 'Calm', agenda: '', hands: '', opinion: '' }]; });
  const late = host.branch(chat, host.last(chat).id); await host.settle(400);
  is('a branch at the end takes the change by hand along', await table.peek(late), /Wren/);
  await table.play(late, 'I go on.', `So.${block('Inventory', 'Item+: key')}`);
  is('what is written there stays there', [/key/.test(items(await table.peek(late))), /key/.test(items(await table.peek(chat)))], [true, false]);
  const twice = host.branch(late, host.messages(late)[2].id); await host.settle(400);
  told = await table.peek(twice); is('a branch of a branch, at its first reply', [/rope/.test(items(told)), /lamp|axe|key/.test(items(told))], [true, false]);
  void view;
});
await at('the clock', async ({ say, ask }) => {
  await say(block('World', 'Clock: 23:50\nDate: 3 October, Year 1204\nLoc: Kitchen, Harrow'));
  await say(block('World', 'Clock: 00:20\nDate: 4 October, Year 1204'));
  const scene = part(await ask(), 'Current_World_State'); is('past midnight', scene, /4 October, Year 1204[^]*00:20|00:20[^]*4 October, Year 1204/); is('and still in the kitchen', scene, /Kitchen/);
});
await at('blood', async ({ say, ask, table, chat }) => {
  await say(block('Body', 'Left forearm: severe | bleeding | a cut\nBlood: 4600/5000 | the wound'));
  is('the wound', part(await ask(), 'Current_Body'), /Left arm: Severely injured \| Bleeding \| a cut\nResources: Blood 4600\/5000/);
  await say(block('Body', 'Left forearm: severe | bandaged, treated | bound'));
  is('bound, and no blood comes back', part(await ask(), 'Current_Body'), /Bandaged[^]*Blood 4\d\d\d\/5000/);
  await table.redo(chat, 'regenerate', `No.${block('Body', 'Left forearm: healthy | none | \nBlood: 5000/5000 | time turned back')}`);
  is('another version heals it', part(await ask(), 'Current_Body'), (/^(?![^]*Left arm: Sev)[^]*5000\/5000/));
});
await at('a quest', async ({ say, ask, host, chat }) => {
  await say(block('Quests', 'Offered: The missing caravan | Type: Quest | From: Mira | Goal: find the tracks 0/2 | Reward: 20 silver'));
  await say(block('Quests', 'Accepted: The missing caravan (yes)')); await say(block('Quests', 'Progress: The missing caravan | Goal: find the tracks 1/2 | Why: at the ford'));
  is('half done', part(await ask(), 'Current_Quests'), /The missing caravan[^\n]*\n[^]*find the tracks 1\/2/);
  host.remove(host.messages(chat)[4].id); await host.settle();
  is('without the reply that took it on, the progress still says that it is under way', part(await ask(), 'Current_Quests'), /1\/2/);
});
await at('two people who play', async ({ say, ask, host, items, chat, table }) => {
  await say(block('Inventory', 'Item+: rope'));
  host.personas.set('p2', { id: 'p2', user: 'u1', name: 'Bram', is_default: false }); host.set('u1', 'activePersonaId', 'p2'); host.emit('PERSONA_CHANGED', { id: 'p2' }, 'u1'); await host.settle(400);
  const told = await ask(); is('another persona reads the same replies', items(told), /rope/); is('under their own name', [/Bram/.test(told), /\bAri\b/.test(told.replace(/Ari’s|Ari's/g, ''))], [true, false]);
  void chat; void table;
});
await at('off, and on', async ({ say, ask, items, view, host }) => {
  await say(block('Inventory', 'Item+: rope'));
  const { page } = await import('./edits'), { switchSystem } = await import('#up/ui/system-switch.js'), { createBridge } = await import('../../src/workspace/bridge');
  const toggle = async (on: boolean) => { const bridge = createBridge(view.core, { call: async () => [], close() {}, chatPage: () => ({ room: 'none', dialogue: [] }), storyUpdated() {}, statusChanged() {} } as any).bridge as any, open = page(bridge); switchSystem(open.state, 'inventory', on); open.save(); await host.settle(); };
  await toggle(false); is('off, nothing is told of it', await ask(), /^(?![^]*Current_Inventory)/);
  await say(block('Inventory', 'Item+: lamp')); await toggle(true);
  is('on again: the rope, and not what a reply said meanwhile', [/rope/.test(items(await ask())), /lamp/.test(items(await ask()))], [true, false]);
  await say(block('Inventory', 'Item+: axe')); is('and new ones count', items(await ask()), /rope[^]*axe|axe[^]*rope/);
});
await at('one set of settings', async ({ say, host, chat, view, table }) => {
  await say('');
  const other = host.newChat(); view.page.open(other); await host.settle(100); await table.play(other, 'Hm.', 'So.');
  view.core.setSharing(true, view.core.currentScope()); await host.settle();
  await change(view.client, host, values => { values['notebook.tracking'] = false; });
  is('off everywhere', [/Author_Notebook/.test(await table.peek(other)), /Author_Notebook/.test(await table.peek(chat))], [false, false]);
  view.core.setSharing(false, view.core.currentScope()); await host.settle();
  is('the open chat keeps it, the other has its own back', [/Author_Notebook/.test(await table.peek(other)), /Author_Notebook/.test(await table.peek(chat))], [false, true]);
});
await at('an update asked for, and Stop', async ({ host, chat, view, table, edit }) => {
  await edit((values: any) => { values['bodyState.tracking'] = false; });
  const asks = (text: string) => /One-turn optional Radiance HUD/.test(text);
  is('asked for', await view.client.call('requestStoryUpdate', 'body'), true);
  // Stopped while the request is being put together: it waits for the next reply, but only when this one had not gone out.
  const { eventSource, eventTypes } = table.backend.users.get('u1').loadedChat(chat).core.getContext(); let out = 0; eventSource.makeFirst(eventTypes.CHAT_COMPLETION_SETTINGS_READY, () => { out++; });
  host.say(chat, 'I look.'); await host.generate(chat, 'normal', { stopAfter: 0 }); await host.settle(100);
  const sent = out; console.log(`(stopped ${sent ? 'after' : 'before'} the request was made)`);
  is('stopped before it was sent, it still waits', asks((await table.play(chat, 'I look again.', 'Nothing.')).told), sent === 0); is('and is asked once', asks((await table.play(chat, 'And?', 'No.')).told), false);
  // Stopped earlier still, while the lorebooks are scanned.
  await view.client.call('requestStoryUpdate', 'body'); const scan = host.scanLore; host.scanLore = async () => { throw new Error('stopped'); };
  host.say(chat, 'I look.'); await host.generate(chat, 'normal'); await host.settle(100); host.scanLore = scan;
  is('stopped before anything was written, it waits', asks((await table.play(chat, 'I look again.', 'Nothing.')).told), true);
  is('a swipe never asks', asks((await table.redo(chat, 'swipe', 'Hm.')).told), false);
});
await at('replies that say it wrongly', async ({ say, ask, items }) => {
  await say('\n\n<Inventory_Update>\nItem+: rope\n</Inventory_Update>\n\nAnd so he said.'); is('a bare block with story after it is a quote', items(await ask()), /^(?!.*rope)/);
  await say('\n\n<!--\n<Inventory_Update>\nItem+: lamp\n</Inventory_Update>'); is('a comment that never closes counts', items(await ask()), /lamp/);
  await say('\n\n<!--\n<Inventory_Update>\nItem+: key'); is('a block cut off in the middle does not', items(await ask()), /^(?!.*key)/);
  await say(`${' x'.repeat(50_010)}${block('Inventory', 'Item+: axe')}`); is('a reply above 100,000 characters is not read', items(await ask()), /^(?!.*axe)/);
});
await at('a branch of a save from before the notes', async ({ say, items, table, chat, host, edit }) => {
  // The save holds a version of the last reply that is another one now, and no note of what it had changed: the other versions say that it is of this chat.
  await say(block('Inventory', 'Item+: rope'));
  await edit((values: any) => { const session = table.backend.users.get('u1').loadedChat(chat), [reply] = session.core.services.worldState.read().replies; Object.assign(values, { 'inventory.items': [{ name: 'rope', qty: 1, note: '' }, { name: 'map', qty: 1, note: 'by hand' }], 'world.absorbed': [reply.key], 'world.tailIndex': -1, 'world.tailKeys': [], 'world.before': null }); });
  await table.redo(chat, 'swipe', 'Nothing here.');
  const branch = host.branch(chat, host.last(chat).id); await host.settle(400);
  is('what was set by hand comes along', items(await table.peek(branch)), /map/);
});
await at('the same moment', async ({ table, chat, host, items, ask }) => {
  host.later = () => host.clock;
  await table.play(chat, 'One.', `A.${block('Inventory', 'Item+: rope')}`); await table.redo(chat, 'swipe', `B.${block('Inventory', 'Item+: rope x2')}`); await table.redo(chat, 'swipe', `C.${block('Inventory', 'Item+: rope')}`);
  is('versions of one second', items(await ask()), /rope(?! x)/); host.swipeTo(host.last(chat).id, 1); await host.settle(); is('and back', items(await ask()), /rope x2/);
});
await at('names', async ({ host, chat, table }) => {
  for (const name of ["D'Arcy O'Neil", 'A|B $& Vale', 'Mr. X.', '王小明', 'you']) {
    host.personas.get('persona-u1').name = name; host.emit('PERSONA_CHANGED', { id: 'persona-u1' }, 'u1'); await host.settle(400);
    const told = await table.peek(chat); is(`${name} stands in the instruction, and no open macro`, [told.includes(name), /\{\{(?:user|char)\}\}/.test(told)], [true, false]);
  }
});
console.log(`${checks} checks, ${failed} not as expected`);
process.exit(failed ? 1 : 0);
