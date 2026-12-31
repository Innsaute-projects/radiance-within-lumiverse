// The whole extension in a real Lumiverse: story replies in, prompts out, and the workspace in between.
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun run build && bun lab/lab.ts install && bun tests/e2e/full.ts [screenshots]
//
// Not part of `bun test`: it needs the lab (lab/README.md), Chrome and playwright.
import { watchNotices } from '../inchat/came-in.ts';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab } from '../../lab/api.ts';
import { CHROME, CHROME_ARGS, PLAYWRIGHT, SHOTS, URL_BASE } from '../../lab/config.ts';
import { openPage } from '../../lab/page.ts';
import holo from '../../upstream/release/Radiance Within Holo Alpha 1.json';

const { chromium } = await import(PLAYWRIGHT);
const shots = process.argv[2] ?? join(SHOTS, 'e2e');
await mkdir(shots, { recursive: true });
const lab = await connectLab();
const browser = await chromium.launch({ executablePath: CHROME, args: CHROME_ARGS });
const cookies = lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; });
const PAGES = ['preset', 'addons', 'writing', 'blocks', 'world', 'inventory', 'bonds', 'abilities', 'quests', 'body', 'family', 'layout', 'reputation', 'rivals', 'relationships', 'notebook', 'settings'];
let problems: string[] = [], failed = 0;

