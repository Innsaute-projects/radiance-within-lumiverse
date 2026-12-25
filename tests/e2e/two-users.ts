// Two people on one Lumiverse at the same time, both with the extension: nothing of one ever reaches the other.
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun run build && bun lab/lab.ts install && bun tests/e2e/two-users.ts [screenshots]
//
// Every text of the first one says ALDER and every text of the second BIRCH. All that comes in on their sockets is kept as it
// came, and looked through after each check for the other's word and the other's ids. It restarts the lab's Lumiverse.
// Not part of `bun test`: it needs the lab (lab/README.md), Chrome and playwright. It selects the presets by itself.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab, Lab, type Turn } from '../../lab/api.ts';
import { openPage } from '../../lab/page.ts';
import { BUN, CHROME, DATA, FAKE_URL, PLAYWRIGHT, REPO, SHOTS, URL_BASE } from '../../lab/config.ts';

const { chromium } = await import(PLAYWRIGHT);
const shots = process.argv[2] ?? join(SHOTS, 'e2e-two-users');
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

interface Account {
  word: string; lab: Lab; persona: string;
  /** What only this one may ever see: the word and every id. */
  own: Set<string>;
  /** Every socket message, as it came: of the pages, and of a socket that only listens. */
  heard: string[];
  /** How many of them that socket got. */
  alone(): number;
  stop(): void;
}
/** A socket beside the pages that only listens, for what is sent to an account and not to one page. It comes back after a restart. */
function listen(lab: Lab, heard: string[]): { stop(): void; alone(): number } {
  // Under a name of its own: of the sockets of one sign-in without one, Lumiverse goes on with the newest only.
  const session = crypto.randomUUID().replaceAll('-', '');
  let over = false, count = 0, socket: WebSocket;
  const connect = () => {
    socket = new WebSocket(`${URL_BASE.replace('http', 'ws')}/api/ws?frontend_session=${session}`, { headers: { cookie: lab.cookie, origin: URL_BASE } } as never);
    socket.onmessage = event => { count++; heard.push(String(event.data)); };
    socket.onclose = () => { if (!over) setTimeout(connect, 500); };
  };
  connect();
  // Lumiverse closes a socket that has been silent for two minutes.
  const alive = setInterval(() => { if (socket.readyState === 1) socket.send('{"type":"ping"}'); }, 30_000);
  return { stop() { over = true; clearInterval(alive); socket.close(); }, alone: () => count };
}
async function account(word: string, persona: string, lab: Lab): Promise<Account> {
  const heard: string[] = [];
  return { word, persona, lab, heard, own: new Set([word, lab.userId, ...Object.values(lab.seed)]), ...listen(lab, heard) };
}
/** A second account with a character, a persona and a connection of its own. Its character is a Mira too. */
async function secondLab(owner: Lab): Promise<Lab> {
  const username = `birch${Date.now().toString(36)}`, password = `lab-${crypto.randomUUID()}`;
  await owner.request('POST', '/users', { username, password });
  let res: Response;
  for (;;) {
    res = await fetch(`${URL_BASE}/api/auth/sign-in/username`, { method: 'POST', headers: { 'content-type': 'application/json', origin: URL_BASE }, body: JSON.stringify({ username, password }) });
    if (res.status !== 429) break;
    await Bun.sleep(((await res.json() as { retryAfterSeconds?: number }).retryAfterSeconds ?? 30) * 1000 + 1000);
  }
  assert.ok(res.ok, `sign-in: ${res.status}`);
  const lab = Object.assign(new Lab(), { cookie: res.headers.getSetCookie().map(part => part.split(';')[0]).join('; '), userId: (await res.json() as { user: { id: string } }).user.id });
  const make = async (path: string, body: object): Promise<string> => (await lab.request('POST', path, body)).id;
  const seeded = {
    userId: lab.userId,
    connectionId: await make('/connections', { name: 'BIRCH model', provider: 'custom', api_url: `${FAKE_URL}/v1`, model: 'fake-story', is_default: true }),
    characterId: await make('/characters', { name: 'Mira', description: 'BIRCH: Mira keeps the lighthouse.', first_mes: 'BIRCH: "You are early," she says.' }),
    personaId: await make('/personas', { name: 'Juno', description: 'BIRCH: a sailor.', is_default: true }),
    worldBookId: await make('/world-books', { name: 'BIRCH lore' }), worldEntryId: '', chatId: '',
  };
  seeded.worldEntryId = await make(`/world-books/${seeded.worldBookId}/entries`, { comment: 'BIRCH', key: ['harbour'], content: 'BIRCH-LORE: the harbour is closed.' });
  seeded.chatId = await make('/chats', { character_id: seeded.characterId, name: 'BIRCH chat' });
  await lab.request('PUT', '/settings/activeProfileId', { value: seeded.connectionId });
  await lab.request('PUT', '/settings/activePersonaId', { value: seeded.personaId });
  Object.assign(lab, { seeded });
  return lab.listen();
}

