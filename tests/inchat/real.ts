// The in-chat windows in a real Lumiverse, with the lab's fake model writing the story (see lab/lab.ts):
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun lab/lab.ts install . && bun tests/inchat/real.ts [screenshots]
//
// What only a real page can tell: how it draws hidden blocks, while they stream in and in finished replies, where a bar
// stands, how the chat scrolls, what room there is beside it, and what its floating widgets and drawer make of the windows.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab } from '../../lab/api.ts';
import { CHROME, CHROME_ARGS, PLAYWRIGHT, SHOTS, URL_BASE } from '../../lab/config.ts';
import { mine } from '../scope/shard.ts';
import { hidden, story } from './story.ts';

const { chromium } = await import(PLAYWRIGHT);
const shots = process.argv[2] ?? join(SHOTS, 'inchat/real'), only = process.argv[3] ?? '';
await mkdir(shots, { recursive: true });
// The lab's persona is called Kai.
const lab = await connectLab(), told = story().map(message => ({ ...message, mes: message.mes.replaceAll('Ari', 'Kai') }));
const browser = await chromium.launch({ executablePath: CHROME, args: CHROME_ARGS });
const cookies = lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; });
const problems: string[] = [], FIRST = 'the preset, from the drawer';
let failed = 0;

async function visit(options: object) {
  const context = await browser.newContext(options);
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error: Error) => problems.push(error.stack ?? error.message));
  page.on('console', (message: any) => { if (message.type() === 'error' && !/Failed to load resource|frame-ancestors|navigate-to/.test(message.text())) problems.push(message.text()); });
  return {
    page, context, pause: (ms = 300) => page.waitForTimeout(ms),
    shot: (name: string) => page.screenshot({ path: join(shots, `${name}.png`) }),
    async go(chatId: string) { await page.goto(`${URL_BASE}/chat/${chatId}`); await page.locator('[data-component="InputArea"] textarea').waitFor(); await page.locator('[data-component$="Message"]').first().waitFor(); await page.waitForTimeout(1500); },
    async say(text: string) { await page.locator('[data-component="InputArea"] textarea').fill(text); await page.locator('[data-component="InputArea"] button[title*="end" i][title*="message" i], [data-component="InputArea"] button[aria-label*="send" i]').first().click(); },
    async tab() { await page.locator('button[class*="_drawerTab_"]').click(); await page.locator('button[title="Radiance Within"]').click(); await page.locator('.tab [data-do="world"]').waitFor(); await page.waitForTimeout(500); },
    async extras(label: string) { await page.locator('button[title="Extras"], button[aria-label="Extras"]').first().click(); await page.getByText(label, { exact: true }).first().click(); },
    world: () => page.locator('#radiance-within-hud-button').click(),
    edge: page.locator('#radiance-dock-tab'),
    /** What has the focus: its text, or its title. */
    focused: (): Promise<string> => page.evaluate(() => { let node = document.activeElement as HTMLElement | null; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement as HTMLElement; return node?.innerText?.trim() || node?.title || node?.tagName || ''; }),
    hud: page.locator('#radiance-hud-window:not(.is-docked)'), dock: page.locator('#radiance-hud-window.is-docked'), bars: page.locator('.radiance-cstate:not(.is-tab)'),
  };
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Visit = Awaited<ReturnType<typeof visit>>;
async function check(name: string, run: (at: Visit) => Promise<unknown>, options: object = { viewport: { width: 1440, height: 900 } }) {
  // The first one makes sure of the preset, so it always runs.
  if (name !== FIRST && (!name.includes(only) || !mine())) return;
  const at = await visit(options);
  problems.length = 0;
  try { await run(at); assert.deepEqual([...new Set(problems)], []); console.log(`ok    ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}
/** Every reply of the story, played through the API. */
async function play(chatId: string) {
  // Lumiverse closes a socket that has been silent for two minutes, so this one is new.
  const lab = await connectLab();
  await lab.script(told.filter((message, index) => index && !message.is_user).map(message => message.mes));
  for (const message of told) if (message.is_user) await lab.send(message.mes, { chatId });
  lab.close();
}

let kettle = '';
/** The chat with the whole story in it, played once. */
const theChat = async () => { if (!kettle) { kettle = await lab.newChat('In the Copper Kettle'); await play(kettle); } return kettle; };
await check(FIRST, async ({ go, tab, page, shot, pause }) => {
  await go(await lab.newChat('A new chat'));
  await tab();
  // Only the first run finds it off.
  if (await page.locator('.tab [data-do="preset"]').count()) {
    await shot('drawer-off');
    await page.locator('.tab [data-do="preset"]').click();
    await page.getByText(/Radiance Within is on: its preset (?:was added and|is) selected\./).first().waitFor();
  }
  await page.getByText('On in this chat').waitFor();
  await pause();
  await shot('drawer-on');
});
await check('bars and the window', async ({ go, page, shot, pause, world, hud, bars, focused }) => {
  await go(await theChat());
  await shot('chat');
  assert.ok(await bars.count() >= 1);
  assert.match(await bars.last().innerText(), /Bonds[\s\S]*you came back to her first/);
  await page.locator('[data-chat-scroll]').evaluate((list: HTMLElement) => { list.scrollTop = 0; });
  await pause(800);
  assert.equal(await bars.count(), 3);
  await shot('chat-top');
  await bars.first().locator('.radiance-cstate-head').click();
  await pause(800);
  await shot('chat-older-bar');
  assert.match(await bars.first().innerText(), /old friends/);
  await world();
  await hud.locator('.rp-tab').first().waitFor();
  await pause();
  await shot('window');
  assert.match(await hud.innerText(), /23:05/);
  const box = () => page.locator('div', { has: hud }).last().boundingBox();
  const before = await box(), title = await hud.locator('#radiance-hud-title').boundingBox();
  await page.mouse.move(title.x + 20, title.y + 10); await page.mouse.down(); await page.mouse.move(title.x - 100, title.y + 30, { steps: 5 }); await page.mouse.up();
  await pause();
  const after = await box();
  assert.ok(Math.abs(after.x - before.x + 120) < 3, 'the header moves it');
  await page.keyboard.press('Escape');
  assert.equal(await hud.count(), 0);
  assert.equal(await focused(), 'World State', 'the focus is back on its button');
});
await check('Quick access', async ({ go, page, shot, pause, focused }) => {
  await go(await theChat());
  await page.locator('#radiance-within-quick-button').click();
  await pause();
  await shot('quick-menu');
  const last = page.locator('.radiance-quick-item').last();
  assert.equal((await last.innerText()).trim(), 'Open the whole workspace');
  const box = await last.boundingBox();
  assert.ok(await page.evaluate(([x, y]: number[]) => { let node = document.elementFromPoint(x!, y!); while (node?.shadowRoot) { const inner = node.shadowRoot.elementFromPoint(x!, y!); if (!inner || inner === node) break; node = inner; } return !!node?.closest('.radiance-quick-item'); }, [box.x + 20, box.y + box.height / 2]), 'nothing lies over it');
  assert.equal(await focused(), 'Abilities');
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'Quick access: Radiance Within systems');
});

// ----------------------------------------------------------- while a reply comes in --
/** A finished reply whose bar is taller than the screen: the reply's end stays where it was read. */
const TALL = `${'She talks about the winter, and the road, and the men who came down it. '.repeat(10)}\n\nThen she is quiet. This is the last line.\n\n${hidden({ World_Update: ['Mira', 'Tomas', 'Bram', 'Hale', 'Petra'].flatMap(name => [`${name}.Mood: Tired of waiting`, `${name}.Opinion: Somebody who listens, for once`]), Bonds_Update: ['Mira', 'Tomas', 'Bram', 'Hale', 'Petra'].map(name => `${name}.Known: Affection 30, Trust 40 (from the road)`) })}`;
async function tall({ go, page, say, shot, pause, bars }: Visit, name: string) {
  const id = await lab.newChat(name);
  await go(id);
  await lab.script([{ text: TALL, delayMs: 30, chunkSize: 40 }]);
  await say('I listen.');
  await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
  await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
  await pause(3000);
  await shot(name.replaceAll(' ', '-'));
  const line = await page.getByText('This is the last line.').boundingBox(), area = await page.locator('[data-chat-scroll]').boundingBox(), bar = await bars.last().boundingBox();
  assert.ok(bar.height > area.height * .7, `a tall bar: ${bar.height}`);
  assert.ok(line.y > area.y && line.y < area.y + area.height * .55, `the end of the reply is in view: ${JSON.stringify(line)}`);
  // The next reply is followed again.
  await lab.script([{ text: 'She nods. Next one.', delayMs: 30, chunkSize: 5 }]);
  await say('And then?');
  await page.getByText('Next one.').waitFor();
  await pause(1500);
  const next = await page.getByText('Next one.').boundingBox();
  assert.ok(next.y > area.y && next.y < area.y + area.height, 'the next reply is in view');
}
await check('the chat goes on being followed', async ({ go, page, say, pause }) => {
  // Short replies, each with a bar that opens under it and closes with the next one.
  const id = await lab.newChat('Followed');
  await go(id);
  for (let n = 0; n < 7; n++) {
    await lab.script([{ text: `She nods, ${n}.\n\n${hidden({ Bonds_Update: [`Mira.Trust: +1 (you stayed, ${n})`] })}`, delayMs: 25, chunkSize: 6 }]);
    await say(`I stay, ${n}.`);
    await page.getByText(`She nods, ${n}.`).waitFor();
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(1800);
    assert.ok(await page.locator('[data-chat-scroll]').evaluate((list: HTMLElement) => list.scrollHeight - list.scrollTop - list.clientHeight) < 40, `at the end after reply ${n}`);
  }
});

// --------------------------------------------------------------- hidden blocks --
const SECRET = 'Tomas sold the route';
const NOTE = `<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Kai\n</Notebook_Update>`;
/** What a reply can hold, and what of it is for the player. */
const VARIANTS: Record<string, [text: string, shown: RegExp]> = {
  'own-line': [`She smiles.\n\n<!--\n${NOTE}\n<Bonds_Update>\nMira.Trust: +1 (you listened)\n</Bonds_Update>\n-->`, /^She smiles\.$/],
  'after-text': [`She smiles. <!-- ${NOTE}\n\n<Travel_Log>\nNight: ${SECRET}\n\n</Travel_Log> -->\n\nThe rain goes on.`, /^She smiles\.\s+The rain goes on\.$/],
  'bare': [`She smiles.\n\n${NOTE}`, /^She smiles\.$/],
  'middle': [`She smiles.\n\n${NOTE}\n\nThe rain goes on.`, /^She smiles\.\s+The rain goes on\.$/],
  'unlisted': [`She smiles.\n\n<Weather_Update>\nNight: ${SECRET}\n</Weather_Update>\n\nThe rain goes on.`, /^She smiles\.\s+The rain goes on\.$/],
  'blocks': [`She smiles.\n\n<Blocks>\n<Seeds_Update>\nPlanted: S1 | threat | ${SECRET}\n</Seeds_Update>\n<Quest_Log>\nFind the cat 0/1\n</Quest_Log>\n</Blocks>`, /^She smiles\.\s+Find the cat 0\/1$/],
  'list': [`She smiles.\n\n<Seeds_Update>\n1. Planted: ${SECRET}\n2. Planted: ${SECRET}\n\n---\n\n- Hidden from: {{user}}\n</Seeds_Update>`, /^She smiles\.$/],
  // For the reader, as in upstream: a card's own panels, a one-turn update, and a sentence about comments.
  'card': ['She smiles.\n\n<CYOA>\nGo left\nGo right\n</CYOA>\n\n<Character_Sheet>\nName: Kai the bold\n</Character_Sheet>', /^She smiles\.\s+Go left\s+Go right\s+Name: Kai the bold$/],
  'one-turn': ['She smiles.\n\n<Blocks>\n<World_Update>\n[{"place":"Inn"}]\n</World_Update>\n</Blocks>', /^She smiles\.\s+\[\{"place":"Inn"\}\]$/],
  'words': ['She types <!-- to open a comment.', /^She types <!-- to open a comment\.$/],
};
const HIDING = Object.entries(VARIANTS).filter(([, [text]]) => text.includes(SECRET));
/** Up to the middle of the secret, and up to its end. */
const cuts = (text: string) => [text.indexOf(SECRET) + SECRET.length, text.indexOf(SECRET) + 5].map(end => text.slice(0, end));
/** Looks at the chat before and after each frame is painted, from the page's first moment on, and keeps what should not have been readable. */
const watched = (page: any) => page.addInitScript(() => {
  const w = window as any;
  w.leaks = new Set<string>(); w.frames = 0;
  const painted = new MessageChannel(), next = () => requestAnimationFrame(() => { w.frames++; look(); painted.port2.postMessage(0); });
  painted.port1.onmessage = () => { look(); next(); };
  const look = () => {
    for (const node of document.querySelectorAll<HTMLElement>('[data-component="MessageContent"]')) { const text = node.innerText; if (/Truth|Hidden from|Planted:|Night:|Tomas|processing this|-->|<(?:!-?|[A-Za-z]\w*)$/.test(text)) w.leaks.add(text); }
  };
  next();
});
const seen = (page: any): Promise<{ leaks: string[]; frames: number }> => page.evaluate(() => { const w = window as any, now = { leaks: [...w.leaks], frames: w.frames }; w.leaks.clear(); w.frames = 0; return now; });
async function clean(page: any, name: string) { const { leaks, frames } = await seen(page); assert.deepEqual(leaks, [], name); assert.ok(frames > 5, `${name}: ${frames} frames`); }
/** What can be read in one message, with what stands in a block's anchor. Null while it is not on the page. */
const read = (page: any, id: string): Promise<string | null> => page.evaluate((id: string) => {
  const area = document.querySelector<HTMLElement>(`[data-message-id="${id}"] [data-component="MessageContent"]`), anchor = area?.querySelector<HTMLElement>('[data-spindle-tag-display]')?.shadowRoot;
  return area ? `${area.innerText}\n${[...anchor?.childNodes ?? []].filter(node => node.nodeName !== 'STYLE').map(node => node.textContent).join('')}`.trim() : null;
}, id);
const stored = (chatId: string, content: string, is_user = false): Promise<{ id: string }> => lab.request('POST', `/chats/${chatId}/messages`, { is_user, name: is_user ? 'Kai' : 'Mira', content });
const lastText = (page: any): Promise<string> => page.locator('[data-component="MessageContent"]').last().innerText();

for (const style of ['minimal', 'bubble', 'immersive']) await check(`finished replies hide their blocks: ${style}`, async ({ page, go, shot, pause }) => {
  // Whole and cut off, at the end, in the middle and far up in the chat, as they are stored.
  const id = await lab.newChat(`Finished, ${style}`), replies: [id: string, name: string, shown: RegExp][] = [];
  for (const [name, [text, shown]] of Object.entries(VARIANTS)) for (const [n, part] of [text, ...text.includes(SECRET) ? cuts(text) : []].entries()) {
    await stored(id, `Go on, ${name}.`, true);
    replies.push([(await stored(id, part)).id, `${name}, ${n ? `cut ${n}` : 'whole'}`, n ? /^She smiles\.$/ : shown]);
  }
  for (let n = 0; n < 40; n++) await stored(id, `${'The rain goes on. '.repeat(20)}`, n % 2 === 0);
  await lab.request('PUT', '/settings/chatDisplayMode', { value: style });
  try {
    await watched(page);
    await go(id);
    await clean(page, 'opened');
    const list = page.locator('[data-chat-scroll]'), found = new Map<string, string>();
    const look = async () => { for (const [message] of replies) { const text = await read(page, message); if (text !== null) found.set(message, text); } };
    for (let n = 0; n < 80 && (await list.evaluate((node: HTMLElement) => node.scrollTop)) > 0; n++) { await list.evaluate((node: HTMLElement) => { node.scrollTop -= 450; }); await pause(70); await look(); }
    await shot(`finished-${style}`);
    await clean(page, 'scrolled up');
    for (const [message, name, shown] of replies) assert.match(found.get(message) ?? 'It was never on the page.', shown, name);
    await page.reload();
    await page.locator('[data-component$="Message"]').first().waitFor();
    await pause(1500);
    await clean(page, 'loaded again');
    // The look itself works: the same words, on the page where they may be read.
    await page.locator('[data-component="MessageContent"]').last().evaluate((node: HTMLElement) => { const line = document.createElement('p'); line.textContent = 'Truth+: T1'; node.append(line); });
    await pause(100);
    assert.equal((await seen(page)).leaks.length, 1);
  } finally { await lab.request('PUT', '/settings/chatDisplayMode', { value: 'minimal' }); }
});
await check('other versions, an edit, another chat', async ({ page, go, shot, pause }) => {
  const id = await lab.newChat('Versions'), other = await lab.newChat('Cut at the end');
  await stored(id, 'I wait.', true);
  const reply = await stored(id, 'She waits.'), texts = HIDING.flatMap(([, [text]]) => [text, cuts(text)[0]!]);
  for (const content of texts) await lab.request('POST', `/chats/${id}/messages/${reply.id}/swipe`, { content });
  await stored(other, cuts(VARIANTS.bare![0])[0]!);
  await watched(page);
  await go(id);
  for (let n = 0; n < texts.length; n++) {
    await lab.swipeTo(reply.id, 'left', id);
    await pause(250);
    assert.match((await read(page, reply.id))!, /^She (?:smiles|waits)\./);
  }
  await clean(page, 'other versions');
  // The editor shows everything, and what is saved from it is hidden at once.
  const row = page.locator('[data-component$="Message"]').last();
  await row.hover();
  await row.locator('button[title*="Edit" i], button[aria-label*="Edit" i]').first().click();
  await row.locator('textarea').first().fill(cuts(VARIANTS.bare![0])[0]!);
  assert.match(await row.locator('textarea').first().inputValue(), /<Notebook_Update>\nTruth\+: T1 Tomas/);
  await shot('editing');
  await row.locator('button', { hasText: /save/i }).first().click();
  await pause(900);
  assert.equal(await read(page, reply.id), 'She smiles.');
  await clean(page, 'an edit');
  for (const chat of [other, id, other]) { await page.evaluate((path: string) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')); }, `/chat/${chat}`); await pause(1200); }
  await clean(page, 'another chat');
});
await check('stream: hidden blocks are never on the page', async ({ go, page, say, shot, pause }) => {
  const id = await lab.newChat('Streaming');
  await watched(page);
  await go(id);
  // Slowly and in small pieces, then fast, on a machine that cannot keep up.
  const slow = await page.context().newCDPSession(page);
  for (const chunkSize of [5, 40]) for (const [name, [text, shown]] of Object.entries(VARIANTS)) {
    await slow.send('Emulation.setCPUThrottlingRate', { rate: chunkSize === 5 ? 1 : 4 });
    await lab.script([{ text, delayMs: chunkSize === 5 ? 35 : 60, chunkSize }]);
    await say(`Go on, ${name}.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    if (chunkSize === 5) { await pause(500); await shot(`stream-${name}`); }
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(600);
    await clean(page, name);
    assert.match((await read(page, (await lab.lastReply(id)).id))!, shown, name);
  }
});
await check('stream: a reply that was cut off', async ({ go, page, say, shot, pause }) => {
  const id = await lab.newChat('Cut off');
  await watched(page);
  await go(id);
  for (const [name, [text]] of HIDING) for (const mode of ['length', 'drop'] as const) {
    await lab.script([{ text, delayMs: 40, chunkSize: 5, cut: { at: text.indexOf(SECRET) + SECRET.length, mode } }]);
    await say(`Go on, ${name}, ${mode}.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(900);
    await clean(page, `${name} ${mode}`);
    assert.equal((await lastText(page)).trim(), 'She smiles.', `${name} ${mode}`);
  }
  // Stopped by hand: Lumiverse's event for that names no message.
  for (const [name, [text]] of HIDING) {
    await lab.script([{ text: text.replace(SECRET, `${SECRET}. ${'And more of it. '.repeat(40)}`), delayMs: 40, chunkSize: 5 }]);
    await say(`Go on, ${name}, stop.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    await pause(1500);
    await lab.stop(undefined, id);
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(900);
    await clean(page, `${name} stopped`);
    assert.equal((await lastText(page)).trim(), 'She smiles.', `${name} stopped`);
  }
  await shot('cut-off');
});
await check('stream: a finished reply and its bar', async ({ go, page, say, shot, pause, bars }) => {
  const id = await lab.newChat('The bar comes');
  await play(id);
  await go(id);
  const long = `${'She talks about the winter, and the road, and the men who came down it. '.repeat(14)}\n\nThen she is quiet. This is the last line.\n\n${hidden({ World_Update: ['Mira.Mood: Spent'], Bonds_Update: ['Mira.Trust: +1 (you listened)', 'Tomas.Trust: +1 (you asked about him)'] })}`;
  await lab.script([{ text: long, delayMs: 30, chunkSize: 24 }]);
  await say('I listen.');
  await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
  await pause(500);
  assert.match(await lastText(page), /talks about/);
  await shot('stream-no-bar');
  await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
  await pause(2500);
  await shot('stream-finished');
  assert.match(await bars.last().innerText(), /you listened/);
  const line = await page.getByText('This is the last line.').boundingBox(), area = await page.locator('[data-chat-scroll]').boundingBox();
  assert.ok(line && line.y > area.y && line.y < area.y + area.height * .8, `the end of the reply is in view: ${JSON.stringify(line)}`);
});
await check('stream: a tall bar', at => tall(at, 'tall bar'));
await check('stream: a tall bar on a phone', at => tall(at, 'phone tall bar'), PHONE);
await check('Dialogue Colors', async ({ go, page, shot, pause }) => {
  // One bare quotation by a card with a color of its own, chosen on the page that upstream has for it.
  const id = await lab.newChat('Colors');
  await stored(id, 'I look back.', true);
  const said = await stored(id, '“Don’t wait for me.”');
  await stored(id, 'I nod.', true);
  const told = await stored(id, '"Go," she says.');
  await go(id);
  const color = (id: string) => page.evaluate((id: string) => getComputedStyle(document.querySelector(`[data-message-id="${id}"] [data-component="MessageContent"] [class*="proseDialogue"]`)!).color, id);
  const before = await color(said.id);
  await page.locator('#radiance-within-hud-button').click();
  await page.locator('#radiance-hud-window .radiance-hud-page').click();
  const frame = page.frameLocator('iframe[title="Radiance Within workspace"]');
  await frame.locator('[data-nav="preset"]').first().click();
  await frame.locator('[data-nav="addons"]').first().click();
  await pause(400);
  const on = frame.locator('.sys-row [role="switch"]').first();
  if (await on.getAttribute('aria-checked') === 'false') await on.click();
  await frame.getByText('Add character', { exact: false }).first().click();
  await frame.locator('[name="color-name"]').fill('Mira');
  await frame.locator('[name="color-card"]').check();
  await frame.locator('[name="color-value"]').fill('#12ab9f');
  await frame.locator('[data-action="colors:save"]').click();
  await pause(700);
  await shot('colors-page');
  await page.locator('#radiance-within-dialog > header .menu_button').click();
  await pause(500);
  await shot('colors');
  assert.equal(await color(said.id), 'rgb(18, 171, 159)');
  assert.equal(await color(told.id), before, 'a reply with a narrator is left alone');
});
await check('in the bubble style', async ({ go, page, shot, pause, bars }) => {
  await lab.request('PUT', '/settings/chatDisplayMode', { value: 'bubble' });
  try {
    await go(await theChat());
    await page.locator('[data-component="BubbleMessage"]').first().waitFor();
    await shot('bubbles');
    assert.match(await bars.last().innerText(), /you came back to her first/);
    // Under the reply, and as wide as it.
    const bar = await bars.last().boundingBox(), card = await page.locator('[data-component="BubbleMessage"]').last().boundingBox();
    assert.ok(bar.y >= card.y + card.height && Math.abs(bar.width - card.width) < 4, JSON.stringify([bar, card]));
    // Changed while the chat is open: the message is drawn anew, and the bar still comes after it.
    await lab.request('PUT', '/settings/chatDisplayMode', { value: 'minimal' });
    await pause(1500);
    const again = await bars.last().boundingBox(), row = await page.locator('[data-component$="Message"]').last().boundingBox();
    assert.ok(again.y >= row.y + row.height - 1, JSON.stringify([again, row]));
  } finally { await lab.request('PUT', '/settings/chatDisplayMode', { value: 'minimal' }); }
});
await check('Character State in the window', async ({ go, page, shot, pause, world, hud, bars }) => {
  const id = await lab.newChat('In the window');
  await play(id);
  await go(id);
  const frame = page.frameLocator('iframe[title="Radiance Within workspace"]'), text = () => hud.locator('[data-rw-panel="people"]').innerText();
  // Chosen on the page of the workspace that upstream has for it.
  const choose = async (place: string, background?: boolean) => {
    if (!await hud.count()) await world();
    await hud.locator('.radiance-hud-page').click();
    await frame.locator('[data-nav="blocks"]').first().click();
    await frame.locator(`[data-action="dock:people"][data-place="${place}"]`).click();
    if (background !== undefined) {
      await frame.locator('[data-nav="world"]').first().click();
      const toggle = frame.locator('[data-action="dock:toggle"]');
      await toggle.waitFor();
      if (await toggle.getAttribute('aria-checked') !== String(background)) await toggle.click();
    }
    await pause(500);
    await page.locator('#radiance-within-dialog > header .menu_button').click();
    await pause(500);
  };
  const turn = (trust: string) => ({ text: `${'She waits, and the rain goes on. '.repeat(12)}\n\n${hidden({ Bonds_Update: [`Mira.Trust: ${trust}`] })}`, delayMs: 60, chunkSize: 6 });
  await choose('window');
  try {
    assert.equal(await bars.count(), 0);
    await world();
    await hud.locator('[data-rw-tab="people"]').click();
    assert.match(await text(), /you came back to her first/);
    await shot('window-people');
    // Each reply is shown when it is finished. Until then, the one before it: Lumiverse empties a reply before it writes it anew.
    const written = async (now: RegExp, then: RegExp, what: string, says = /^Live$/i) => {
      await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
      for (let n = 0; n < 4; n++) {
        await pause(200);
        const [sign, shown] = [await hud.locator('.radiance-hud-where').innerText(), await text()];
        assert.ok(says.test(sign) && now.test(shown), `${what}, while it is written: ${sign}\n${shown}`);
      }
      await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
      await pause(1200);
      const shown = await text();
      assert.ok(then.test(shown), `${what}, finished: ${shown}`);
      assert.equal(await bars.count(), 0, what);
    };
    await lab.script([turn('+1 (you listened)')]);
    // The window lies over the send button.
    void lab.send('I listen.', { chatId: id }).catch(() => {});
    await written(/came back to her first/, /you listened/, 'a new reply');
    await lab.script([turn('-1 (you looked away)')]);
    void lab.regenerate({ chatId: id }).catch(() => {});
    await written(/came back to her first/, /you looked away/, 'written anew');
    await lab.deleteMessage((await lab.lastReply(id)).id, id);
    await pause(1000);
    assert.match(await text(), /came back to her first/, 'deleted');
    // "Open in the Background" too: the window says that it holds what the reply was told.
    await choose('window', true);
    await world();
    await hud.locator('[data-rw-tab="people"]').click();
    await lab.script([turn('+1 (you came closer)')]);
    void lab.send('I come closer.', { chatId: id }).catch(() => {});
    await written(/came back to her first/, /you came closer/, 'in the background', /Reply in progress/i);
    await lab.script([turn('-1 (you turned away)')]);
    void lab.regenerate({ chatId: id }).catch(() => {});
    await written(/came back to her first/, /you turned away/, 'written anew, in the background', /Reply in progress/i);
  } finally { await choose('reply', false); }
  assert.ok(await bars.count() >= 1);
});
await check('stream: the bar of the reply before closes with the first word of the next', async ({ go, page, shot, pause, bars }) => {
  const id = await lab.newChat('The bar stays');
  await play(id);
  await go(id);
  await pause();
  const last = async () => { await page.locator('[data-chat-scroll]').evaluate((list: HTMLElement) => { list.scrollTop = list.scrollHeight; }); await pause(300); return bars.last().innerText(); };
  assert.match(await last(), /you came back to her first/);
  // Nothing was sent, so the finished reply is the last message the extension knows. Upstream's chat has the new one with
  // its first words: the reply before is then not the newest, and its bar stands closed.
  await lab.script([{ text: `${'She sews, and says nothing. '.repeat(30)}\n\n${hidden({ Bonds_Update: ['Mira.Trust: +1 (you held still)'] })}`, delayMs: 60, chunkSize: 6 }]);
  void lab.generate({ chatId: id }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
  await pause(1000);
  assert.equal(await last(), 'Character State');
  await shot('stream-bar-before');
  // The same on a page that is loaded meanwhile.
  await page.reload();
  await page.locator('[data-component$="Message"]').first().waitFor();
  await pause(1500);
  assert.equal(await last(), 'Character State');
  assert.ok(await page.evaluate(() => !!document.querySelector('[data-message-streaming]')), 'still being written');
  await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
  await pause(1500);
  assert.match(await last(), /you held still/);
});
await check('dock', async ({ go, tab, page, shot, pause, dock, edge, hud, world }) => {
  const chat = await theChat(), width = (value: string) => lab.request('PUT', '/settings/chatWidthMode', { value });
  await go(chat);
  // Switched on where upstream has it, on the World State page of the workspace.
  await page.locator('#radiance-within-hud-button').click();
  await hud.locator('.radiance-hud-page').click();
  const frame = page.frameLocator('iframe[title="Radiance Within workspace"]'), toggle = frame.locator('[data-action="dock:toggle"]');
  await toggle.waitFor();
  if (await toggle.getAttribute('aria-checked') === 'false') await toggle.click();
  const note = () => frame.locator('.dock-note').allInnerTexts();
  try {
    // The dock and what the workspace says of the room, with the workspace over both.
    for (const [mode, side, screen, room] of [['full', 'right', 1440, 'none'], ['comfortable', 'right', 1440, 'tab'], ['comfortable', 'left', 1440, 'panel'], ['compact', 'right', 1440, 'panel'], ['comfortable', 'right', 1920, 'panel']] as const) {
      await width(mode);
      await page.setViewportSize({ width: screen, height: 900 });
      // The page reads the room anew when it is drawn, as upstream's does.
      for (const choice of [side === 'left' ? 'right' : 'left', side]) { await frame.locator(`[data-action="dock:side"][data-side="${choice}"]`).click(); await pause(500); }
      const said = await note(), at = `${mode} ${side} ${screen}`;
      assert.equal(await dock.count(), room === 'panel' ? 1 : 0, at);
      assert.equal(await edge.count(), room === 'tab' ? 1 : 0, at);
      assert.equal(said.length, room === 'panel' ? 0 : 1, `${at}: ${said}`);
      if (room !== 'panel') assert.match(said[0]!, room === 'none' ? /There is no room beside your chat/ : /There is too little room beside your chat/, at);
    }
    await page.locator('#radiance-within-dialog > header .menu_button').click();
    await pause(600);
    await shot('dock-right');
    const column = await page.locator('[data-lumiverse-surface="chat-column-inner"]').boundingBox(), stands = await dock.boundingBox();
    assert.ok(stands.x >= column.x + column.width && stands.x + stands.width <= 1920 - 48, `beside the chat, and clear of Lumiverse’s handles: ${JSON.stringify(stands)}`);
    // From the drawer the window opens beside it.
    await tab();
    await page.locator('.tab [data-do="world"]').click();
    await hud.locator('.rp-tab').first().waitFor();
    await pause();
    await shot('window-beside-drawer');
    const large = await hud.boundingBox(), drawer = await page.locator('[data-lumiverse-surface="viewport-drawer"]').boundingBox();
    assert.ok(large.x + large.width <= drawer.x + 1, 'not under the drawer');
    await hud.locator('.radiance-hud-close').click();
    await page.locator('button[class*="_drawerTab_"]').click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await pause(600);
    await shot('dock-tab');
    // Lumiverse's heads of other chats that are being written can float over it.
    await edge.evaluate((node: HTMLElement) => node.click());
    await hud.locator('.rp-tab').first().waitFor();
    assert.equal(await edge.count(), 0);
    await hud.locator('.radiance-hud-page').click();
    await toggle.click();
    await pause(500);
    await page.locator('#radiance-within-dialog > header .menu_button').click();
    await pause(500);
    assert.deepEqual([await dock.count(), await edge.count()], [0, 0]);
  } finally { await width('full'); }
  void world;
});
await check('phone', async ({ go, tab, page, shot, pause, extras, hud, bars, focused }) => {
  await go(await theChat());
  await shot('phone-chat');
  await bars.last().scrollIntoViewIfNeeded();
  await shot('phone-bar');
  await extras('World State');
  await hud.locator('.rp-tab').first().waitFor();
  await pause(500);
  await shot('phone-window');
  // It scrolls under a finger.
  const host = () => hud.evaluate((node: Element) => ((node.getRootNode() as ShadowRoot).host as HTMLElement).scrollTop);
  const client = await page.context().newCDPSession(page);
  const touch = (type: string, y?: number) => client.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
  await touch('touchStart', 700);
  for (let y = 690; y > 300; y -= 20) { await touch('touchMove', y); await pause(16); }
  await touch('touchEnd');
  await pause();
  assert.ok(await host() > 200);
  await hud.locator('.radiance-hud-close').tap();
  assert.equal(await focused(), 'Extras', 'the focus goes to what is still there');
  // The keyboard is up when the menu is asked for, and goes away as it opens: only the height changes, and the menu stays over the message box.
  const { width, height } = page.viewportSize()!;
  await page.locator('[data-component="InputArea"] textarea').tap();
  await page.setViewportSize({ width, height: height - 280 });
  await pause();
  await extras('Quick access: Radiance Within systems');
  await page.locator('.radiance-quick-item').first().waitFor();
  await shot('phone-quick-menu');
  for (const high of [height, height - 280, height]) {
    await page.setViewportSize({ width, height: high });
    await pause(400);
    const [menu, form] = [await page.locator('#radiance-quick-menu').boundingBox(), await page.locator('[data-component="InputArea"]').boundingBox()];
    assert.ok(menu && form && menu.y + menu.height <= form.y + 1 && form.y - menu.y - menu.height < 20, `at ${high}: ${JSON.stringify([menu, form])}`);
  }
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'Extras');
  await tab();
  await shot('phone-drawer');
  await page.locator('.tab [data-do="world"]').tap();
  await hud.locator('.rp-tab').first().waitFor();
  await pause(500);
  await shot('phone-popup');
  assert.ok(await page.evaluate(() => { const node = document.elementFromPoint(195, 300); return !!node?.shadowRoot || !node?.closest('[data-lumiverse-surface="viewport-drawer"]'); }), 'over the drawer');
}, PHONE);
await browser.close();
lab.close();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