async function visit(options: object = { viewport: { width: 1440, height: 900 } }) {
  const context = await browser.newContext({ acceptDownloads: true, ...options });
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error: Error) => problems.push(error.stack ?? error.message));
  page.on('console', (m: any) => { if (m.type() === 'error' && !/Failed to load resource|Unrecognized Content-Security-Policy directive|directive 'frame-ancestors' is ignored/.test(m.text())) problems.push(m.text()); });
  const frame = page.frameLocator('iframe[data-spindle-sandbox-frame]');
  return {
    page, frame, context,
    shot: async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, `${name}.png`) }); },
    async go(chatId: string) { await page.goto(`${URL_BASE}/chat/${chatId}`); await page.locator('[data-component="InputArea"] textarea').waitFor(); await page.locator('[data-component$="Message"]').first().waitFor(); await page.waitForTimeout(1200); },
    async workspace() {
      if (!await page.locator('.tab [data-key="workspace"]').isVisible().catch(() => false)) {
        // Not a click by mouse: Lumiverse floats a head over the page for every chat with an unread reply.
        await page.locator('button[class*="_drawerTab_"]').dispatchEvent('click');
        await page.waitForTimeout(500); // the drawer slides in
        await page.locator('button[title="Radiance Within"]').click();
      }
      await page.locator('.tab [data-key="workspace"]').click();
      await frame.locator('.app-shell').waitFor();
    },
    async open(id: string) {
      if (await frame.locator(`.nav-link[data-nav="${id}"]`).count() === 0) await frame.locator(`.rail-button[data-nav="${id === 'settings' ? 'settings' : ['preset', 'addons', 'writing'].includes(id) ? 'preset' : 'blocks'}"]`).click();
      await frame.locator(`.nav-link[data-nav="${id}"]`).click();
      await frame.locator(`body[data-view="${id}"]`).waitFor({ state: 'attached' });
    },
  };
}
type Visit = Awaited<ReturnType<typeof visit>>;
async function check(name: string, run: (at: Visit) => Promise<unknown>, options?: object) {
  const at = await visit(options);
  problems = [];
  try { await run(at); assert.deepEqual([...new Set(problems)], []); console.log(`ok    ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}

const hide = (blocks: Record<string, string>) => `\n\n<!--\n${Object.entries(blocks).map(([tag, body]) => `<${tag}>\n${body}\n</${tag}>`).join('\n')}\n-->`;
const textOf = (message: any) => typeof message.content === 'string' ? message.content : message.content.map((part: any) => part.text ?? '').join('');
/** What the last story request told the model: our instruction, the history, and everything. */
async function told() {
  const { messages } = (await lab.lastRequest()).body as { messages: any[] };
  const texts = messages.map(textOf), ours = texts.findLast(text => /<Current_World_State>/.test(text) && /<World_Update>/.test(text)) ?? '';
  return { ours, all: texts.join('\n\n'), roles: messages.map(m => m.role), texts };
}

let story = '';
await check('a reply is tracked, and stays stored as it was written', async () => {
  story = await lab.newChat('End to end');
  const text = `Mira bars the door. The rain is louder now.${hide({
    World_Update: 'Loc: The Copper Kettle, Harrow (common room)\nClock: 21:15\nWx: Heavy rain\nMira.Mood: Worried\nMira.Outfit: Green wool dress\nOffscreen: Tomas = stable, hiding a letter',
    Inventory_Update: 'Item+: iron lantern (in the pack)\nWealth: 34 silver',
    Bonds_Update: 'Mira.Known: Affection 38, Trust 52 (old friends)',
    Notebook_Update: 'Truth+: T1 The innkeeper sold the route to the bandits.\nHidden from: Kai',
  })}`;
  await lab.script([text, `She pours two cups and says nothing.${hide({ World_Update: 'Clock: 21:30\nMira.Mood: Calmer' })}`]);
  const first = await lab.send('I close the shutters.', { chatId: story });
  assert.equal(first.error, undefined);
  assert.equal(first.message!.content, text);
  assert.deepEqual(first.message!.swipes, [text]);
  await lab.send('"Who else is here?"', { chatId: story });
  const { ours, all, texts } = await told();
  assert.match(ours, /Copper Kettle/); assert.match(ours, /21:15/); assert.match(ours, /Heavy rain/);
  assert.match(all, /iron lantern/); assert.match(all, /34 silver/); assert.match(all, /Affection/);
  assert.match(all, /sold the route to the bandits/, 'the story keeps its own secret');
  const history = texts.filter(text => text.startsWith('Mira bars the door'));
  assert.deepEqual(history, ['Mira bars the door. The rain is louder now.'], 'the history has the plain reply');
});

await check('somebody off screen does not wake the lorebook, and everybody else does', async () => {
  const chat = await lab.newChat('Lorebook'), book = await lab.request('POST', '/world-books', { name: 'More lab lore' });
  const entry = (comment: string, key: string[], content: string) => lab.request('POST', `/world-books/${book.id}/entries`, { comment, key, content });
  await entry('Seen', ['copper kettle'], 'LORE-KETTLE: Brannoch owns the Copper Kettle.');
  await entry('Reached from it', ['Brannoch'], 'LORE-BRANNOCH: Brannoch waters the beer.');
  await entry('Reached from Tomas', ['ferryman'], 'LORE-FERRY: The ferryman takes copper only.');
  await lab.request('PUT', `/chats/${chat}/world-books/${book.id}`, { attached: true });
  await lab.script([`They reach the Copper Kettle.${hide({ World_Update: 'Loc: The Copper Kettle\nOffscreen: Tomas = north gate' })}`, 'She nods.', 'She waves at Tomas.', 'He waves back.', 'Kai says nothing.']);
  await lab.send('I follow her.', { chatId: chat });
  await lab.send('I go in.', { chatId: chat });
  const quiet = (await told()).all;
  assert.match(quiet, /LORE-KETTLE/); assert.match(quiet, /LORE-BRANNOCH/);
  assert.ok(!/LORE-TOMAS|LORE-FERRY/.test(quiet), 'Tomas was only named in a hidden block');
  // The same for Impersonate, and named in the open he is there, with what his entry leads to.
  await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true } });
  assert.ok(!/LORE-TOMAS/.test((await told()).all)); assert.ok(!/Offscreen: Tomas/.test((await told()).all), 'no hidden block in the history');
  await lab.script(['She waves at Tomas.', 'He waves back.']);
  await lab.send('I wait.', { chatId: chat }); await lab.send('I wait on.', { chatId: chat });
  const loud = (await told()).all;
  assert.match(loud, /LORE-TOMAS/); assert.match(loud, /LORE-FERRY/);
  await lab.request('DELETE', `/world-books/${book.id}`); await lab.deleteChat(chat);
});

await check('Planted Seeds is given the next canon events from the lorebook, also after it was edited', async () => {
  const chat = await lab.newChat('Canon'), book = await lab.request('POST', '/world-books', { name: 'The canon' });
  const arc = (name: string) => [4, 5, 6].map((day, at) => `${at + 1}. **The ${name} Errand ${at + 1} (Day ${day}, 10:00):** Rem goes to the well.`).join('\n');
  const entry = await lab.request('POST', `/world-books/${book.id}/entries`, { comment: 'Arc 2: The Mansion', key: ['Arc 2'], content: arc('Village') });
  await lab.request('PUT', `/chats/${chat}/world-books/${book.id}`, { attached: true });
  await lab.script(Array.from({ length: 4 }, () => 'Day: 4 | Arc: Arc 2: The Mansion\nThe road is long.'));
  await lab.send('I walk.', { chatId: chat }); await lab.send('I walk on.', { chatId: chat });
  assert.match((await told()).ours, /- Day 4, 10:00 · The Village Errand 1.*\n- Day 5, 10:00 · The Village Errand 2/);
  await lab.request('PUT', `/world-books/${book.id}/entries/${entry.id}`, { content: arc('River') });
  await lab.send('And on.', { chatId: chat });
  const { ours } = await told();
  assert.match(ours, /- Day 4, 10:00 · The River Errand 1/); assert.ok(!ours.includes('Village Errand'));
  await lab.request('DELETE', `/world-books/${book.id}`);
  await lab.send('Still on.', { chatId: chat });
  assert.ok(!(await told()).ours.includes('Errand'), 'the book is gone');
  await lab.deleteChat(chat);
});

await check('Fame & Infamy is told what the lorebook says of an organization, also after it was edited', async () => {
  const chat = await lab.newChat('Sides'), book = await lab.request('POST', '/world-books', { name: 'The port' });
  const entry = await lab.request('POST', `/world-books/${book.id}/entries`, { comment: 'Silver Coin', key: ['silver coin'], content: 'A crime ring of Port Vell.' });
  await lab.request('PUT', `/chats/${chat}/world-books/${book.id}`, { attached: true });
  await lab.script(['Done.\n<!-- <Fame_Update>\nDeed: Killed the witness | Among: Silver Coin guild | Seen as: admired | To the public: bad | Weight: major | Source: a lookout\n</Fame_Update> -->', 'On.', 'On.']);
  await lab.send('It is done.', { chatId: chat }); await lab.send('I walk on.', { chatId: chat });
  assert.ok((await told()).ours.includes('Silver Coin guild (the lorebook: “A crime ring of Port Vell.”)'));
  await lab.request('PUT', `/world-books/${book.id}/entries/${entry.id}`, { content: 'A guild of moneychangers.' });
  await lab.send('And on.', { chatId: chat });
  assert.ok((await told()).ours.includes('Silver Coin guild (the lorebook: “A guild of moneychangers.”)'));
  await lab.request('DELETE', `/world-books/${book.id}`);
  await lab.deleteChat(chat);
});

await check('no saved reply is ever changed: send, swipe, continue, regenerate, stop', async () => {
  const chat = await lab.newChat('Byte for byte');
  const text = (n: number) => `Reply ${n}.  She waits. \n\n\n"Well?"${hide({ World_Update: `Clock: 1${n}:00\nOffscreen: Tomas = away`, Notebook_Update: `Truth+: T1 Secret ${n}.` })}`;
  const same = async (what: string, swipes: string[]) => { await lab.settle(800); const reply = await lab.lastReply(chat); assert.deepEqual(reply.swipes, swipes, what); assert.equal(reply.content, swipes[reply.swipe_id], what); assert.equal((reply.extra as any).spindle_metadata, undefined, what); };
  await lab.script([text(1)]); await lab.send('One.', { chatId: chat }); await same('send', [text(1)]);
  await lab.script([text(2)]); await lab.swipe({ chatId: chat }); await same('swipe', [text(1), text(2)]);
  await lab.script([text(3)]); await lab.continue({ chatId: chat });
  // The port leaves to Lumiverse that the reply being continued keeps its blocks and follows the instruction: it takes it out of the history.
  const { ours, texts } = await told(), going = texts.findIndex(item => item.startsWith('Reply 2.'));
  assert.match(texts[going] ?? '', /<World_Update>/, 'the continued reply keeps its block');
  assert.ok(ours && texts.indexOf(ours) < going, 'the instruction stands before the continued reply');
  const [, continued] = (await lab.lastReply(chat)).swipes; assert.ok(continued!.startsWith(text(2)) && continued!.endsWith(text(3)), 'continue'); await same('continue', [text(1), continued!]);
  await lab.script([text(4)]); await lab.regenerate({ chatId: chat }); await same('regenerate', [text(1), continued!, text(4)]);
  await lab.swipeTo((await lab.lastReply(chat)).id, 'left', chat); await same('swipe back', [text(1), continued!, text(4)]);
  // Stopped inside a hidden block: what was written by then stays, half a block and all.
  await lab.script([{ text: text(5), delayMs: 40, chunkSize: 12 }]); await lab.addUserMessage('Two.', chat);
  const turn = await lab.generate({ chatId: chat, wait: false }); await Bun.sleep(500); await lab.stop(turn.generationId, chat); const stopped = await lab.finish(turn, chat);
  assert.equal(stopped.outcome, 'stopped'); assert.ok(stopped.message!.content.length > 20 && text(5).startsWith(stopped.message!.content), JSON.stringify(stopped.message!.content));
  await same('stop', [stopped.message!.content]);
  await lab.deleteChat(chat);
});

await check('a swipe is told the story without the reply it replaces', async () => {
  await lab.script([`She breaks the cup instead.${hide({ World_Update: 'Clock: 21:31\nMira.Mood: Furious' })}`, 'Morning comes.']);
  await lab.swipe({ chatId: story });
  const during = await told();
  assert.match(during.ours, /21:15/); assert.ok(!/Calmer/.test(during.ours), 'the replaced reply does not count');
  await lab.send('I sweep up.', { chatId: story });
  const after = await told();
  assert.match(after.ours, /Furious/); assert.match(after.ours, /21:31/); assert.ok(!/Calmer/.test(after.ours));
});

await check('every page of the workspace opens', async ({ go, workspace, open, shot, frame }) => {
  await go(story);
  await workspace();
  for (const id of PAGES) { await open(id); await shot(`page-${id}`); }
  await open('world');
  const text = await frame.locator('main').innerText();
  assert.match(text, /Copper Kettle/); assert.match(text, /Furious/);
  await open('inventory');
  assert.match(await frame.locator('main').innerText(), /iron lantern/i);
});

await check('an edit in the workspace reaches the next prompt', async ({ go, workspace, open, shot, frame, page }) => {
  await go(story);
  await workspace();
  await open('world');
  await frame.locator('button[aria-label*="weather" i], [data-focus-key*="weather"]').first().click();
  await frame.locator('#modal[open]').waitFor();
  await shot('edit-weather');
  await frame.locator('#modal[open]').getByLabel('Weather').fill('Snow, thick and silent');
  await frame.getByRole('button', { name: 'Save scene' }).click();
  await frame.locator('#modal[open]').waitFor({ state: 'detached' });
  await frame.locator('main').getByText('Snow, thick and silent').first().waitFor();
  await frame.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForTimeout(1500);
  await shot('edited');
  await lab.script(['The street has gone white.']);
  await lab.send('I look outside.', { chatId: story });
  const { ours } = await told();
  assert.match(ours, /Snow, thick and silent/); assert.ok(!/Heavy rain/.test(ours));
});

await check('it is still there after a reload', async ({ go, workspace, open, frame }) => {
  await go(story);
  await workspace();
  await open('world');
  await frame.locator('main').getByText('Snow, thick and silent').first().waitFor();
});

await check('a system switched off asks for nothing', async ({ go, workspace, open, frame, page }) => {
  const chat = await lab.newChat('Switched off');
  await go(chat);
  await workspace();
  await open('bonds');
  await frame.locator('[data-action="system:toggle"][data-system="bonds"]').first().click();
  await page.waitForTimeout(1500);
  await lab.script(['Nothing stirs.']);
  await lab.send('I wait.', { chatId: chat });
  const { ours } = await told();
  assert.ok(ours, 'the World State is still asked for'); assert.ok(!/<Bonds_Update>/.test(ours));
  // On again: switches carry over to new chats.
  await frame.locator('[data-action="system:toggle"][data-system="bonds"]').first().click();
  await page.waitForTimeout(1500);
});

await check('a rival asks under the reply, and your answer reaches the server and the story', async ({ go, page, shot }) => {
  const chat = await lab.newChat('A rival');
  await lab.script(['She nods.', `Julius points at you.${hide({
    Rivals_Update: 'Julius Juukulius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time I will be faster." | Wants: to prove himself',
    Quests_Update: 'Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3',
    Body_Update: 'Thorax: critical | bleeding | run through',
  })}`, 'He bows.']);
  await lab.send('I look around.', { chatId: chat });
  await go(chat);
  await page.evaluate(watchNotices);
  // Lumiverse serves the pictures of a wound's notice, from the extension's own folder.
  const pictures = ['body-bleed-3', 'body-heart'].map(name => page.waitForResponse((response: any) => response.url().includes(name)));
  await lab.send('I greet him.', { chatId: chat });
  const rival = page.locator('.radiance-rival-notice'), quest = page.locator('.radiance-quest-notice');
  await rival.waitFor(); await quest.waitFor();
  assert.match(await rival.innerText(), /Julius Juukulius would like to become your rival/);
  await page.waitForFunction(() => (window as any).cameIn.length > 0);
  assert.deepEqual((await Promise.all(pictures)).map((response: any) => [response.status(), response.headers()['content-type']]), [[200, 'image/webp'], [200, 'image/webp']]);
  // Those of the lighter wounds are built too.
  const sample: string = (await pictures[0]!).url();
  assert.deepEqual(await page.evaluate((all: string[]) => Promise.all(all.map(async url => (await fetch(url)).status)), ['body-bleed-1', 'body-bleed-2', 'body-glow', 'body-ink'].map(name => sample.replace('body-bleed-3', name))), [200, 200, 200, 200]);
  await shot('rival');
  // As large as the chat's text.
  const size = (selector: string) => page.locator(selector).last().evaluate((node: Element) => getComputedStyle(node).fontSize);
  assert.equal(await size('.radiance-rival-notice p'), await size('[data-component="MessageContent"]'));
  await rival.getByRole('button', { name: 'Accept' }).click();
  await rival.waitFor({ state: 'detached' });
  assert.equal(await quest.count(), 1);
  await page.waitForTimeout(1500);
  await go(chat);
  await quest.waitFor();
  assert.equal(await rival.count(), 0, 'the answer was saved');
  assert.equal(await page.locator('.radiance-notices.is-new').count(), 0, 'nothing comes in when a chat is opened');
  await lab.send('I bow back.', { chatId: chat });
  assert.match((await told()).all, /Julius Juukulius/);
  await lab.deleteChat(chat);
});

await check('the newest wound beats until it is looked after, and no older one starts while a reply is written anew', async ({ go, page, workspace, open, frame }) => {
  const chat = await lab.newChat('A wound'), told = (line: string) => `It goes on.${hide({ Body_Update: line })}`;
  // Every message whose heart has beaten since it was last asked.
  const beats = (): Promise<string[]> => page.evaluate(() => { const w = window as any, out = [...w.beaten]; w.beaten.clear(); return out; });
  const said = async (text: string, line?: string) => { await lab.script([line ? told(line) : text]); await lab.send(text, { chatId: chat }); await page.waitForTimeout(1500); return (await lab.lastReply(chat)).id; };
  await go(chat);
  await page.evaluate(() => { const w = window as any; w.beaten = new Set(); setInterval(() => { for (const row of document.querySelectorAll('[data-message-id]')) for (const node of [row, ...row.querySelectorAll('*')]) if (node.shadowRoot?.querySelector('.is-beating > .radiance-body-notice')) w.beaten.add(row.getAttribute('data-message-id')); }, 16); });
  const first = await said('I fall.', 'Left forearm: severe | bleeding, fracture | broken');
  await beats(); await said('I walk on.'); await page.waitForTimeout(500);
  assert.deepEqual(await beats(), [first], 'after your message and a reply that says nothing of it');
  const second = await said('I am stabbed.', 'Thorax: critical | bleeding | run through');
  await beats(); await page.waitForTimeout(500);
  assert.deepEqual(await beats(), [second]);
  for (const again of ['swipe', 'regenerate'] as const) {
    await lab.script([{ text: told('Thorax: critical | bleeding | run through'), delayMs: 150 }]);
    await lab[again]({ chatId: chat }); await page.waitForTimeout(1500);
    assert.ok(!(await beats()).includes(first), `${again}: the older heart stays still`);
  }
  // The blood too: what these wounds took would keep the next heart going by itself.
  await said('She sews.', 'Blood: 5000/5000\nThorax: healthy\nLeft forearm: healthy');
  await beats(); await page.waitForTimeout(500);
  assert.deepEqual(await beats(), [], 'looked after');
  await lab.script([{ text: told('Blood: 5000/5000\nThorax: healthy\nLeft forearm: healthy'), delayMs: 150 }]);
  await lab.regenerate({ chatId: chat }); await page.waitForTimeout(1500);
  assert.deepEqual(await beats(), [], 'the reply that healed it, written anew');
  // Healed by hand, on the Body State page.
  const third = await said('I am cut.', 'Head: severe | bleeding | a deep cut');
  await beats(); await page.waitForTimeout(500);
  assert.deepEqual(await beats(), [third]);
  await workspace(); await open('body');
  await frame.locator('[data-action="body:select"][data-kind="regions"][data-id="head"]').first().dispatchEvent('click');
  await frame.locator('[data-action="body:area-edit"][data-id="head"]').first().click();
  await frame.locator('[data-action="body:area-healthy"]').click();
  await frame.locator('[data-action="body:area-save"]').click();
  await page.waitForTimeout(2000);
  await beats(); await page.waitForTimeout(500);
  assert.deepEqual(await beats(), [], 'healed by hand');
  await lab.deleteChat(chat);
});

await check('another chat closes the workspace', async ({ go, workspace, page }) => {
  const other = await lab.newChat('Another one');
  await go(story);
  await workspace();
  await page.evaluate((path: string) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, `/chat/${other}`);
  await page.locator('iframe[data-spindle-sandbox-frame]').waitFor({ state: 'detached' });
});

await check('a branch goes its own way', async () => {
  const messages = await lab.messages(story), at = messages.filter(m => !m.is_user)[1]!;
  const branch = await lab.branch(at.id, story);
  await lab.script(['In the branch, dawn.']);
  await lab.send('I stay at the table.', { chatId: branch.id });
  const { ours } = await told();
  assert.match(ours, /Copper Kettle/); assert.match(ours, /21:15/); assert.ok(!/21:31|Furious/.test(ours), 'nothing the later replies said');
  assert.match(ours, /Snow, thick and silent/, 'what was set by hand comes along, as upstream has it');
  await lab.script(['Still snowing.']);
  await lab.send('I listen.', { chatId: story });
  assert.match((await told()).ours, /Snow, thick and silent/, 'the first chat is as it was');
});

await check('a story goes on in a new chat, with what was tracked, and the old chat stays as it was', async ({ go, workspace, open, frame, page, shot }) => {
  const chat = await lab.newChat('Long story'), say = ['One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'];
  await lab.script(say.map((word, at) => `Mira says ${word.toLowerCase()}${hide({ World_Update: `Loc: The Copper Kettle, Harrow (cellar)\nClock: 1${at}:40\nWx: Fog`, ...(at === 0 ? { Inventory_Update: 'Item+: brass key (in the pocket)' } : {}) })}`));
  for (const word of say) await lab.send(word, { chatId: chat });
  // A voice on the last reply: a file that Lumiverse deletes with any chat whose messages name it.
  const form = new FormData(), wav = new Uint8Array(44 + 1600);
  wav.set(new TextEncoder().encode('RIFF'), 0); wav.set(new TextEncoder().encode('WAVEfmt '), 8); wav.set(new TextEncoder().encode('data'), 36);
  const header = new DataView(wav.buffer);
  for (const [at, value] of [[4, wav.length - 8], [16, 16], [24, 8000], [28, 16000], [40, 1600]] as const) header.setUint32(at, value, true);
  for (const [at, value] of [[20, 1], [22, 1], [32, 2], [34, 16]] as const) header.setUint16(at, value, true);
  form.append('audio', new File([wav], 'voice.wav', { type: 'audio/wav' }));
  const voice = await (await fetch(`${URL_BASE}/api/v1/audio`, { method: 'POST', headers: { cookie: lab.cookie, origin: URL_BASE }, body: form })).json() as { id: string };
  const played = async () => (await fetch(`${URL_BASE}/api/v1/audio/${voice.id}`, { headers: { cookie: lab.cookie, origin: URL_BASE } })).status;
  const spoken = (await lab.messages(chat)).at(-1)! as any;
  await lab.request('PUT', `/chats/${chat}/messages/${spoken.id}`, { extra: { ...spoken.extra, attachments: [{ type: 'audio', image_id: voice.id, mime_type: 'audio/wav' }] } });
  assert.equal(await played(), 200);
  // A preset bound to this chat, and a place where the history the model is sent begins.
  const preset = (await lab.request<{ value: string }>('GET', '/settings/activeLoomPresetId')).value;
  await lab.request('PUT', `/preset-profiles/chat/${chat}`, { preset_id: preset, block_states: {} });
  const anchor = (await lab.messages(chat)).at(-5)!;
  await lab.request('PATCH', `/chats/${chat}/metadata`, { context_history_anchor_message_id: anchor.id });
  const before = await lab.messages(chat), record = () => lab.request<any>('GET', `/chats/${chat}`), old = await record();
  const kept = (messages: any[]) => messages.map(({ is_user, name, content, send_date, swipes }) => ({ is_user, name, content, send_date, swipes }));

  // The whole page, but for where it says a value came from: in the new chat it stands in the records.
  const world = async () => {
    await frame.locator('main', { hasText: 'Copper Kettle' }).waitFor();
    await page.waitForTimeout(500);
    return (await frame.locator('main').innerText()).replace(/Set (?:by the story in message \d+|on this page)\.|Tracking this chat[^\n]*\./g, '(from)');
  };
  await go(chat);
  await workspace();
  await open('world');
  const was = await world();
  assert.match(was, /Copper Kettle/); assert.match(was, /Fog/);
  await frame.locator('[data-action="toolbar-more"]').first().click();
  await frame.locator('[data-action="next-chat"]').click();
  await frame.locator('#next-replies').selectOption('5');
  await shot('next-chat-dialog');
  // The last step before it opens fails: the new chat is taken away again, and the old one keeps its voice.
  const chats = async () => (await lab.request<any>('GET', `/chats/character-chats/${lab.seed.characterId}`)).length;
  const count = await chats();
  await page.route('**/api/v1/chats/*/metadata', (route: any) => route.fulfill({ status: 500, json: {} }));
  await frame.getByRole('button', { name: 'Start the new chat' }).click();
  await frame.getByText('The new chat could not be saved. This chat is as it was.').waitFor();
  assert.equal(await chats(), count);
  assert.equal(await played(), 200);
  assert.deepEqual(await lab.messages(chat), before);
  assert.deepEqual(await record(), old);
  await page.unroute('**/api/v1/chats/*/metadata');
  await frame.getByRole('button', { name: 'Start the new chat' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/chat/') && url.pathname !== `/chat/${chat}`);
  const next = new URL(page.url()).pathname.split('/').at(-1)!;
  await page.getByText('Your story goes on here. The old chat is still in your chat list.').waitFor();
  await page.locator('iframe[data-spindle-sandbox-frame]').waitFor({ state: 'detached' });
  await page.getByText('Mira says six.').first().waitFor();
  await shot('next-chat-open');

  const copied = await lab.messages(next), made = await lab.request<any>('GET', `/chats/${next}`);
  assert.deepEqual(kept(copied), kept(before.slice(-10)), 'the last five replies with what the player wrote before them, and no greeting');
  assert.match(made.name, / - Part 2$/);
  assert.equal(made.metadata.branched_from, chat);
  assert.equal(made.metadata.context_history_anchor_message_id, copied.at(-5)!.id);
  assert.deepEqual(made.metadata.chat_world_book_ids, old.metadata.chat_world_book_ids);
  assert.equal((await lab.request<any>('GET', `/preset-profiles/chat/${next}`)).preset_id, preset);
  assert.deepEqual(await lab.messages(chat), before);
  assert.deepEqual(await record(), old);

  await workspace();
  await open('world');
  assert.equal(await world(), was);
  await lab.script([`Mira goes on.${hide({ World_Update: 'Clock: 16:05' })}`]);
  const reply = await lab.send('Seven.', { chatId: next });
  assert.equal(reply.error, undefined);
  const { ours, all } = await told();
  assert.match(ours, /Copper Kettle/); assert.match(ours, /15:40/); assert.match(all, /brass key/);
  await frame.locator('main', { hasText: '16:05' }).waitFor();
  await lab.request('DELETE', `/preset-profiles/chat/${chat}`);
  await lab.request('DELETE', `/preset-profiles/chat/${next}`);
});

/** The extension's own client on a chat, to do what would take many clicks. */
async function client(chatId: string) {
  const page = await openPage(lab, chatId);
  while (!page.client.core) await Bun.sleep(100);
  return page;
}
const shipped = (key: string): string => holo.prompts.find(prompt => prompt.identifier === `radiance-within-holo-${key}`)!.content!.replaceAll('{{user}}', 'Kai').replaceAll('{{char}}', 'Mira').trim();

await check('a custom block has its macros filled, and the card\'s post-history instructions come right after the chat', async () => {
  const chat = await lab.newChat('Macros'), page = await client(chat), { core } = page.client, scope = core!.workspaceScope()!;
  // Custom blocks and their order carry over to new chats, so the usual ones are put back at the end.
  const blocks = async (custom: object[], order: string[]) => {
    const state = JSON.parse(core!.storage.getItem(scope)!);
    Object.assign(state.values, { 'blockStack.custom': custom, 'blockStack.order': order });
    core!.storage.setItem(scope, JSON.stringify(state));
    while (page.client.waiting()) await Bun.sleep(100);
  };
  const usual = ['world', 'inventory', 'quests', 'body', 'bonds'];
  await blocks([{ id: 'c1', label: 'Mood', tag: 'Mood', kind: 'text', content: 'Pick {{random::alpha::beta}} at {{time}} after {{lastMessage}} {{ open', enabled: true }], [...usual, 'c1']);
  const card = `/characters/${lab.seed.characterId}`, before = (await lab.request('GET', card)).post_history_instructions ?? '';
  await lab.request('PUT', card, { post_history_instructions: 'CARD-RULE: stay in the scene.' });
  try {
    await lab.script(['She nods.']);
    assert.equal((await lab.send('I wave.', { chatId: chat })).error, undefined);
    // A new chat has no world state yet, so told() cannot pick the instruction out.
    const { texts } = await told(), ours = texts.find(text => text.includes('<Mood>')) ?? '';
    // Lumiverse's own random and time, the port's last message, and the open brace as it was written.
    assert.match(ours, /Pick (alpha|beta) at \d{1,2}:\d\d[^\n]*? after I wave\. \{\{ open/);
    const at = (part: string) => texts.findIndex(text => text.includes(part));
    assert.ok(at('I wave.') < at('CARD-RULE') && at('CARD-RULE') < at(shipped('planning')), `history ${at('I wave.')}, card ${at('CARD-RULE')}, planning ${at(shipped('planning'))}`);
  } finally { await lab.request('PUT', card, { post_history_instructions: before }); await blocks([], usual); page.close(); }
  await lab.deleteChat(chat);
});

await check('no system prompts, a profile\'s own switches, and an older copy of the preset', async () => {
  const { data } = await lab.request('GET', '/presets?limit=200'), name = 'Radiance Within Holo Alpha 1';
  const id = data.find((preset: any) => preset.name === name).id, path = `/presets/${id}`, colors = 'radiance-within-holo-dialogueColor';
  const original = await lab.request('GET', path), chat = await lab.newChat('No system prompts');
  const save = async (patch: object) => lab.request('PUT', path, { ...patch, expected_cache_revision: (await lab.request('GET', path)).cache_revision });
  let page: Awaited<ReturnType<typeof client>> | undefined;
  try {
    // No system messages, and Dialogue Colors on in the preset but off in the profile of this chat.
    await save({
      prompts: { ...original.prompts, completionSettings: { ...original.prompts.completionSettings, useSystemPrompt: false } },
      prompt_order: original.prompt_order.map((block: any) => block.id === colors ? { ...block, enabled: true } : block),
    });
    await lab.request('PUT', `/preset-profiles/chat/${chat}`, { preset_id: id, block_states: { [colors]: false } });
    page = await client(chat);
    await lab.script(['She nods.']);
    await lab.send('I wave.', { chatId: chat });
    const { roles, all } = await told();
    assert.ok(all.includes('<Abilities_Update>'), 'the instruction is there');
    assert.deepEqual([...new Set(roles)].sort(), ['assistant', 'user']);
    assert.ok(!all.includes(shipped('dialogueColor')), 'the profile counts');
    assert.equal((await page.client.call('releaseStatus') as any).state, 'complete');

    // The post-history block as earlier versions left it: using the preset rewrites that block and nothing else.
    await lab.request('DELETE', `/preset-profiles/chat/${chat}`);
    await save({ prompts: original.prompts, prompt_order: original.prompt_order.map((block: any) => block.marker === 'post_history_instructions' ? { ...block, marker: 'jailbreak', isLocked: false } : block) });
    assert.equal((await page.client.call('useRelease', { name }) as any).state, 'selected');
    assert.deepEqual((await lab.request('GET', path)).prompt_order, original.prompt_order);
  } finally {
    await save({ prompts: original.prompts, prompt_order: original.prompt_order });
    page?.close();
  }
  await lab.deleteChat(chat);
});

await check('another preset, and nothing is added', async () => {
  const other = await lab.request('POST', '/presets', { name: `Plain ${Date.now()}`, provider: 'loom', engine: 'classic', parameters: {}, prompt_order: [{ id: 'h', name: 'Chat History', content: '', role: 'system', enabled: true, position: 'pre_history', depth: 0, marker: 'chat_history', isLocked: false, color: null, injectionTrigger: [], group: null }], prompts: {}, metadata: {} });
  await lab.script(['Plain.']);
  await lab.send('I wait.', { chatId: story, body: { preset_id: other.id, force_preset_id: true } });
  const { all, ours, texts } = await told();
  assert.equal(ours, ''); assert.ok(!/<Current_World_State>/.test(all));
  // Upstream leaves another preset's history alone: it may want the blocks.
  assert.ok(texts.includes((await lab.messages(story)).find(m => /World_Update/.test(m.content))!.content));
  await lab.request('DELETE', `/presets/${other.id}`);
});

await check('on a phone', async ({ go, workspace, open, shot }) => {
  await go(story);
  await shot('phone-chat');
  await workspace();
  await open('world').catch(() => {});
  await shot('phone-workspace');
// Not at a higher deviceScaleFactor: Chrome's emulation divides the size of any sandboxed frame by it (a real 2x screen does not).
}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

await browser.close();
lab.close();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