const first = await connectLab(), alder = await account('ALDER', 'Kai', first), birch = await account('BIRCH', 'Juno', await secondLab(first));
const both = [alder, birch] as const, other = (one: Account) => one === alder ? birch : alder;
const each = <T>(run: (one: Account) => Promise<T>): Promise<[T, T]> => Promise.all([run(alder), run(birch)]);
const known: string[] = [];
let problems: string[] = [], failed = 0;

async function visit(one: Account) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies(one.lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; }));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('websocket', (socket: any) => socket.on('framereceived', ({ payload }: any) => one.heard.push(String(payload))));
  page.on('pageerror', (error: Error) => problems.push(`${one.word}: ${error.stack ?? error.message}`));
  page.on('console', (m: any) => { if (m.type() === 'error' && !/Failed to load resource|Unrecognized Content-Security-Policy directive|directive 'frame-ancestors' is ignored|WebSocket connection to/.test(m.text())) problems.push(`${one.word}: ${m.text()}`); });
  const frame = page.frameLocator('iframe[data-spindle-sandbox-frame]'), input = page.locator('[data-component="InputArea"]');
  return {
    one, page, context, frame,
    bars: page.locator('.radiance-cstate'), hud: page.locator('#radiance-hud-window:not(.is-docked)'), dock: page.locator('#radiance-hud-window.is-docked'),
    /** The messages on the page in their order, each with what its bar says, or null without one. */
    barred: (): Promise<{ id: string; bar: string | null }[]> => page.evaluate(() => {
      // A message's row and its bubble may both carry its id: the row comes first, and the bar stands in it.
      const rows = new Map<string, Element>();
      for (const node of document.querySelectorAll<HTMLElement>('[data-message-id]')) if (!rows.has(node.dataset.messageId!)) rows.set(node.dataset.messageId!, node);
      return [...rows].map(([id, row]) => ({ id, bar: [...row.querySelectorAll('*')].map(node => node.shadowRoot?.querySelector<HTMLElement>('.radiance-cstate')?.innerText).find(text => text !== undefined) ?? null }));
    }),
    shot: async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, `${name}-${one.word}.png`) }); },
    async go(chatId: string) { await page.goto(`${URL_BASE}/chat/${chatId}`); await input.locator('textarea').waitFor(); await page.locator('[data-component$="Message"]').first().waitFor(); await page.waitForTimeout(1200); },
    async say(text: string) { await input.locator('textarea').fill(text); await input.locator('button[title*="end" i][title*="message" i], button[aria-label*="send" i]').first().click(); },
    async tab() {
      await page.locator('button[class*="_drawerTab_"]').dispatchEvent('click');
      await page.waitForTimeout(500);
      await page.locator('button[title="Radiance Within"]').click();
      // Lumiverse's bug (docs/NEXT.md, item 1), and the drawer is only the way to the preset here: once more, and it is said.
      if (!await page.locator('.tab [data-do="world"]').waitFor({ timeout: 4000 }).then(() => true, () => false)) {
        console.log('note  the drawer tab did not open at the first click');
        await page.locator('button[title="Radiance Within"]').click();
        await page.locator('.tab [data-do="world"]').waitFor();
      }
      await page.waitForTimeout(500);
    },
    async world() { await page.locator('#radiance-within-hud-button').click(); await page.locator('#radiance-hud-window .rp-tab').first().waitFor(); },
    async workspace() { await page.locator('#radiance-hud-window .radiance-hud-page').click(); await frame.locator('.app-shell').waitFor(); await frame.locator('body[data-view="world"]').waitFor({ state: 'attached' }); },
  };
}
type Visit = Awaited<ReturnType<typeof visit>>;

