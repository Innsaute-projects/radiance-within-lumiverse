// Opens every page of the workspace in a real Chrome, inside a copy of Lumiverse's modal and sandbox frame.
//
//   bun tests/workspace/browser.ts [folder for screenshots]
//
// Not part of `bun test`: it needs Chrome and playwright (CHROME and PLAYWRIGHT say where).
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { realCore, serve } from './harness';

const { chromium } = await import(process.env.PLAYWRIGHT ?? '/opt/npm-tools/node_modules/playwright/index.mjs');
const shots = process.argv[2] ?? '/home/claude/shots/workspace';
await mkdir(shots, { recursive: true });
/** ONLY=phone runs the checks with that word in their name. */
const only = process.env.ONLY ?? '';
const PAGES = ['preset', 'addons', 'writing', 'blocks', 'world', 'inventory', 'bonds', 'abilities', 'quests', 'body', 'family', 'layout', 'reputation', 'rivals',
  'relationships', 'notebook', 'settings'];

const site = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const problems: string[] = [];
let failed = 0;

async function visit(size = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport: size, acceptDownloads: true });
  const page = await context.newPage();
  // CSP violations are console errors too. Two directives of Lumiverse's own policy are unknown to Chrome in a meta element.
  page.on('console', (message: any) => { if (message.type() === 'error' && !/Unrecognized Content-Security-Policy directive|directive 'frame-ancestors' is ignored/.test(message.text())) problems.push(message.text()); });
  page.on('pageerror', (error: Error) => problems.push(`${error.message}\n${error.stack}`));
  await page.goto(site.url);
  await page.waitForFunction(() => 'lab' in window);
  const frame = page.frameLocator('iframe');
  return { page, frame, context,
    async open(at?: string) {
      await page.evaluate((id: string | undefined) => { document.getElementById('opener')!.focus(); window.lab.open(id); }, at);
      await frame.locator('.app-shell').waitFor();
    },
    async go(id: string) {
      if (await frame.locator(`.nav-link[data-nav="${id}"]`).count() === 0) await frame.locator(`.rail-button[data-nav="${id === 'settings' ? 'settings' : ['preset', 'addons', 'writing'].includes(id) ? 'preset' : 'blocks'}"]`).click();
      await frame.locator(`.nav-link[data-nav="${id}"]`).click();
      await frame.locator(`body[data-view="${id}"]`).waitFor({ state: 'attached' });
    },
    // A sandboxed frame paints in its own time.
    async shot(name: string) { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, `${name}.png`) }); },
  };
}
type Visit = Awaited<ReturnType<typeof visit>>;

async function check(name: string, run: (at: Visit) => Promise<unknown>, ...args: Parameters<typeof visit>) {
  if (!name.includes(only)) return;
  const at = await visit(...args);
  problems.length = 0;
  try {
    await run(at);
    assert.deepEqual(problems, []);
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}
const saves = (page: any) => page.evaluate(() => window.lab.sent.filter(message => message.type === 'rw:store-set' && message.key === window.lab.scope));

console.log(`${realCore ? 'The real core' : 'The stand-in core'}, ${(site.size / 1e6).toFixed(2)} MB`);

await check('every page', async ({ frame, open, go, shot }) => {
  await open();
  for (const id of PAGES) {
    await go(id);
    await frame.locator('.sidebar-cat img').evaluate((image: HTMLImageElement) => image.decode());
    await shot(`page-${id}`);
    const text = await frame.locator('.content-wrap').innerText();
    assert.doesNotMatch(text, /SillyTavern|Dev mode|undefined|\[object/, id);
  }
  assert.equal(await frame.locator('[data-nav="devmode"], [data-action^="dev:"]').count(), 0);
});

await check('the story is on the pages', async ({ frame, open, go }) => {
  await open('world');
  assert.match(await frame.locator('.content-wrap').innerText(), /The Copper Kettle/);
  for (const [id, words] of Object.entries({ bonds: /Mira/, inventory: /Healing salve/, abilities: /Ember Ward/, quests: /The missing caravan/, reputation: /Harrow millers/, rivals: /Dorian/, family: /Bram/, relationships: /Tomas/ })) {
    await go(id);
    assert.match(await frame.locator('.content-wrap').innerText(), words, id);
  }
});

await check('a change is saved, and export gives a file', async ({ page, frame, open, go }) => {
  await open('world');
  await go('body');
  const before = (await saves(page)).length;
  await frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  await frame.getByText('Body State is off.').waitFor();
  const made = await saves(page);
  assert.equal(made.length, before + 1);
  assert.match(made.at(-1).clientId, /^page:workspace-/);
  assert.equal(JSON.parse(made.at(-1).value).values['bodyState.enabled'], false);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.lab.store.get(window.lab.scope)!.value), made.at(-1).value, 'the backend has it');
  await go('settings');
  const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('.content-wrap [data-action="export"]').click()]);
  assert.equal(download.suggestedFilename(), 'radiance-within-settings.json');
  const exported = JSON.parse(await Bun.file(await download.path()).text());
  assert.equal(exported.state.values['bodyState.enabled'], false);
  // And back in, through a file input.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.locator('.content-wrap [data-action="import"]').click()]);
  exported.state.values['bodyState.enabled'] = true;
  await chooser.setFiles({ name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
  await frame.getByText('Your workspace has been imported.').waitFor();
  assert.equal(JSON.parse((await saves(page)).at(-1).value).values['bodyState.enabled'], true);
});

