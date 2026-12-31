// Random things done at random moments around replies, in several chats at once. After every storm one reply is asked for
// in peace, and its instruction must be the one that the stored messages and saves give by themselves (c-kit.ts, expected).
//   scripts/bun.sh lab/hunt/c/fuzz.ts [seconds] [seed] [chats] [messages the first chat begins with] [restart]
import { start, hide, told, expected, firstDifference, wrongHistory, change, until, ready, extension } from '../c-kit.ts';
import { FAKE_URL } from '../../config.ts';
import { openPage } from './page.ts';
const [seconds = 50, seed = 1, count = 3, long = 0] = process.argv.slice(2, 6).map(Number), restarts = process.argv[6] === 'restart';
let state = seed * 7919 + 1;
const random = () => { state = (state * 1103515245 + 12345) & 0x7fffffff; return state / 0x7fffffff; };
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const { lab, chatId, page } = await start('Fuzz 0');
const stories = [{ chatId, page }];
for (let n = 1; n < count; n++) { const id = await lab.newChat(`Fuzz ${n}`), own = await openPage(lab, id); await ready(own, id); stories.push({ chatId: id, page: own }); }
const places = ['The mill', 'The quay', 'The chapel', 'The gate house', 'The long barn'], moods = ['calm', 'tired', 'angry', 'curious', 'proud'];
let turn = 0;
const reply = () => { turn++; const text = `She does thing ${turn}.` + hide({ World_Update: `Loc: ${pick(places)}, Harrow\nClock: ${String(8 + turn % 12).padStart(2, '0')}:${String(turn % 60).padStart(2, '0')}\nMira.Mood: ${pick(moods)} ${turn}`,
  ...(random() < .5 ? { Inventory_Update: `Item+: brass key ${turn} (in the pocket)` } : {}), ...(random() < .3 ? { Bonds_Update: `Mira.Affection: +${1 + turn % 3} (reason ${turn})` } : {}) });
  const kind = random();
  return { text, delayMs: pick([0, 0, 2, 8, 15]), chunkSize: pick([8, 16, 64, 400]), ...(kind < .1 ? { cut: { at: Math.floor(text.length * random()), mode: pick(['length', 'drop'] as const) } } : kind < .14 ? { status: 500 } : {}) }; };
