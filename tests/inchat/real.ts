// The in-chat windows in a real Lumiverse, with the lab's fake model writing the story (see lab/lab.ts):
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun lab/lab.ts install . && bun tests/inchat/real.ts [screenshots]
//
// What only a real page can tell: how it draws hidden blocks while they stream in, where a bar stands, how the chat
// scrolls, and what its floating widgets, dock panels and drawer make of the windows.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab } from '../../lab/api.ts';
import { URL_BASE } from '../../lab/config.ts';
import { hidden, story } from './story.ts';

const { chromium } = await import(process.env.PLAYWRIGHT ?? '/opt/npm-tools/node_modules/playwright/index.mjs');
const shots = process.argv[2] ?? '/home/claude/shots/inchat/real', only = process.argv[3] ?? '';
await mkdir(shots, { recursive: true });
// The lab's persona is called Kai.
const lab = await connectLab(), told = story().map(message => ({ ...message, mes: message.mes.replaceAll('Ari', 'Kai') }));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const cookies = lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; });
const problems: string[] = [], FIRST = 'the preset, from the drawer';
let failed = 0;

async function visit(options: object) {
  const context = await browser.newContext(options);
  await context.addCookies(cookies);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error: Error) => problems.push(error.stack ?? error.message));
  page.on('console', (message: any) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) problems.push(message.text()); });
  return {
    page, context, pause: (ms = 300) => page.waitForTimeout(ms),
    shot: (name: string) => page.screenshot({ path: join(shots, `${name}.png`) }),
    async go(chatId: string) { await page.goto(`${URL_BASE}/chat/${chatId}`); await page.locator('[data-component="InputArea"] textarea').waitFor(); await page.locator('[data-component$="Message"]').first().waitFor(); await page.waitForTimeout(1500); },
    async say(text: string) { await page.locator('[data-component="InputArea"] textarea').fill(text); await page.locator('[data-component="InputArea"] button[title*="end" i][title*="message" i], [data-component="InputArea"] button[aria-label*="send" i]').first().click(); },
    async tab() { await page.locator('button[class*="_drawerTab_"]').click(); await page.locator('button[title="Radiance Within"]').click(); await page.locator('.tab [data-do="world"]').waitFor(); await page.waitForTimeout(500); },
    async extras(label: string) { await page.locator('button[title="Extras"], button[aria-label="Extras"]').first().click(); await page.getByText(label, { exact: true }).first().click(); },
    hud: page.locator('#radiance-hud-window:not(.is-docked)'), dock: page.locator('#radiance-hud-window.is-docked'), bars: page.locator('.radiance-cstate'),
  };
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Visit = Awaited<ReturnType<typeof visit>>;
async function check(name: string, run: (at: Visit) => Promise<unknown>, options: object = { viewport: { width: 1440, height: 900 } }) {
  // The first one makes sure of the preset, so it always runs.
  if (!name.includes(only) && name !== FIRST) return;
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
  await lab.script(told.filter((message, index) => index && !message.is_user).map(message => message.mes));
  for (const message of told) if (message.is_user) await lab.send(message.mes, { chatId });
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
    await page.getByText('The Radiance Within preset was added and selected.').waitFor();
  }
  await page.getByText('On in this chat').waitFor();
  await pause();
  await shot('drawer-on');
});
await check('bars and the window', async ({ go, page, shot, pause, extras, hud, bars }) => {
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
  await extras('World State');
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
const SECRET = 'Tomas sold the route';
const VARIANTS: Record<string, string> = {
  'own-line': `She smiles.\n\n<!--\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Kai\n</Notebook_Update>\n<Bonds_Update>\nMira.Trust: +1 (you listened)\n</Bonds_Update>\n-->`,
  'after-text': `She smiles. <!-- <Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Kai\n</Notebook_Update>\n\n<Travel_Log>\nNight: ${SECRET}\n\n</Travel_Log> -->\n\nThe rain goes on.`,
  'bare': `She smiles.\n\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Kai\n</Notebook_Update>`,
  'blocks': `She smiles.\n\n<Blocks>\n<Seeds_Update>\nPlanted: S1 | threat | ${SECRET}\n</Seeds_Update>\n</Blocks>`,
};
/** Looks at the chat in every frame, as it is painted, and keeps what should not have been readable. */
const watch = (page: any) => page.evaluate(() => {
  const w = window as any;
  w.leaks = new Set<string>(); w.frames = 0; w.watching = true;
  const look = () => {
    if (!w.watching) return;
    w.frames++;
    for (const node of document.querySelectorAll<HTMLElement>('[data-component="MessageContent"]')) { const text = node.innerText; if (/Truth\+|Hidden from|Planted:|Night:|sold the route|<!--|-->/.test(text)) w.leaks.add(text); }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});
const seen = (page: any): Promise<{ leaks: string[]; frames: number }> => page.evaluate(() => { const w = window as any; w.watching = false; return { leaks: [...w.leaks], frames: w.frames }; });
const lastText = (page: any): Promise<string> => page.locator('[data-component="MessageContent"]').last().innerText();
await check('stream: hidden blocks are never on the page', async ({ go, page, say, shot, pause }) => {
  const id = await lab.newChat('Streaming');
  await go(id);
  for (const [name, text] of Object.entries(VARIANTS)) {
    await lab.script([{ text, delayMs: 60, chunkSize: 5 }]);
    await watch(page);
    await say(`Go on, ${name}.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    await pause(700);
    await shot(`stream-${name}`);
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(700);
    const { leaks, frames } = await seen(page);
    assert.deepEqual(leaks, [], name);
    assert.ok(frames > 20);
    assert.match((await lastText(page)).trim(), /^She smiles\.(?:\s+The rain goes on\.)?$/, name);
  }
});
await check('stream: a reply that was cut off', async ({ go, page, say, shot, pause }) => {
  const id = await lab.newChat('Cut off');
  await go(id);
  for (const [name, text] of Object.entries(VARIANTS)) for (const mode of ['length', 'drop'] as const) {
    await lab.script([{ text, delayMs: 40, chunkSize: 5, cut: { at: text.indexOf(SECRET) + SECRET.length, mode } }]);
    await watch(page);
    await say(`Go on, ${name}, ${mode}.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(900);
    const { leaks } = await seen(page);
    assert.deepEqual(leaks, [], `${name} ${mode}`);
    assert.equal((await lastText(page)).trim(), 'She smiles.', `${name} ${mode}`);
  }
  // Stopped by hand: Lumiverse's event for that names no message.
  for (const [name, text] of Object.entries(VARIANTS)) {
    await lab.script([{ text: text.replace(SECRET, `${SECRET}. ${'And more of it. '.repeat(40)}`), delayMs: 40, chunkSize: 5 }]);
    await watch(page);
    await say(`Go on, ${name}, stop.`);
    await page.waitForFunction(() => document.querySelector('[data-message-streaming]'));
    await pause(1500);
    await lab.stop(undefined, id);
    await page.waitForFunction(() => !document.querySelector('[data-message-streaming]'));
    await pause(900);
    assert.deepEqual((await seen(page)).leaks, [], `${name} stopped`);
    assert.equal((await lastText(page)).trim(), 'She smiles.', `${name} stopped`);
  }
  await shot('cut-off');
  // And when the chat is opened again.
  await go(id);
  assert.doesNotMatch(await page.locator('[data-chat-scroll]').innerText(), /Truth\+|sold the route|<!--/);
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
await check('dock', async ({ go, tab, page, shot, pause, dock, hud }) => {
  await go(await theChat());
  await tab();
  await page.locator('.tab [data-do="dock"]').click();
  await dock.locator('.rp-tab').first().waitFor();
  await page.locator('.tab [data-side="left"]').click();
  await pause(800);
  await shot('dock-left');
  assert.equal(Math.round((await dock.boundingBox()).x), 0, 'on the side chosen here');
  // From the drawer the window opens beside it.
  await page.locator('.tab [data-do="world"]').click();
  await hud.locator('.rp-tab').first().waitFor();
  await pause();
  await shot('window-beside-drawer');
  const box = await hud.boundingBox(), drawer = await page.locator('[data-lumiverse-surface="viewport-drawer"]').boundingBox();
  assert.ok(box.x + box.width <= drawer.x + 1, 'not under the drawer');
  await hud.locator('.radiance-hud-close').click();
  await page.locator('.tab [data-side="right"]').click();
  await pause(800);
  await page.locator('button[class*="_drawerTab_"]').click();
  await pause(600);
  await shot('dock-right');
  await dock.locator('.radiance-hud-close').click();
  await pause();
  assert.equal(await dock.count(), 0);
});
await check('phone', async ({ go, tab, page, shot, pause, extras, hud, bars }) => {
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