await check('links leave through the window', async ({ page, frame, open, context }) => {
  await context.route('https://github.com/**', (route: any) => route.fulfill({ body: 'elsewhere' }));
  await open('settings');
  const [popup] = await Promise.all([context.waitForEvent('page'), frame.getByRole('link', { name: 'Original source' }).click()]);
  await popup.waitForLoadState();
  assert.match(popup.url(), /^https:\/\/github\.com\/Arif-salah\//);
  await popup.close();
  await frame.locator('.skip-link').evaluate((link: HTMLElement) => link.click());
  assert.equal(await frame.locator(':focus').getAttribute('id'), 'page-content');
  assert.equal(await page.locator('iframe').count(), 1);
});

await check('closing asks about unsaved edits', async ({ page, frame, open, go, shot }) => {
  await open('world');
  assert.equal(await page.evaluate(() => document.activeElement!.tagName), 'IFRAME');
  await go('addons');
  await frame.getByRole('button', { name: 'Add character' }).click();
  await frame.locator('#modal[open] input').first().fill('Sela');
  await shot('dialog');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await frame.getByText('Discard your changes?').waitFor();
  await shot('discard');
  await frame.getByRole('button', { name: 'Keep editing' }).click();
  assert.equal(await frame.locator('#modal[open] input').first().inputValue(), 'Sela');
  // Escape inside the frame closes what is open there, one thing at a time.
  await frame.locator('#modal[open] input').first().press('Escape');
  await frame.getByRole('button', { name: 'Discard changes' }).click();
  await frame.locator('#modal[open]').waitFor({ state: 'detached' });
  await frame.locator('#page-content').focus();
  await page.keyboard.press('Escape');
  await page.locator('iframe').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement!.id), 'opener', 'the focus is back');
});

await check('Save & Close closes', async ({ page, frame, open }) => {
  await open('world');
  await frame.locator('[data-action="toolbar-more"]').click();
  await frame.locator('[data-action="save-close"]').click();
  await page.locator('iframe').waitFor({ state: 'detached' });
});

await check('a save another window overtook', async ({ page, frame, open, go, shot }) => {
  await open('body');
  await go('quests');
  await page.waitForTimeout(100);
  // The other window's save reaches the backend first, and this window only hears of it as a conflict.
  await page.evaluate(() => {
    const { store, scope } = window.lab, now = store.get(scope)!;
    store.set(scope, { value: now.value!.replace('"bodyState.enabled":true', '"bodyState.enabled":false'), rev: now.rev + 1 });
  });
  await frame.locator('[data-action="system:toggle"][data-system="quests"]').first().click();
  await frame.getByText('A newer workspace exists. Export this draft and reopen.').waitFor();
  await frame.getByText('Unsaved · export to keep your changes').waitFor();
  await shot('conflict');
  assert.equal(await page.evaluate(() => JSON.parse(window.lab.store.get(window.lab.scope)!.value!).values['bodyState.enabled']), false, 'the other window’s save stands');
  const [download] = await Promise.all([page.waitForEvent('download'), (async () => { await go('settings'); await frame.locator('.content-wrap [data-action="export"]').click(); })()]);
  assert.equal(JSON.parse(await Bun.file(await download.path()).text()).state.values['questState.tracking'], false, 'what was changed here is in the export');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await frame.getByText('could not be saved').first().waitFor();
  assert.equal(await page.locator('iframe').count(), 1, 'the first Close only warns');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('iframe').waitFor({ state: 'detached' });
});

await check('a save nobody confirms', async ({ page, frame, open }) => {
  await open('body');
  await page.evaluate(() => window.lab.mute(true));
  await frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  await page.getByText('Lumiverse has not confirmed your latest changes yet').waitFor({ timeout: 15_000 });
});

await check('the story goes on while the workspace is open', async ({ page, frame, open }) => {
  await open('world');
  await page.evaluate(() => {
    const { tell, messages, nextSeq } = window.lab, last = messages.at(-1)!;
    const next = { ...last, lumiId: 'new', send_date: '2026-12-03T18:00:00.000Z', gen_started: '2026-12-03T18:00:00.000Z', mes: 'You ride out.\n\n<!--\n<World_Update>\nLoc: The north road\nClock: 08:10\n</World_Update>\n-->' };
    tell({ type: 'rw:messages', chatId: 'chat-1', seq: nextSeq(), from: messages.length, messages: [next] });
  });
  await frame.locator('.content-wrap').getByText('Set by the story in message 5.').waitFor();
  assert.match(await frame.locator('.content-wrap').innerText(), /The north road/);
});

