// A group chat of three in a real Lumiverse: whose turn it is, what each reply is told, and whose story it is.
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun run build && bun lab/lab.ts install && bun tests/e2e/groups.ts [screenshots]
//
// Not part of `bun test`: it needs the lab (lab/README.md), Chrome and playwright. It selects the preset by itself.
import { existsSync, readdirSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab, type Message } from '../../lab/api.ts';
import { openPage } from '../../lab/page.ts';
import { CHROME, CHROME_ARGS, DATA, PLAYWRIGHT, SHOTS, URL_BASE } from '../../lab/config.ts';

const { chromium } = await import(PLAYWRIGHT);
const shots = process.argv[2] ?? join(SHOTS, 'e2e-groups');
await mkdir(shots, { recursive: true });
const lab = await connectLab(), { seed } = lab;
const browser = await chromium.launch({ executablePath: CHROME, args: CHROME_ARGS });
const cookies = lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; });
let problems: string[] = [], failed = 0;

async function visit(options: object = { viewport: { width: 1440, height: 900 } }) {
  const context = await browser.newContext(options);
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error: Error) => problems.push(error.stack ?? error.message));
  page.on('console', (m: any) => { if (m.type() === 'error' && !/Failed to load resource|Unrecognized Content-Security-Policy directive|directive 'frame-ancestors' is ignored/.test(m.text())) problems.push(m.text()); });
  const frame = page.frameLocator('iframe[data-spindle-sandbox-frame]'), input = page.locator('[data-component="InputArea"]');
  return {
    page, context, frame, input,
    bars: page.locator('.radiance-cstate'), hud: page.locator('#radiance-hud-window:not(.is-docked)'),
    pause: (ms = 1500) => page.waitForTimeout(ms),
    shot: async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, `${name}.png`) }); },
    async go(chatId: string) { await page.goto(`${URL_BASE}/chat/${chatId}`); await input.locator('textarea').waitFor(); await page.locator('[data-component$="Message"]').first().waitFor(); await page.waitForTimeout(1200); },
    async say(text: string) { await input.locator('textarea').fill(text); await input.locator('button[title*="end" i][title*="message" i], button[aria-label*="send" i]').first().click(); },
    /** The button of a member in the bar above the message box: it is their turn now. */
    member: (name: string) => page.locator(`[class*="_bar_"] button[class*="_member_"][title="${name}"]`),
    /** The arrows of the newest reply. */
    arrow: (which: 'Previous' | 'Next') => page.locator('[data-component="SwipeControls"]').last().locator(`button[aria-label="${which} swipe"]`),
    async world() { await page.locator('#radiance-within-hud-button').click(); await page.locator('#radiance-hud-window .rp-tab').first().waitFor(); },
    async workspace(id: string) {
      if (!await frame.locator('.app-shell').isVisible().catch(() => false)) {
        if (!await page.locator('#radiance-hud-window:not(.is-docked)').count()) await page.locator('#radiance-within-hud-button').click();
        await page.locator('#radiance-hud-window .radiance-hud-page').click();
        await frame.locator('.app-shell').waitFor();
      }
      if (await frame.locator(`.nav-link[data-nav="${id}"]`).count() === 0) await frame.locator(`.rail-button[data-nav="${['preset', 'addons', 'writing'].includes(id) ? 'preset' : 'blocks'}"]`).click();
      await frame.locator(`.nav-link[data-nav="${id}"]`).click();
      await frame.locator(`body[data-view="${id}"]`).waitFor({ state: 'attached' });
      return frame.locator('main');
    },
    /** The messages on the page in their order, each with what its bar says, or null without one. */
    barred: (): Promise<{ id: string; bar: string | null }[]> => page.evaluate(() => {
      // A message's row and its bubble may both carry its id: the row comes first, and the bar stands in it.
      const rows = new Map<string, Element>();
      for (const node of document.querySelectorAll<HTMLElement>('[data-message-id]')) if (!rows.has(node.dataset.messageId!)) rows.set(node.dataset.messageId!, node);
      return [...rows].map(([id, row]) => ({ id, bar: [...row.querySelectorAll('*')].map(node => node.shadowRoot?.querySelector<HTMLElement>('.radiance-cstate')?.innerText).find(text => text !== undefined) ?? null }));
    }),
    async closeWorkspace() { await page.locator('#radiance-within-dialog > header .menu_button').click(); await page.locator('iframe[data-spindle-sandbox-frame]').waitFor({ state: 'detached' }); },
  };
}
type Visit = Awaited<ReturnType<typeof visit>>;
async function check(name: string, run: (at: Visit) => Promise<unknown>, options?: object) {
  const at = await visit(options);
  problems = [];
  // Lumiverse closes a socket that has been silent for two minutes.
  lab.close(); await lab.listen();
  try { await run(at); assert.deepEqual([...new Set(problems)], []); console.log(`ok    ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}

const hide = (blocks: Record<string, string>) => `\n\n<!--\n${Object.entries(blocks).map(([tag, body]) => `<${tag}>\n${body}\n</${tag}>`).join('\n')}\n-->`;
const textOf = (message: any): string => typeof message.content === 'string' ? message.content : message.content.map((part: any) => part.text ?? '').join('');
/** What a story request told the model: our instruction, the history, whose turn the preset says it is, and everything. */
function read(request: { body: any }) {
  const texts: string[] = request.body.messages.map(textOf), all = texts.join('\n\n');
  const ours = texts.filter(text => /<Current_World_State>/.test(text) && /<World_(?:Update|State)>/.test(text));
  assert.equal(ours.length, 1, 'one instruction, once');
  return { ours: ours[0]!, all, texts, speaker: /Use (\S+) as “I” only/.exec(all)?.[1] };
}
const told = async () => read(await lab.lastRequest());

/** Does something on the page that brings one reply or more, and returns the last one as it is stored. */
async function turn(chatId: string, act: () => Promise<unknown>, count = 1): Promise<Message> {
  let from = lab.events.length;
  await act();
  for (let n = 0; n < count; n++) {
    const ended = await lab.waitForEvent('GENERATION_ENDED', from, payload => payload.chatId === chatId, 60_000);
    assert.equal(ended.payload.error, undefined);
    from = lab.events.indexOf(ended) + 1;
  }
  await lab.settle(900);
  return lab.lastReply(chatId);
}

interface Now {
  clock: string;
  /** Everybody's mood. */
  moods: Record<string, string>;
  /** Why somebody's bond moved in the newest reply. */
  why?: string;
  /** What only a reply said that does not count any more. */
  gone?: string[];
}
/**
 * All four places say the same of the story as it stands: the newest reply's bar, the World State window, which has stood
 * open since before the change, the workspace, and the prompt the next reply would get, in Lumiverse's preview of it.
 */
async function shows({ hud, barred, workspace, closeWorkspace, world }: Visit, chatId: string, what: string, { clock, moods, why, gone = [] }: Now) {
  const says = (place: string, text: string, wanted: string[]) => {
    for (const words of wanted) assert.ok(text.includes(words), `${what}: ${place} does not say “${words}”:\n${text.slice(0, 1500)}`);
    for (const words of gone) assert.ok(!text.includes(words), `${what}: ${place} still says “${words}”`);
  };
  const reasons = why ? [why] : [], everybody = Object.values(moods);
  const reply = await lab.lastReply(chatId), bar = (await barred()).find(message => message.id === reply.id)?.bar;
  assert.ok(bar, `${what}: the newest reply has no bar`);
  says('the bar', bar, [...everybody, ...reasons]);
  assert.equal(await hud.count(), 1, `${what}: the window is open`);
  says('the window', await hud.innerText(), [clock, ...everybody]);
  says('the World State page', await (await workspace('world')).innerText(), [clock, ...everybody]);
  says('the Bonds page', await (await workspace('bonds')).innerText(), [...Object.keys(moods), ...reasons]);
  await closeWorkspace();
  // The way to the workspace closed the window. It is open again for the next change.
  await world();
  const { messages } = await lab.request('POST', '/generate/dry-run', { chat_id: chatId, connection_id: seed.connectionId, persona_id: seed.personaId, generation_type: 'normal', target_character_id: mira });
  says('the next prompt', read({ body: { messages } }).ours, [`Clock: ${clock}`, ...Object.entries(moods).map(([name, mood]) => `${name}.Mood: ${mood}`)]);
}

const card = async (name: string, more: object = {}): Promise<string> => (await lab.request('POST', '/characters', { name, description: `${name} belongs to the archive.`, first_mes: `${name} looks up.`, ...more })).id;
const mira = seed.characterId, bram = await card('Bram'), sefa = await card('Sefa'), odile = await card('Odile', { first_mes: 'Odile comes in out of the rain.' });
const group = async (name: string, members = [mira, bram, sefa]): Promise<string> => (await lab.request('POST', '/chats/group', { character_ids: members, name })).id;
const speaker = (message: Message) => message.extra.character_id;
/** Where a chat's workspaces lie, a file for each persona. */
const folder = (chatId: string) => join(DATA, 'users', lab.userId, 'extensions/radiance_within/workspaces/group-group', chatId);
const saved = (chatId: string) => existsSync(folder(chatId)) ? readdirSync(folder(chatId)).filter(name => name.endsWith('.json')) : [];

let story = '';
const written: Record<string, string> = {};
await check('the preset, from the drawer, in a group', async ({ go, page, shot }) => {
  story = await group('The three of them');
  await go(story);
  await page.locator('button[class*="_drawerTab_"]').dispatchEvent('click');
  await page.waitForTimeout(500);
  await page.locator('button[title="Radiance Within"]').click();
  await page.locator('.tab [data-do="world"]').waitFor();
  if (await page.locator('.tab [data-do="preset"]').count()) await page.locator('.tab [data-do="preset"]').click();
  await page.getByText('On in this chat').waitFor();
  await shot('drawer');
});

await check('each member replies in turn, and each is told what the others said', async ({ go, say, member, page, bars, shot, pause, world, hud }) => {
  await go(story);
  written.mira = `Mira bars the door.${hide({ World_Update: 'Loc: The Archive, Harrow\nClock: 21:15\nWx: Heavy rain\nMira.Mood: Worried\nBram.Mood: Sleepy\nSefa.Mood: Amused', Bonds_Update: 'Mira.Known: Affection 38, Trust 52 (old friends)\nBram.Known: Affection 5, Trust 10 (a stranger)\nSefa.Known: Affection 12, Trust 20 (from the road)', Inventory_Update: 'Item+: iron lantern (in the pack)' })}`;
  written.bram = `Bram yawns.${hide({ World_Update: 'Clock: 21:20\nBram.Mood: Awake now', Bonds_Update: 'Bram.Trust: +2 (you waited for him)' })}`;
  written.sefa = `Sefa laughs.${hide({ World_Update: 'Clock: 21:25\nSefa.Mood: Delighted', Bonds_Update: 'Sefa.Affection: +1 (you laughed too)' })}`;
  await lab.script([written.mira]);
  const first = await turn(story, () => say('I close the shutters.'));
  assert.equal(speaker(first), mira, 'the first member answers a message'); assert.equal(first.content, written.mira);
  assert.equal((await told()).speaker, 'Mira');

  await lab.script([written.bram]);
  const second = await turn(story, () => member('Bram').click()), forBram = await told();
  assert.equal(speaker(second), bram); assert.equal(second.name, 'Bram'); assert.equal(second.content, written.bram);
  assert.equal(forBram.speaker, 'Bram');
  assert.match(forBram.ours, /Clock: 21:15/); assert.match(forBram.ours, /Bram\.Mood: Sleepy/); assert.match(forBram.all, /iron lantern/);

  await lab.script([written.sefa]);
  const third = await turn(story, () => member('Sefa').click()), forSefa = await told();
  assert.equal(speaker(third), sefa); assert.equal(third.content, written.sefa);
  assert.equal(forSefa.speaker, 'Sefa');
  assert.match(forSefa.ours, /Clock: 21:20/); assert.match(forSefa.ours, /Bram\.Mood: Awake now/); assert.match(forSefa.ours, /you waited for him|Trust 12/);
  assert.ok(forSefa.texts.some(text => /Bram yawns\.$/.test(text)) && !/Bram yawns\.\s*<!--/.test(forSefa.all), 'the history has the plain replies');

  await pause();
  assert.equal(await bars.count(), 3, 'a bar for each reply');
  const bar = await bars.last().innerText();
  for (const who of [/Mira/, /Bram/, /Sefa/, /you laughed too/, /Delighted/]) assert.match(bar, who);
  await world();
  await shot('three-replies');
  assert.match(await hud.innerText(), /21:25/);
  assert.equal(await page.locator('[data-component$="Message"]').count(), 5);
});

await check('a member’s reply is swiped, and swiped back', async at => {
  const { go, arrow, bars, page, pause, shot, world } = at;
  await go(story);
  await world();
  const other = `Sefa only shrugs.${hide({ World_Update: 'Clock: 21:26\nSefa.Mood: Bored', Bonds_Update: 'Sefa.Affection: -1 (you mocked her)' })}`;
  await lab.script([other]);
  const reply = await turn(story, () => arrow('Next').dispatchEvent('click')), { ours, speaker: turnOf } = await told();
  assert.equal(speaker(reply), sefa); assert.deepEqual(reply.swipes, [written.sefa, other]);
  assert.equal(turnOf, 'Sefa');
  assert.match(ours, /Clock: 21:20/); assert.ok(!/Delighted|you laughed too/.test(ours), 'the replaced reply does not count');
  await pause();
  await shows(at, story, 'after the swipe', { clock: '21:26', moods: { Mira: 'Worried', Bram: 'Awake now', Sefa: 'Bored' }, why: 'you mocked her', gone: ['21:25', 'Delighted', 'you laughed too'] });
  await arrow('Previous').dispatchEvent('click');
  await pause();
  await shows(at, story, 'after the swipe back', { clock: '21:25', moods: { Mira: 'Worried', Bram: 'Awake now', Sefa: 'Delighted' }, why: 'you laughed too', gone: ['21:26', 'Bored', 'you mocked her'] });
  await shot('swiped-back');
  await page.reload();
  await bars.last().getByText('you laughed too').waitFor();
});

await check('Regenerate and Continue stay with the member who spoke', async at => {
  const { go, input, pause, member, world } = at;
  await go(story);
  // The window lies over the message box, so the buttons there are not clicked by mouse.
  await world();
  written.again = `Sefa counts the coins.${hide({ World_Update: 'Clock: 21:27\nSefa.Mood: Careful', Bonds_Update: 'Sefa.Trust: +3 (you let her count)' })}`;
  await lab.script([written.again]);
  const again = await turn(story, () => input.locator('button[title="Regenerate"]').dispatchEvent('click')), first = await told();
  assert.equal(speaker(again), sefa); assert.equal(first.speaker, 'Sefa'); assert.equal(again.content, written.again);
  assert.match(first.ours, /Clock: 21:20/); assert.ok(!/Delighted|Bored/.test(first.ours));
  await pause();
  await shows(at, story, 'after Regenerate', { clock: '21:27', moods: { Mira: 'Worried', Bram: 'Awake now', Sefa: 'Careful' }, why: 'you let her count', gone: ['21:25', 'Delighted', 'you laughed too'] });

  const more = `Then she stops.${hide({ World_Update: 'Clock: 21:28\nBram.Mood: Alarmed' })}`;
  await lab.script([more]);
  const longer = await turn(story, () => input.locator('button[title="Continue"]').dispatchEvent('click')), second = await told();
  assert.equal(speaker(longer), sefa); assert.equal(second.speaker, 'Sefa');
  assert.ok(longer.content.startsWith(written.again) && longer.content.endsWith(more), longer.content);
  // The reply that goes on is written down whole, after what it is told.
  assert.ok(second.texts.findLastIndex(text => text.startsWith('Sefa counts the coins.')) > second.texts.findLastIndex(text => /<Current_World_State>/.test(text)));
  written.again = longer.content;
  await pause();
  await shows(at, story, 'after Continue', { clock: '21:28', moods: { Mira: 'Worried', Bram: 'Alarmed', Sefa: 'Careful' }, why: 'you let her count' });

  await lab.script(['Bram gets up.']);
  await turn(story, () => member('Bram').dispatchEvent('click'));
  const { ours } = await told();
  assert.match(ours, /Clock: 21:28/); assert.match(ours, /Bram\.Mood: Alarmed/); assert.match(ours, /Sefa\.Mood: Careful/);
});

await check('two members named in one message reply one after the other', async ({ go, say, barred, pause }) => {
  const chat = await group('Both of them');
  await go(chat);
  // Lumiverse starts the second reply the moment the first is over.
  await lab.script([`Sefa points north.${hide({ World_Update: 'Clock: 06:10\nLoc: The north gate\nSefa.Mood: Certain', Bonds_Update: 'Sefa.Known: Affection 12, Trust 20 (from the road)' })}`, `Bram looks.${hide({ World_Update: 'Clock: 06:11\nBram.Mood: Doubtful', Bonds_Update: 'Bram.Known: Affection 5, Trust 10 (you asked him too)' })}`]);
  await lab.clearRequests();
  const last = await turn(chat, () => say('@Sefa @Bram which way?'), 2), requests = await lab.requests();
  assert.equal(requests.length, 2); assert.equal(speaker(last), bram);
  assert.deepEqual(requests.map(request => read(request).speaker), ['Sefa', 'Bram']);
  assert.match(read(requests[1]!).ours, /Clock: 06:10/, 'the second reply knows what the first one changed');
  await pause();
  // One bar for each of the two replies and none elsewhere: the older one closed, the newest open.
  const list = await barred(), [older, newest] = (await lab.messages(chat)).filter(message => /^(?:Sefa points|Bram looks)/.test(message.content));
  assert.deepEqual(list.filter(({ bar }) => bar !== null).map(({ id }) => id), [older!.id, newest!.id]);
  const barOf = (message: Message) => list.find(({ id }) => id === message.id)!.bar!;
  assert.equal(barOf(older!).trim(), 'Character State');
  for (const words of [/Sefa/, /Certain/, /20\/100/, /Bram/, /Doubtful/, /10\/100/, /you asked him too/]) assert.match(barOf(newest!), words);
  await lab.deleteChat(chat);
});

await check('a branch of the group goes its own way', async ({ go, member, page, bars, pause }) => {
  const at = (await lab.messages(story)).find(message => speaker(message) === bram)!;
  const branch = (await lab.branch(at.id, story)).id;
  await go(branch);
  assert.match(await bars.last().innerText(), /you waited for him/);
  await lab.script([`In the branch, dawn.${hide({ World_Update: 'Clock: 05:00' })}`]);
  const reply = await turn(branch, () => member('Mira').click()), inBranch = await told();
  assert.equal(speaker(reply), mira);
  assert.match(inBranch.ours, /Clock: 21:20/); assert.ok(!/Careful|21:28/.test(inBranch.ours), 'nothing the later replies said');
  await go(story);
  await pause();
  assert.ok(!/05:00/.test(await page.locator('body').innerText()));
  await lab.script(['Mira listens.']);
  await turn(story, () => member('Mira').click());
  assert.match((await told()).ours, /Clock: 21:28/, 'the first chat is as it was');
  await lab.deleteChat(branch);
});

await check('a member comes in, and another leaves', async at => {
  const { go, member, page, pause, shot, workspace, world } = at;
  await go(story);
  await page.locator('button[title="Add member to group"]').click();
  await page.locator('input[name="group-member-search"]').fill('Odile');
  await page.locator('[class*="_charItem_"]', { hasText: 'Odile' }).last().click();
  await page.getByText(/Odile added/).first().waitFor();
  await page.keyboard.press('Escape');
  await member('Odile').waitFor();
  await pause();
  const greeting = (await lab.messages(story)).at(-1)!;
  assert.equal(greeting.content, 'Odile comes in out of the rain.');
  await lab.script([`Odile shakes off the rain.${hide({ World_Update: 'Clock: 21:40\nOdile.Mood: Cold', Bonds_Update: 'Odile.Known: Affection 1, Trust 2 (just met)' })}`]);
  await world();
  const reply = await turn(story, () => member('Odile').dispatchEvent('click')), forOdile = await told();
  assert.equal(speaker(reply), odile); assert.equal(forOdile.speaker, 'Odile'); assert.match(forOdile.ours, /Clock: 21:28/);
  await pause();
  const now: Now = { clock: '21:40', moods: { Mira: 'Worried', Bram: 'Alarmed', Sefa: 'Careful', Odile: 'Cold' }, why: 'just met' };
  await shows(at, story, 'with Odile', now);

  await member('Sefa').click({ button: 'right' });
  await page.getByText('Remove from Group', { exact: true }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await member('Sefa').waitFor({ state: 'detached' });
  await pause();
  await shot('odile-in-sefa-out');
  // What she said was said: her replies and what is known of her stay.
  await shows(at, story, 'without Sefa', now);
  await lab.script([`Mira counts who is left.${hide({ World_Update: 'Clock: 21:45' })}`]);
  await turn(story, () => member('Mira').dispatchEvent('click'));
  const { ours, all } = await told();
  assert.match(ours, /Clock: 21:40/); assert.match(ours, /Odile\.Mood: Cold/); assert.match(ours, /Sefa\.Mood: Careful/); assert.match(all, /Sefa counts the coins\./);
  await pause();
  await shows(at, story, 'after the next reply without her', { clock: '21:45', moods: now.moods });
  await workspace('bonds');
  await shot('bonds-page');
});

await check('the lorebooks of a group', async () => {
  const own = await lab.request('POST', '/world-books', { name: 'What Bram knows' });
  await lab.request('POST', `/world-books/${own.id}/entries`, { comment: 'Gate', key: ['Ember Gate'], content: 'LORE-GATE: The Ember Gate opens at dusk.' });
  await lab.request('PUT', `/characters/${bram}`, { extensions: { world_book_ids: [own.id] } });
  const chat = await group('Lore of three');
  await lab.request('PUT', `/chats/${chat}/world-books/${seed.worldBookId}`, { attached: true });
  const speak = (target_character_id: string) => lab.generate({ chatId: chat, body: { target_character_id } });
  // In hidden blocks only: whoever speaks next, nothing wakes.
  await lab.script([`Mira nods.${hide({ World_Update: 'Loc: The Ember Gate\nOffscreen: Tomas = the north gate' })}`, 'Bram nods.', 'Bram names it: the Ember Gate. "Tomas knows," he says.', 'Bram nods again.']);
  await lab.send('Well?', { chatId: chat, body: { target_character_id: mira } });
  await speak(bram);
  assert.ok(!/LORE-GATE|LORE-TOMAS/.test((await told()).all), 'both were only named in a hidden block');
  await speak(bram); await speak(bram);
  const { all } = await told();
  assert.match(all, /LORE-GATE/); assert.match(all, /LORE-TOMAS/);
  // The canon events in the book of a card, for Planted Seeds: while its character speaks, as in the original.
  await lab.request('POST', `/world-books/${own.id}/entries`, { comment: 'Arc 2: The Gate', key: ['Arc 2'], content: [4, 5, 6].map(day => `${day}. **The Gate Watch ${day} (Day ${day}, 10:00):** Bram stands guard.`).join('\n') });
  await lab.script(['Day: 4 | Arc: Arc 2: The Gate\nBram yawns.', 'Bram nods.', 'Mira nods.']);
  await speak(bram); await speak(bram);
  assert.match((await told()).all, /- Day 4, 10:00 · The Gate Watch 4/);
  await speak(mira);
  assert.ok(!/· The Gate Watch/.test((await told()).all), 'not hers');
  // Abilities reads the chat's own books. As in the original, no card is the open one in a group.
  const page = await openPage(lab, chat);
  try {
    for (let n = 0; n < 40 && page.client.core?.snapshot.context.chatId !== chat; n++) await Bun.sleep(100);
    const { books } = await page.client.call('readActiveLore') as { books: { name: string }[] };
    assert.deepEqual(books.map(book => book.name), ['Lab lore (Lumiverse, chat)']);
  } finally { page.close(); }
  await lab.request('PUT', `/characters/${bram}`, { extensions: {} });
  await lab.request('DELETE', `/world-books/${own.id}`); await lab.deleteChat(chat);
});

await check('an update you asked for goes to the member whose turn it is, once', async () => {
  const chat = await group('Asked for'), page = await openPage(lab, chat), assignment = /One-turn optional Radiance HUD assignment/;
  try {
    for (let n = 0; n < 40 && page.client.core?.snapshot.context.chatId !== chat; n++) await Bun.sleep(100);
    // Only a Body State that you alone change can be asked for.
    const core = page.client.core!, scope = core.currentScope()!, state = JSON.parse(core.storage.getItem(scope)!);
    core.storage.setItem(scope, JSON.stringify({ ...state, values: { ...state.values, 'bodyState.tracking': false } }));
    await lab.settle();
    assert.equal(await page.client.call('requestStoryUpdate', 'body'), true);
    await lab.script(['Bram nods.', 'Sefa nods.']);
    await lab.send('I roll up my sleeve.', { chatId: chat, body: { target_character_id: bram } });
    const forBram = await told();
    assert.match(forBram.all, assignment); assert.equal(forBram.speaker, 'Bram');
    await lab.send('And you?', { chatId: chat, body: { target_character_id: sefa } });
    assert.ok(!assignment.test((await told()).all));
  } finally { page.close(); }
  await lab.deleteChat(chat);
});

await check('each member’s lines have that member’s color', async ({ go, workspace, closeWorkspace, frame, page, pause, shot }) => {
  const chat = await group('Colors of three');
  await lab.script(['“Don’t wait for me.”', '“Then don’t be late.”']);
  const first = (await lab.send('I look back.', { chatId: chat, body: { target_character_id: mira } })).message!;
  await go(chat);
  const pick = async (name: string, color: string) => {
    await workspace('addons');
    const on = frame.locator('.sys-row [role="switch"]').first();
    if (await on.getAttribute('aria-checked') === 'false') await on.click();
    await frame.getByText('Add character', { exact: false }).first().click();
    await frame.locator('[name="color-name"]').fill(name);
    // Offered for the card that spoke last.
    await frame.getByText(`Use for ${name} in this chat`).waitFor();
    await frame.locator('[name="color-card"]').check();
    await frame.locator('[name="color-value"]').fill(color);
    await frame.locator('[data-action="colors:save"]').click();
    await pause(700);
    await closeWorkspace();
  };
  await pick('Mira', '#12ab9f');
  const second = (await lab.generate({ chatId: chat, body: { target_character_id: bram } })).message!;
  await pause();
  await pick('Bram', '#c04040');
  await shot('colors');
  const color = (id: string) => page.evaluate((id: string) => getComputedStyle(document.querySelector(`[data-message-id="${id}"] [data-component="MessageContent"] [class*="proseDialogue"]`)!).color, id);
  assert.equal(await color(first.id), 'rgb(18, 171, 159)'); assert.equal(await color(second.id), 'rgb(192, 64, 64)');
  await lab.deleteChat(chat);
});

await check('another persona has a workspace of its own', async ({ go, workspace, closeWorkspace, frame, member, page, input, pause, bars, shot }) => {
  const other = (await lab.request('POST', '/personas', { name: 'Ansel', description: 'A clerk.' })).id;
  const chat = await group('Two personas');
  const persona = async (name: string) => { await input.locator('button[title="Switch persona for this chat"]').click(); await page.locator('[class*="_personaMain_"]', { hasText: name }).first().click(); await pause(2000); };
  await go(chat);
  await lab.script([`Mira lights the lamp.${hide({ World_Update: 'Wx: Heavy rain\nClock: 18:00\nMira.Mood: Calm', Bonds_Update: 'Mira.Known: Affection 20, Trust 30 (a courier she knows)' })}`]);
  await turn(chat, () => member('Mira').click());
  await workspace('world');
  await frame.locator('button[aria-label*="weather" i], [data-focus-key*="weather"]').first().click();
  await frame.locator('#modal[open]').getByLabel('Weather').fill('Snow, thick and silent');
  await frame.getByRole('button', { name: 'Save scene' }).click();
  await frame.locator('#modal[open]').waitFor({ state: 'detached' });
  await frame.getByRole('button', { name: 'Save changes' }).click();
  await pause();
  await closeWorkspace();
  try {
    await persona('Ansel');
    await lab.script(['Bram looks up.']);
    await turn(chat, () => member('Bram').click());
    const asAnsel = await told();
    assert.match(asAnsel.ours, /Ansel/); assert.ok(!/Snow, thick/.test(asAnsel.ours), 'what was set by hand belongs to the other persona');
    assert.match(asAnsel.ours, /Heavy rain/, 'the replies are the same for both');
    const main = await workspace('world');
    await main.getByText('Heavy rain').first().waitFor(); assert.equal(await main.getByText('Snow, thick and silent').count(), 0);
    await shot('persona-ansel');
    await closeWorkspace();
  } finally { await persona('Kai'); }
  await lab.script(['Sefa looks up.']);
  await turn(chat, () => member('Sefa').click());
  const asKai = await told();
  assert.match(asKai.ours, /Snow, thick and silent/); assert.ok(!/Ansel/.test(asKai.ours));
  assert.match(await bars.last().innerText(), /a courier she knows/);
  assert.equal(saved(chat).length, 2);
  await lab.request('DELETE', `/personas/${other}`); await lab.deleteChat(chat);
});

await check('the story belongs to the chat, not to the three', async ({ go, member, page, bars, pause, workspace }) => {
  const second = await group('The same three again'), third = await group('Deleted later');
  await go(second);
  assert.equal(await bars.count(), 0);
  await lab.script([`Mira starts over.${hide({ World_Update: 'Clock: 08:00' })}`, 'Bram nods.']);
  await turn(second, () => member('Mira').click());
  assert.ok(!/21:45|Careful|iron lantern/.test((await told()).ours), 'nothing of the first chat');
  await turn(second, () => member('Bram').click());
  assert.match((await told()).ours, /Clock: 08:00/);
  assert.match(await (await workspace('world')).innerText(), /08:00/);
  await lab.script([`Mira waits.${hide({ World_Update: 'Clock: 03:33' })}`]);
  await lab.generate({ chatId: third, body: { target_character_id: mira } });
  await go(third);
  await workspace('world');
  await pause();
  const others = [saved(story).length, saved(second).length];
  assert.ok(saved(third).length, 'it is saved'); assert.ok(others.every(Boolean));
  await page.goto('about:blank');
  await lab.deleteChat(third);
  await lab.settle(1000);
  assert.deepEqual(saved(third), [], 'a deleted chat’s workspace goes with it');
  assert.deepEqual([saved(story).length, saved(second).length], others, 'and only that one');
  await go(story);
  assert.match(await (await workspace('world')).innerText(), /21:45/);
});

await check('no stored reply was changed', async () => {
  const messages = await lab.messages(story), of = (who: string) => messages.filter(message => speaker(message) === who);
  assert.equal(of(mira)[0]!.content, written.mira); assert.equal(of(bram)[0]!.content, written.bram); assert.equal(of(sefa)[0]!.content, written.again);
  assert.ok(messages.every(message => message.extra.spindle_metadata === undefined));
});

await check('on a phone', async ({ go, bars, page, shot }) => {
  await go(story);
  assert.ok(await bars.count() > 0);
  await shot('phone');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const id of [bram, sefa, odile]) await lab.request('DELETE', `/characters/${id}`);
await browser.close();
lab.close();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