/** The other one's word or ids in a text, with what stands around them. */
function strangers(one: Account, text: string): string[] {
  return [...other(one).own].filter(Boolean).flatMap(value => { const at = text.indexOf(value); return at < 0 ? [] : [`${value} in …${text.slice(Math.max(0, at - 150), at + 80)}…`]; });
}
const looked = new Map(both.map(one => [one, { all: 0, alone: 0 }]));
/** Looks through what came in since the last time. */
function nothingCrossed(): void {
  for (const one of both) {
    const { all, alone } = looked.get(one)!, news = one.heard.slice(all);
    looked.set(one, { all: one.heard.length, alone: one.alone() });
    assert.ok(one.alone() > alone, 'the listening socket hears');
    assert.deepEqual([...new Set(news.flatMap(text => strangers(one, text)))].slice(0, 5), [], `${one.word} received something of ${other(one).word}`);
  }
}
async function check(name: string, run: (a: Visit, b: Visit) => Promise<unknown>) {
  problems = [];
  // Lumiverse closes a socket that has been silent for two minutes.
  for (const { lab } of both) { lab.close(); await lab.listen(); }
  const [a, b] = await each(visit);
  try { await run(a, b); nothingCrossed(); assert.deepEqual([...new Set(problems)], []); console.log(`ok    ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    for (const at of [a, b]) await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { for (const at of [a, b]) await at.context.close(); }
}

const hide = (blocks: Record<string, string>) => `\n\n<!--\n${Object.entries(blocks).map(([tag, body]) => `<${tag}>\n${body}\n</${tag}>`).join('\n')}\n-->`;
const textOf = (message: any): string => typeof message.content === 'string' ? message.content : message.content.map((part: any) => part.text ?? '').join('');
/** Everything a request told the model, and whose it was: each says the word of one of the two, and never of both. */
function read({ body }: { body: any }): { one: Account; all: string; ours: string } {
  const texts: string[] = body.messages.map(textOf), all = texts.join('\n\n'), whose = both.filter(one => all.includes(one.word));
  assert.equal(whose.length, 1, 'a prompt is of one of the two');
  assert.deepEqual(strangers(whose[0]!, all), []);
  return { one: whose[0]!, all, ours: texts.findLast(text => /<Current_World_State>/.test(text) && /<World_(?:Update|State)>/.test(text)) ?? '' };
}
/** The last request of each. */
async function told(): Promise<Map<Account, ReturnType<typeof read>>> {
  return new Map((await alder.lab.requests()).map(read).map(request => [request.one, request]));
}
const chats = new Map<Account, string>();
async function newChat(one: Account, name: string): Promise<string> { const id = await one.lab.newChat(`${one.word} ${name}`); one.own.add(id); return id; }
const ended = (one: Account, chatId: string, from: number) => one.lab.waitForEvent('GENERATION_ENDED', from, payload => payload.chatId === chatId, 60_000);
/** Both turns are asked for in the order of the scripted replies: the second once the model has the first. */
async function oneAfterTheOther(...turns: (() => Promise<unknown>)[]) {
  for (const [n, begin] of turns.entries()) {
    const before = (await alder.lab.requests()).length;
    await begin();
    if (n < turns.length - 1) for (let tries = 0; (await alder.lab.requests()).length === before; tries++) { assert.ok(tries < 200, 'the request arrives'); await Bun.sleep(50); }
  }
}
const folder = (one: Account) => join(DATA, 'users', one.lab.userId, 'extensions/radiance_within');
const files = (path: string): string[] => existsSync(path) ? readdirSync(path, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.json')).map(name => join(path, name)) : [];
const onDisk = (one: Account) => files(folder(one)).map(path => readFileSync(path, 'utf8')).join('\n');
/** The extension's client on a socket of its own, with the account's chat open. */
async function client(one: Account, chatId = chats.get(one)!) {
  const page = await openPage(one.lab, chatId);
  for (let n = 0; page.client.core?.snapshot.context.chatId !== chatId; n++) { assert.ok(n < 100, 'the chat opens'); await Bun.sleep(100); }
  return page;
}

await check('each adds and selects a preset of their own', async (a, b) => {
  await each(async one => { chats.set(one, await newChat(one, 'story')); });
  const presets = (one: Account): Promise<{ data: { id: string; name: string }[] }> => one.lab.request('GET', '/presets?limit=200');
  const choose = async (at: Visit) => {
    await at.go(chats.get(at.one)!);
    await at.tab();
    if (await at.page.locator('.tab [data-do="preset"]').count()) await at.page.locator('.tab [data-do="preset"]').click();
    await at.page.getByText('On in this chat').waitFor();
  };
  await choose(a);
  const before = (await presets(alder)).data.map(preset => preset.id);
  await b.go(chats.get(birch)!);
  await b.tab();
  await b.page.getByText('Off in this chat').waitFor();
  await b.shot('off');
  await choose(b);
  assert.deepEqual((await presets(alder)).data.map(preset => preset.id), before, 'the first one’s presets are as they were');
  const [mine, theirs] = await each(async one => (await presets(one)).data.filter(preset => /^Radiance Within/.test(preset.name)));
  assert.equal(theirs.length, 1); assert.ok(mine.length >= 1 && !mine.some(preset => preset.id === theirs[0]!.id));
  for (const preset of mine) alder.own.add(preset.id);
  birch.own.add(theirs[0]!.id);
});

await check('two replies that stream in at the same time', async (a, b) => {
  await Promise.all([a, b].map(at => at.go(chats.get(at.one)!)));
  const reply = ({ word }: Account, clock: string) => ({ delayMs: 40, chunkSize: 12, text: `${`${word} rain on the roof, and nobody speaks. `.repeat(20)}${hide({
    World_Update: `Loc: The ${word} house\nClock: ${clock}\nMira.Mood: ${word} calm`, Bonds_Update: `Mira.Known: Affection 38, Trust 52 (${word} friends)`, Notebook_Update: `Truth+: T1 The ${word} secret.\nHidden from: Kai, Juno` })}` });
  await alder.lab.script([reply(alder, '07:07'), reply(birch, '19:19')]);
  await alder.lab.clearRequests();
  const from = both.map(({ lab }) => lab.events.length), seen: string[] = [];
  let over = false;
  const watching = Promise.all([a, b].map(async at => { while (!over) { const text = await at.page.locator('body').innerText().catch(() => ''); seen.push(...strangers(at.one, text)); await Bun.sleep(150); } }));
  await oneAfterTheOther(() => a.say('ALDER: I listen.'), () => b.say('BIRCH: I listen.'));
  await Promise.all([a, b].map(at => at.world()));
  const [endA, endB] = await Promise.all(both.map((one, n) => ended(one, chats.get(one)!, from[n]!)));
  const startB = birch.lab.events.findLast(event => event.event === 'GENERATION_STARTED')!;
  assert.ok(startB.at < endA!.at && endA!.at < endB!.at + 5000, 'they did overlap');
  await a.page.waitForTimeout(2000);
  over = true; await watching;
  assert.deepEqual(seen, []);
  for (const [at, clock] of [[a, '07:07'], [b, '19:19']] as const) {
    assert.match(await at.bars.last().innerText(), new RegExp(`${at.one.word} friends`));
    const window = await at.hud.innerText();
    assert.match(window, new RegExp(clock)); assert.match(window, new RegExp(`${at.one.word} house`));
    await at.shot('streamed');
  }
  await alder.lab.script(['She nods.', 'She nods.']);
  await alder.lab.clearRequests();
  await each(one => one.lab.send(`${one.word}: go on.`, { chatId: chats.get(one)! }));
  const now = await told();
  assert.match(now.get(alder)!.ours, /07:07/); assert.match(now.get(birch)!.ours, /19:19/);
  for (const one of both) assert.match(now.get(one)!.all, new RegExp(`The ${one.word} secret`));
});

await check('ten turns begun in the same moment, and a swipe beside a message', async () => {
  const [mine, theirs] = await each(one => newChat(one, 'at once'));
  const chatOf = (one: Account) => one === alder ? mine : theirs;
  // Which request the model answers first is chance, so both get the same words.
  for (let n = 0; n < 10; n++) {
    const text = `The hour strikes.${hide({ World_Update: `Clock: 1${n}:00\nMira.Mood: Patient` })}`;
    await alder.lab.script([text, text]);
    await alder.lab.clearRequests();
    const turns: [Turn, Turn] = await each(one => one.lab.send(`${one.word}: turn ${n}.`, { chatId: chatOf(one) }));
    for (const turn of turns) { assert.equal(turn.error, undefined); assert.equal(turn.message?.content, text); }
    const now = await told();
    assert.equal(now.size, 2);
    for (const { ours } of now.values()) { assert.ok(ours, 'both are told'); if (n) assert.match(ours, new RegExp(`Clock: 1${n - 1}:00`)); }
  }
  await alder.lab.script(['She waits.', 'She waits.']);
  await alder.lab.clearRequests();
  await Promise.all([alder.lab.swipe({ chatId: mine }), birch.lab.send('BIRCH: and now?', { chatId: theirs })]);
  const now = await told();
  assert.match(now.get(alder)!.ours, /Clock: 18:00/, 'without the reply that is replaced'); assert.match(now.get(birch)!.ours, /Clock: 19:00/);
});

await check('edits in the workspace that are saved in the same moment', async (a, b) => {
  await Promise.all([a, b].map(async ({ one, go, world, workspace, frame }) => {
    await go(chats.get(one)!); await world(); await workspace();
    await frame.locator('button[aria-label*="weather" i], [data-focus-key*="weather"]').first().click();
    await frame.locator('#modal[open]').getByLabel('Weather').fill(`${one.word} snow, thick and silent`);
    await frame.getByRole('button', { name: 'Save scene' }).click();
    await frame.locator('#modal[open]').waitFor({ state: 'detached' });
  }));
  await Promise.all([a, b].map(({ frame }) => frame.getByRole('button', { name: 'Save changes' }).click()));
  await a.page.waitForTimeout(1500);
  await alder.lab.script(['White.', 'White.']);
  await alder.lab.clearRequests();
  await each(one => one.lab.send(`${one.word}: I look out.`, { chatId: chats.get(one)! }));
  for (const [one, { ours }] of await told()) assert.match(ours, new RegExp(`${one.word} snow, thick and silent`));
  // And many, as fast as they go.
  const pages = await each(one => client(one));
  try {
    for (let n = 0; n < 40; n++) for (const [index, { client: { core } }] of pages.entries()) {
      const key = core!.currentScope()!, state = JSON.parse(core!.storage.getItem(key)!);
      core!.storage.setItem(key, JSON.stringify({ ...state, values: { ...state.values, 'world.notes': `${both[index]!.word} note ${n}` } }));
    }
    await alder.lab.settle(1500);
    for (const one of both) { const text = onDisk(one); assert.match(text, new RegExp(`${one.word} note 39`)); assert.deepEqual(strangers(one, text), []); }
  } finally { for (const page of pages) page.close(); }
});

await check('settings are each one’s own', async (a, b) => {
  // With this width there is room for a dock beside the chat.
  await each(one => one.lab.request('PUT', '/settings/chatWidthMode', { value: 'compact' }));
  await Promise.all([a, b].map(at => at.go(chats.get(at.one)!)));
  const [mine, theirs] = await each(one => client(one));
  try {
    assert.ok(mine.client.core!.setDock({ on: true, side: 'left' })); assert.ok(theirs.client.core!.setSharing(true, theirs.client.core!.currentScope()!));
    await alder.lab.settle(1500);
    assert.equal(mine.client.core!.dock().on, true); assert.equal(theirs.client.core!.dock().on, false);
    assert.equal(mine.client.core!.sharing(), false); assert.equal(theirs.client.core!.sharing(), true);
    await a.dock.waitFor(); assert.equal(await b.dock.count(), 0);
    await a.shot('dock');
    const saved = (one: Account) => JSON.parse(JSON.parse(readFileSync(join(folder(one), 'settings.json'), 'utf8')).value);
    assert.equal(saved(alder).dock.on, true); assert.ok(!saved(alder).sharedSettings); assert.equal(saved(birch).sharedSettings, true); assert.ok(!saved(birch).dock?.on);
  } finally {
    mine.client.core!.setDock({ on: false }); theirs.client.core!.setSharing(false, theirs.client.core!.currentScope()!);
    await alder.lab.settle(1000);
    mine.close(); theirs.close();
    await each(one => one.lab.request('PUT', '/settings/chatWidthMode', { value: 'full' }));
  }
});

await check('asking for the other one’s chat, or writing to it, gives nothing and changes nothing', async () => {
  const chat = chats.get(alder)!, mine = await client(alder), key = mine.client.core!.currentScope()!, before = mine.client.core!.storage.getItem(key);
  const heard: string[] = [], theirs = await openPage(birch.lab, chat, { heard: (_, __, data) => heard.push(JSON.stringify(data)) });
  try {
    await Bun.sleep(3000);
    assert.equal(theirs.client.core?.snapshot.context.chatId ?? null, null, 'for the second one there is no such chat');
    theirs.client.send({ type: 'rw:store-set', clientId: 'birch', id: 'x1', key, value: before!.replaceAll('ALDER', 'BIRCH'), baseRev: 0 });
    theirs.client.send({ type: 'rw:store-set', clientId: 'birch', id: 'x2', key, value: null, baseRev: 1 });
    await alder.lab.settle(1500);
    assert.ok(heard.length); assert.ok(!heard.some(text => text.includes('ALDER')), 'nothing of the story came');
    assert.equal(mine.client.core!.storage.getItem(key), before); assert.match(onDisk(alder), /ALDER note 39/);
  } finally { mine.close(); theirs.close(); }
});

await check('a preset that one of them edits, restores or leaves', async (a, b) => {
  await Promise.all([a, b].map(at => at.go(chats.get(at.one)!)));
  const active = (one: Account): Promise<string> => one.lab.request('GET', '/settings/activeLoomPresetId').then(setting => setting.value);
  const id = await active(alder), preset = await alder.lab.request('GET', `/presets/${id}`), at = preset.prompt_order.findIndex((block: any) => block.content?.length > 200);
  await alder.lab.request('PUT', `/presets/${id}`, { expected_cache_revision: preset.cache_revision, prompt_order: preset.prompt_order.map((block: any, n: number) => n === at ? { ...block, content: `ALDER was here. ${block.content}` } : block) });
  const toasts = (one: Account, from: number) => one.heard.slice(from).filter(text => text.includes('"SPINDLE_TOAST"')), from = both.map(one => one.heard.length);
  await alder.lab.script(['Yes.', 'Yes.']);
  await alder.lab.clearRequests();
  await each(one => one.lab.send(`${one.word}: well?`, { chatId: chats.get(one)! }));
  assert.match((await told()).get(alder)!.all, /ALDER was here\./);
  await a.page.getByText(/preset has been edited/).first().waitFor();
  await a.shot('edited');
  assert.ok(toasts(alder, from[0]!).some(text => /has been edited/.test(text))); assert.deepEqual(toasts(birch, from[1]!), []);
  assert.equal(await b.page.getByText(/preset has been edited/).count(), 0);
  const mine = await client(alder);
  try { await mine.client.call('useRelease', { restore: true }); } finally { mine.close(); }
  // The second one goes on with another preset: no more trackers there, and all of them here.
  const plain = (await birch.lab.request('GET', '/presets?limit=200')).data.find((item: any) => !/^Radiance Within/.test(item.name)).id, ours = await active(birch);
  await birch.lab.request('PUT', '/settings/activeLoomPresetId', { value: plain });
  await alder.lab.script(['Yes.', 'Yes.']);
  await alder.lab.clearRequests();
  await each(one => one.lab.send(`${one.word}: and now?`, { chatId: chats.get(one)! }));
  const now = await told();
  assert.ok(!/ALDER was here/.test(now.get(alder)!.all)); assert.ok(now.get(alder)!.ours); assert.equal(now.get(birch)!.ours, '');
  await birch.lab.request('PUT', '/settings/activeLoomPresetId', { value: ours });
});

/** Both go on where they were, on pages that stood open meanwhile. */
async function goOn(a: Visit, b: Visit, clock: [string, string], name: string) {
  const reply = ({ word }: Account, time: string) => ({ delayMs: 20, chunkSize: 20, text: `${word}: still here.${hide({ World_Update: `Clock: ${time}\nMira.Mood: ${word} awake`, Bonds_Update: `Mira.Trust: +1 (${word} ${name})` })}` });
  await alder.lab.script([reply(alder, clock[0]), reply(birch, clock[1])]);
  await alder.lab.clearRequests();
  const from = both.map(({ lab }) => lab.events.length);
  await oneAfterTheOther(() => a.say('ALDER: are you there?'), () => b.say('BIRCH: are you there?'));
  await Promise.all(both.map((one, n) => ended(one, chats.get(one)!, from[n]!)));
  await a.page.waitForTimeout(2500);
  for (const [one, { ours, all }] of await told()) {
    assert.match(ours, new RegExp(`${one.word} snow, thick and silent`)); assert.match(ours, new RegExp(`${one.word} house`));
    assert.match(all, new RegExp(`The ${one.word} secret`));
  }
}
const showsReply = async (at: Visit, name: string) => assert.match(await at.bars.last().innerText(), new RegExp(`${at.one.word} ${name}`), `the newest bar on the page of ${at.one.word} is not the one of the newest reply`);
/**
 * A bug that is reported and not fixed yet: the page is never told that its backend began anew, and asks for nothing. It is said and
 * not counted, but only as it was reported: the new reply is on the page without a bar, and the bars before it are what they were.
 */
async function goneStale(at: Visit, before: Awaited<ReturnType<Visit['barred']>>, name: string) {
  const { one } = at, reply = await one.lab.lastReply(chats.get(one)!), now = await at.barred(), row = now.find(({ id }) => id === reply.id);
  assert.ok(row, `${one.word}: the new reply is on the page`);
  assert.ok(!row.bar?.includes(`${one.word} ${name}`), `${one.word}: the open page is fixed: make this an ordinary check`);
  assert.equal(row.bar, null, `${one.word}: the new reply has a bar, but not its own`);
  // Lumiverse takes messages that are far up off the page.
  const older = now.slice(0, now.indexOf(row)), same = before.filter(({ id }) => older.some(message => message.id === id));
  assert.ok(same.some(({ bar }) => bar?.includes(`${one.word} friends`)), `${one.word}: an open bar from before is still there`);
  assert.deepEqual(older.filter(({ id }) => same.some(message => message.id === id)), same, `${one.word}: the older bars are as they were`);
  assert.deepEqual(older.filter(({ id, bar }) => bar !== null && !same.some(message => message.id === id)), [], `${one.word}: no other bar came`);
  known.push(`${one.word}: an open page goes stale when only the extension restarts`);
  console.log(`known: ${known.at(-1)}`);
}
const extension = async () => (await alder.lab.request<{ extensions: any[] }>('GET', '/spindle')).extensions.find(item => item.identifier === 'radiance_within');
await check('the extension restarts under both', async (a, b) => {
  await Promise.all([a, b].map(at => at.go(chats.get(at.one)!)));
  const before = await Promise.all([a, b].map(at => at.barred()));
  await alder.lab.request('POST', `/spindle/${(await extension()).id}/restart`);
  for (let n = 0; (await extension()).status !== 'running'; n++) { assert.ok(n < 60, 'it runs again'); await Bun.sleep(500); }
  await a.page.waitForTimeout(4000);
  await goOn(a, b, ['08:08', '20:20'], 'after a restart');
  // Each page by itself: one that is as reported says nothing of the other.
  const judged = await Promise.allSettled([a, b].map((at, n) => goneStale(at, before[n]!, 'after a restart')));
  assert.deepEqual(judged.flatMap(result => result.status === 'rejected' ? [String(result.reason?.message ?? result.reason)] : []), []);
  await Promise.all([a, b].map(async at => { await at.go(chats.get(at.one)!); await showsReply(at, 'after a restart'); await at.shot('after-a-restart'); }));
});

await check('Lumiverse restarts under both', async (a, b) => {
  await Promise.all([a, b].map(at => at.go(chats.get(at.one)!)));
  const { id } = await extension(), before = problems.length;
  for (const command of ['down', 'up']) { const { status, stderr } = spawnSync(BUN, [join(REPO, 'lab/lab.ts'), command], { encoding: 'utf8' }); assert.equal(status, 0, stderr); }
  for (const { lab } of both) { lab.close(); await lab.listen(); }
  await a.page.waitForTimeout(12_000);
  // As it goes down, Lumiverse may still tell the open pages that it stopped the extension: this script did that.
  const stopped = `[Spindle] Extension error (${id}): Runtime exited (code=null, signal=SIGTERM)`;
  problems = problems.filter((text, n) => n < before || !both.some(({ word }) => text === `${word}: ${stopped}`));
  await goOn(a, b, ['09:09', '21:21'], 'after Lumiverse came back');
  for (const at of [a, b]) { await showsReply(at, 'after Lumiverse came back'); await at.shot('after-Lumiverse-came-back'); }
  await Promise.all([a, b].map(async at => { await at.go(chats.get(at.one)!); await at.world(); }));
  assert.match(await a.hud.innerText(), /09:09/); assert.match(await b.hud.innerText(), /21:21/);
});

await check('what one of them deletes is gone for that one only', async () => {
  const workspaces = (one: Account) => files(join(folder(one), 'workspaces'));
  // Not what the second one wrote under the first one's key, two checks up: that chat is not theirs to delete.
  const left = () => { const text = workspaces(birch).filter(path => !path.includes(alder.lab.seed.characterId)).map(path => readFileSync(path, 'utf8')).join('\n'); return ['BIRCH snow', 'BIRCH note 39', birch.lab.seed.characterId].filter(words => text.includes(words)); };
  const kept = workspaces(alder);
  assert.ok(kept.length);
  assert.equal(left().length, 3, `the same search finds the story as long as it is there: ${left()}`);
  for (const { id } of (await birch.lab.request('GET', '/chats?limit=100')).data) await birch.lab.deleteChat(id);
  await birch.lab.request('DELETE', `/characters/${birch.lab.seed.characterId}`);
  await birch.lab.settle(1500);
  assert.deepEqual(left(), [], 'nothing of it is left');
  assert.deepEqual(workspaces(alder), kept);
  assert.match(onDisk(alder), /ALDER note 39/); assert.ok(!onDisk(alder).includes('BIRCH'));
});

// The look itself works: each did receive their own word, in the extension's messages too.
for (const one of both) {
  const own = one.heard.filter(text => text.includes(one.word)), kinds = new Set(own.map(text => /"type":"(rw:[a-z-]+)"/.exec(text)?.[1]).filter(Boolean));
  console.log(`note  ${one.word}: ${one.heard.length} socket messages (${one.alone()} beside the pages), ${own.length} with the word, of the extension's ${[...kinds].join(', ')}`);
  if (!kinds.has('rw:snapshot') || !kinds.has('rw:messages')) { failed++; console.log(`FAIL  ${one.word} was not listened to`); }
  one.stop();
}
await browser.close();
for (const { lab } of both) lab.close();
if (known.length) console.log(`${known.length} known, not counted as failed: ${known.join('; ')}`);
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