await check('another chat closes the window', async ({ page, open }) => {
  await open('world');
  await page.evaluate(() => { const { tell, chat, snapshot, nextSeq } = window.lab; tell({ type: 'rw:snapshot', snapshot: snapshot({ seq: nextSeq(), context: { ...chat, chatId: 'chat-2' } }) }); });
  await page.locator('iframe').waitFor({ state: 'detached' });
});

await check('no chat open', async ({ page, frame, open, go, shot }) => {
  await page.evaluate(() => window.lab.start(window.lab.snapshot({ context: window.lab.noChat, messages: [] })));
  await open();
  await go('settings');
  await frame.getByText('No chat is open.').waitFor();
  await shot('no-chat-settings');
  await go('world');
  await frame.getByText('Open a chat to see this page').waitFor();
  await shot('no-chat-world');
});

await check('the preset is not selected', async ({ page, frame, open, shot }) => {
  await page.evaluate(() => window.lab.start(window.lab.snapshot({ context: { ...window.lab.chat, presetName: 'Default', presetActive: false } })));
  await open('preset');
  await frame.getByText('Radiance Within is off in this chat.').waitFor();
  await shot('preset-off');
  await frame.locator('[data-action="release:use"]').click();
  await frame.getByText('The Radiance Within preset is selected.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.lab.calls.filter(call => call.method === 'useRelease')), [{ method: 'useRelease', args: [{ restore: false }] }]);
  await frame.getByText('Radiance Within is off in this chat.').waitFor({ state: 'detached' });
});

await check('a preset bound to the chat goes first', async ({ page, frame, open }) => {
  await page.evaluate(() => { const { lab } = window; lab.answers.bound = true; lab.start(lab.snapshot({ context: { ...lab.chat, presetName: 'Default', presetActive: false } })); });
  await open('preset');
  await frame.locator('[data-action="release:use"]').click();
  await frame.getByText('Lumiverse did not select the preset.').waitFor();
});

await check('a page that does not load can be tried again', async ({ page, frame, shot }) => {
  let broken = true;
  await page.route('**/workspace.html', (route: any) => broken ? route.fulfill({ status: 502, body: '' }) : route.continue());
  await page.evaluate(() => { window.lab.open(); });
  await page.getByText('The workspace page could not be loaded.').waitFor();
  await shot('load-error');
  broken = false;
  problems.length = 0;
  await page.getByRole('button', { name: 'Try again' }).click();
  await frame.locator('.app-shell').waitFor();
  // Only one window at a time.
  await page.evaluate(() => { window.lab.open('bonds'); });
  assert.equal(await page.locator('iframe').count(), 1);
  // It keeps filling the modal, without a second scroll bar.
  await page.setViewportSize({ width: 1000, height: 640 });
  await page.waitForTimeout(200);
  const [box, body] = await page.evaluate(() => { const frame = document.querySelector('iframe')!, body = document.querySelector('[data-spindle-modal]')!.parentElement!; return [frame.getBoundingClientRect(), { ...body.getBoundingClientRect().toJSON(), over: body.scrollHeight - body.clientHeight }]; });
  assert.ok(Math.abs(box.height - body.height) < 1 && Math.abs(box.width - body.width) < 1 && body.over === 0, JSON.stringify([box, body]));
  await shot('small-window');
});

await check('a save that cannot be read', async ({ page, frame, open, shot }) => {
  await page.evaluate(() => { const { lab } = window; lab.start(lab.snapshot({ store: [{ key: lab.scope, value: '{"schemaVersion":3,"values', rev: 4 }] })); lab.open(); });
  await frame.getByText('This chat’s workspace could not be read').waitFor();
  await shot('unreadable');
  const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('[data-recovery="download"]').click()]);
  assert.equal(await Bun.file(await download.path()).text(), '{"schemaVersion":3,"values');
  assert.equal((await saves(page)).length, 0, 'nothing was written over it');
  await frame.locator('[data-recovery="start"]').click();
  await frame.locator('[data-recovery="start"]').click();
  await frame.locator('.app-shell').waitFor();
  assert.equal((await saves(page)).length, 1);
  void open;
});

await check('a portrait can be chosen', async ({ page, frame, open, shot }) => {
  await open('family');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.getByText('Add picture', { exact: true }).click()]);
  await chooser.setFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: await page.screenshot() });
  await frame.locator('.content-wrap img[src^="data:image/"]').first().waitFor();
  await shot('family-portrait');
  const last = JSON.parse((await saves(page)).at(-1).value);
  assert.match(JSON.stringify(last.values['familyTree.bots']), /data:image\//, 'the picture is saved');
});

await check('on a phone', async ({ page, frame, open, shot }) => {
  await open('world');
  await shot('phone-world');
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(300);
  assert.ok(await frame.locator('html').evaluate(() => window.scrollY) > 300, 'it scrolls');
  await frame.locator('[data-action="mobile-nav"]').click();
  await shot('phone-navigation');
  await frame.locator('.nav-link[data-nav="bonds"]').click();
  await shot('phone-bonds');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('iframe').waitFor({ state: 'detached' });
// No deviceScaleFactor: Playwright's pretended one does not reach sandboxed frames, and they come out half size.
}, { width: 390, height: 780 });

await browser.close();
site.stop();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