const wait = (ms: number) => ms > 0 ? Bun.sleep(ms) : Promise.resolve();
const quiet = async (id: string) => until('the reply ends', async () => !(await lab.request('GET', `/generate/status/${id}`)).active, 20_000);
const said = (id: string, text: string) => lab.addUserMessage(text, id);
const generate = (id: string, type = 'normal', body = {}) => lab.request('POST', type === 'regenerate' ? '/generate/regenerate' : type === 'continue' ? '/generate/continue' : '/generate', { chat_id: id, connection_id: lab.seed.connectionId, persona_id: lab.seed.personaId, ...(type === 'swipe' || type === 'normal' ? { generation_type: type } : {}), ...body });
const { id: extensionId } = await extension(lab);
let restarting = false;
const counts: Record<string, number> = {}, bad: string[] = [];
const end = Date.now() + seconds * 1000;
await lab.clearRequests(); await lab.script([]);
const queue = (n: number) => fetch(`${FAKE_URL}/script`, { method: 'POST', body: JSON.stringify({ replies: Array.from({ length: n }, reply) }) });
async function storm({ chatId: id, page: own }: typeof stories[number], log: string[]) {
  const all: Promise<unknown>[] = [], began = Date.now();
  for (let n = 1 + Math.floor(random() * 5); n > 0; n--) {
    const act = pick(['send', 'send', 'send', 'regenerate', 'swipe', 'continue', 'background', 'stop', 'edit', 'edit', 'hide', 'delete', 'nav', 'deleteSwipe', 'save', 'context', 'message', ...(restarts ? ['restart'] as const : [])] as const);
    const rows = await lab.messages(id), replies = rows.filter(row => !row.is_user && row.content), row = replies.length ? pick(replies.slice(-3)) : null;
    log.push(`${Date.now() - began} ${act}`); counts[act] = (counts[act] ?? 0) + 1;
    const run = async () => {
      if (act === 'send') { await said(id, `I say ${turn}.`); await wait(pick([0, 0, 3])); await generate(id); }
      else if (act === 'regenerate' || act === 'swipe' || act === 'continue') await generate(id, act);
      else if (act === 'background') await generate(id, 'swipe', { background_swipe: true });
      else if (act === 'stop') await lab.stop(undefined, id);
      else if (act === 'message') await said(id, `Only said ${turn}.`);
      else if (act === 'save') change(own, values => { const key = pick(['bonds.tracking', 'reputation.enabled', 'notebook.tracking', 'seeds.enabled', 'inventory.tracking']); values[key] = values[key] === false; values['world.player'] = { ...values['world.player'], outfit: `coat ${turn}` }; });
      else if (act === 'context') own.client.send({ type: 'rw:context-changed', clientId: own.client.clientId } as any);
      else if (act === 'restart') { // One at a time: two at once leave two of the extension running (tasks/hunt/repro/C-L2.ts).
        if (!restarting) { restarting = true; await lab.request('POST', `/spindle/${extensionId}/restart`).finally(() => { restarting = false; }); } }
      else if (!row) return;
      else if (act === 'edit') await lab.edit(row.id, row.content.replace(/thing \d+/, `thing ${turn}`).replace(/Mood: \w+/, `Mood: ${pick(moods)}ish`), id);
      else if (act === 'hide') await lab.request('POST', `/chats/${id}/messages/bulk-hide`, { message_ids: [row.id], hidden: random() < .5 });
      else if (act === 'delete') await lab.deleteMessage(row.id, id);
      else if (act === 'nav') await lab.swipeTo(row.id, pick(['left', 'right'] as const), id);
      else if (act === 'deleteSwipe') await lab.deleteSwipe(row.id, 0, id);
    };
    const going = run().catch(error => { log.push(`! ${act}: ${String(error.message).slice(0, 90)}`); });
    all.push(going);
    if (random() < .5) await going;
    await wait(pick([0, 0, 1, 5, 20, 60, 150]));
  }
  await Promise.all(all);
}
if (long) {
  // A long story in the first chat, by the import, so that reading it and writing its prompt take their time.
  const now = Math.floor(Date.now() / 1000) - long * 60, texts = Array.from({ length: long }, (_, at) => at % 2 ? `I say -${at}.` : reply().text);
  const { chat_id } = await lab.request('POST', '/chats/import', { character_id: lab.seed.characterId, chat: { name: 'Fuzz long', metadata: {} }, messages: texts.map((content, at) => ({ is_user: at % 2 === 1, name: at % 2 ? 'Kai' : 'Mira', content, send_date: now + at * 60, swipe_id: 0, swipes: [content], swipe_dates: [now + at * 60], extra: {} })) });
  stories[0]!.page.open(chat_id); await ready(stories[0]!.page, chat_id); stories[0]!.chatId = chat_id;
}
// One reply each: a chat that was never saved goes by the settings of the moment it was opened, which nothing stored tells.
for (const { chatId: id } of stories) { await lab.script(['Begin.']); await lab.send('I begin.', { chatId: id }); }
let checks = 0;
for (let round = 0; Date.now() < end; round++) {
  await fetch(`${FAKE_URL}/script`, { method: 'DELETE' }); await queue(30);
  const logs = stories.map(() => [] as string[]);
  await Promise.all(stories.map((story, at) => storm(story, logs[at]!)));
  await Promise.all(stories.map(({ chatId: id }) => quiet(id)));
  if (restarts) await until('the extension runs', async () => (await extension(lab)).status === 'running');
  for (const [at, story] of stories.entries()) {
    if (random() < .3) await Bun.sleep(400);
    await until('the saves are in', () => story.page.client.core && !story.page.client.waiting(), 30_000);
    const user = await said(story.chatId, `Peace ${round}.`), from = lab.events.length;
    const { generationId } = await generate(story.chatId);
    await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === generationId, 20_000);
    const request = (await lab.requests()).findLast(item => JSON.stringify(item.body.messages).includes(`Peace ${round}.`))!;
    const rows = await lab.messages(story.chatId), last = rows.findIndex(row => row.id === user.id);
    const want = await expected(lab, story.page, story.chatId, { unseen: user.id, messages: rows.slice(0, last + 1) }), got = told(request);
    checks++;
    const leak = wrongHistory(request, rows.slice(0, last + 1));
    if (got !== want || leak) bad.push(`round ${round}, chat ${at}: ${leak ? `${leak}; ` : ''}${firstDifference(got, want)}\n    ${logs[at]!.join(' · ')}`);
  }
  await lab.clearRequests();
}
console.log(`seed ${seed}: ${checks} prompts checked, ${bad.length} wrong; ${JSON.stringify(counts)}`);
for (const line of bad.slice(0, 6)) console.log(line);
for (const story of stories) story.page.close();
lab.close(); process.exit(bad.length ? 1 : 0);
