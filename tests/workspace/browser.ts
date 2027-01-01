// The workspace in a real Chrome, inside a copy of Lumiverse's modal and sandbox frame. Where the port has to be like
// the original, the same steps run in both: upstream's own index.js over the same story, and the port.
//
//   bun tests/workspace/browser.ts [folder for screenshots]
//
// Not part of `bun test`: it needs Chrome and playwright (CHROME and PLAYWRIGHT say where). BROWSER=firefox or webkit runs it there.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { BROWSER, launch, SHOTS } from '../../lab/config.ts';
import { mine } from '../scope/shard.ts';
import { serve } from './harness';

const shots = process.argv[2] ?? join(SHOTS, 'workspace');
await mkdir(shots, { recursive: true });
/** ONLY=phone runs the checks with that word in their name. */
const only = process.env.ONLY ?? '';
const PAGES = ['preset', 'addons', 'writing', 'blocks', 'world', 'inventory', 'bonds', 'abilities', 'quests', 'body', 'family', 'layout', 'reputation', 'rivals',
  'relationships', 'notebook', 'settings'];

const site = await serve();
const browser = await launch();
// Two things Playwright's WebKit does on any page, also without the extension. scripts/check.sh shows the lines.
const webkit = BROWSER === 'webkit';
if (webkit) console.log(`exception: webkit: pages are compared without their spaces: its innerText leaves out the space where a line wraps before an inline box
exception: webkit: a download's name may have _ for each space: some of Playwright's Linux builds write it so, on any page`);
const unspaced = (text: string) => webkit ? text.replaceAll(' ', '') : text, saved = (name: string) => webkit ? name.replaceAll(' ', '_') : name;
const problems: string[] = [];
let failed = 0;

type Side = 'port' | 'original';
async function visit(side: Side = 'port', size = { width: 1440, height: 900 }, query = '') {
  const context = await browser.newContext({ viewport: size, acceptDownloads: true });
  async function tab() {
    const page = await context.newPage();
    // CSP violations are console errors too. Two directives of Lumiverse's own policy are unknown to Chrome in a meta element.
    page.on('console', (message: any) => { if (message.type() === 'error' && !/Unrecognized Content-Security-Policy directive|directive 'frame-ancestors' is ignored/.test(message.text())) problems.push(message.text()); });
    page.on('pageerror', (error: Error) => problems.push(`${error.message}\n${error.stack}`));
    await page.goto(side === 'port' ? site.url : `${site.url}original${query}`);
    if (side === 'port') await page.waitForFunction(() => 'lab' in window); else await page.locator('#radiance-within-entry').waitFor();
    return page;
  }
  const page = await tab();
  const frame = page.frameLocator('iframe');
  const at = { side, page, frame, context, tab,
    /** Presses the button that opens the workspace. */
    async press(id?: string, on = page) {
      if (side === 'original') { await on.locator('#radiance-within-entry').click(); return; }
      await on.evaluate((id: string | undefined) => { document.getElementById('opener')!.onclick = () => { window.lab.open(id); }; }, id);
      await on.locator('#opener').click();
    },
    async open(id?: string) { await at.press(id); await frame.locator('.app-shell').waitFor(); if (id && side === 'original') await at.go(id); },
    async go(id: string) {
      // On a narrow screen the navigation stands behind a button, and closes with each choice.
      const choose = async (selector: string) => {
        const menu = frame.locator('[data-action="mobile-nav"]');
        if (await menu.isVisible() && await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
        await frame.locator(selector).click();
      };
      if (await frame.locator(`.nav-link[data-nav="${id}"]`).count() === 0) await choose(`.rail-button[data-nav="${id === 'settings' ? 'settings' : ['preset', 'addons', 'writing'].includes(id) ? 'preset' : 'blocks'}"]`);
      await choose(`.nav-link[data-nav="${id}"]`);
      await frame.locator(`body[data-view="${id}"]`).waitFor({ state: 'attached' });
    },
    status: page.locator('#radiance-within-status'),
    closeButton: page.locator('#radiance-within-dialog > header button'),
    gone: () => page.locator('#radiance-within-dialog').waitFor({ state: 'detached' }),
    /** What has the focus: the opener, the window's Close button, or the frame. */
    focus: () => page.evaluate(() => { let at = document.activeElement; while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement; return at?.tagName === 'IFRAME' ? 'frame' : at?.id || at?.textContent; }),
    // A sandboxed frame paints in its own time.
    async shot(name: string) { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, `${name}.png`) }); },
  };
  return at;
}
type Visit = Awaited<ReturnType<typeof visit>>;

async function check(name: string, run: (at: Visit) => Promise<unknown>, ...args: Parameters<typeof visit>) {
  if (!name.includes(only) || !mine()) return;
  const began = Date.now(), at = await visit(...args);
  problems.length = 0;
  try {
    await run(at);
    assert.deepEqual(problems, []);
    console.log(`ok    ${name}  ${((Date.now() - began) / 1000).toFixed(1)}s`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}
/** The same steps with the same outcome in the original and in the port. */
async function both(name: string, run: (at: Visit) => Promise<unknown>) {
  await check(`${name} (original)`, run, 'original');
  await check(`${name} (port)`, run);
}
/** The saves that reached the window. They come from the frame by message, a moment after its page says so: `least` is how many to wait for. */
const saves = async (page: any, least = 0) => {
  await page.waitForFunction((least: number) => window.lab.sent.filter(message => message.type === 'rw:store-set' && message.key === window.lab.scope).length >= least, least);
  return page.evaluate(() => window.lab.sent.filter(message => message.type === 'rw:store-set' && message.key === window.lab.scope));
};

console.log(`${(site.size / 1e6).toFixed(2)} MB`);

// Everything the port says differently on its pages, and nothing else (scripts/patches.ts has the reasons).
const said = (text: string) => text
  .replaceAll('SillyTavern’s Chat Completion preset menu', 'Lumiverse’s preset menu')
  .replaceAll('card in Prompt Manager', 'card in the preset editor')
  .replaceAll('Saved in this browser', 'Saved in Lumiverse')
  .replaceAll('Select Radiance Within Live, a fixed Radiance Within preset or your own preset made of [[tags]].', 'Select a fixed Radiance Within preset.')
  .replaceAll('SillyTavern', 'Lumiverse');
// Dev mode's parts: its page and its button. The card "Presets" stands on other occasions there; it has a check of its own below.
const withoutDevMode = (text: string) => text.replace(/\nPresets\n[\s\S]*?(?=\nYour preset\n)/, '').split('\n').map(line => line.trim()).filter(line => line && !/^(?:Dev mode|Open Dev mode)$/.test(line)).join('\n');

async function everything(at: Visit): Promise<Record<string, string>> {
  await at.press();
  await at.frame.locator('.app-shell').waitFor();
  const seen: Record<string, string> = {};
  seen.window = await at.page.locator('#radiance-within-dialog').evaluate((dialog: HTMLElement) => {
    const parts = [dialog, ...dialog.querySelectorAll('header, header *, iframe')] as HTMLElement[];
    const styles = ['background-color', 'color', 'border', 'border-radius', 'padding', 'font-size', 'cursor'];
    return JSON.stringify(parts.map(part => { const { x, y, width, height } = part.getBoundingClientRect();
      return [part.tagName, [x, y, width, height].map(Math.round), part.title, part.getAttribute('aria-label'), part.getAttribute('role'), part.tagName === 'IFRAME' ? '' : part.textContent, ...(part.tagName === 'IFRAME' ? styles.slice(0, 1) : styles).map(name => getComputedStyle(part).getPropertyValue(name))]; }), null, 1);
  });
  for (const id of PAGES) {
    await at.go(id);
    await at.frame.locator('.sidebar-cat img').evaluate((image: HTMLImageElement) => image.decode());
    await at.page.waitForTimeout(100);
    if (at.side === 'port') await at.shot(`page-${id}`);
    seen[id] = await at.frame.locator('#app').innerText();
  }
  await at.frame.locator('.brand-tokens').click();
  seen.tokens = await at.frame.locator('#token-breakdown-popover').innerText();
  return seen;
}
for (const [name, query, context] of [['', '', {}], [' without the preset', '?preset=Default', { presetName: 'Default', presetActive: false }],
  [' without a chat', '?empty', { chatId: null, characterId: null, characters: [] }]] as const) {
  await check(`every page reads as the original${name}`, async at => {
    await at.page.evaluate((change: object) => { const { lab } = window; lab.answers.releaseStatus = { state: 'selected-awaiting-request' }; lab.start(lab.snapshot({ context: { ...lab.chat, ...change }, ...('chatId' in change ? { messages: [] } : {}) })); }, context);
    const original = await visit('original', undefined, query);
    const [theirs, ours] = await Promise.all([everything(original), everything(at)]);
    await original.context.close();
    for (const id of Object.keys(theirs)) assert.equal(unspaced(withoutDevMode(ours[id]!)), unspaced(withoutDevMode(said(theirs[id]!))), id);
    assert.equal(await at.frame.locator('[data-nav="devmode"], [data-action^="dev:"]').count(), 0);
  });
}

await both('the window opens on its Close button, and Escape there closes it', async at => {
  await at.open();
  assert.equal(await at.status.innerText(), 'Radiance Within');
  assert.equal(await at.focus(), 'Close');
  await at.page.keyboard.press('Escape');
  await at.gone();
  assert.match(String(await at.focus()), /^(?:opener|radiance-within-entry)$/, 'the focus is back');
});

await both('Escape inside the page never closes the window', async at => {
  await at.open('world');
  await at.frame.locator('#page-content').focus();
  await at.page.keyboard.press('Escape');
  await at.page.keyboard.press('Escape');
  await at.page.waitForTimeout(300);
  assert.equal(await at.page.locator('iframe').count(), 1);
});

await both('closing asks about unsaved edits', async at => {
  const { frame, page } = at;
  await at.open('addons');
  await frame.getByRole('button', { name: 'Add character' }).click();
  await frame.locator('#modal[open] input').first().fill('Sela');
  if (at.side === 'port') await at.shot('dialog');
  await at.closeButton.click();
  await frame.getByText('Discard your changes?').waitFor();
  if (at.side === 'port') await at.shot('discard');
  assert.equal(await at.focus(), 'frame');
  assert.equal(await frame.locator(':focus').innerText(), 'Keep editing');
  await page.keyboard.press('Enter');
  assert.equal(await frame.locator('#modal[open] input').first().inputValue(), 'Sela');
  await frame.locator('#modal[open] input').first().press('Escape');
  await frame.getByRole('button', { name: 'Discard changes' }).click();
  await frame.locator('#modal[open]').waitFor({ state: 'detached' });
  await at.closeButton.click();
  await at.gone();
});

await both('Save & Close closes', async at => {
  await at.open('world');
  await at.frame.locator('[data-action="toolbar-more"]').click();
  await at.frame.locator('[data-action="save-close"]').click();
  await at.gone();
});

await both('open in another tab', async at => {
  await at.open('world');
  const second = await at.tab(), status = second.locator('#radiance-within-status');
  await at.press(undefined, second);
  await second.getByText('This workspace is open in another tab. Close it there and reopen here.').waitFor();
  assert.equal(await second.locator('iframe').count(), 0);
  if (at.side === 'port') await second.screenshot({ path: join(shots, 'other-tab.png') });
  await second.keyboard.press('Escape');
  await second.locator('#radiance-within-dialog').waitFor({ state: 'detached' });
  await at.closeButton.click();
  await at.gone();
  // Closed there, it opens here.
  await at.press(undefined, second);
  await second.frameLocator('iframe').locator('.app-shell').waitFor();
  assert.equal(await status.innerText(), 'Radiance Within');
});

await check('the story is on the pages', async ({ frame, open, go }) => {
  await open('world');
  assert.match(await frame.locator('.content-wrap').innerText(), /The Copper Kettle/);
  for (const [id, words] of Object.entries({ bonds: /Mira/, inventory: /Healing salve/, abilities: /Ember Ward/, quests: /The missing caravan/, reputation: /Harrow millers/, rivals: /Dorian/, family: /Bram/, relationships: /Tomas/ })) {
    await go(id);
    assert.match(await frame.locator('.content-wrap').innerText(), words, id);
  }
});

await check('a switch draws only what it changes, and the messages stay up', async ({ frame, page, open }) => {
  await open('world');
  const toggle = frame.locator('[data-action="system:toggle"][data-system="world"]').first();
  await toggle.click();
  await frame.getByText('World State is off.').waitFor();
  await frame.locator('body').evaluate(() => {
    for (const node of document.querySelectorAll<any>('.app-shell, .topbar, .page-heading')) node.stays = true;
    document.getElementById('toasts')!.addEventListener('beforetoggle', () => { (window as any).taken = true; });
  });
  await toggle.click();
  await frame.getByText('World State is on.').waitFor();
  await page.waitForTimeout(100);
  // New ones would be painted on new layers, and a phone shows the bare background for a frame.
  assert.equal(await frame.locator('body').evaluate(() => [...document.querySelectorAll<any>('.app-shell, .topbar, .page-heading')].filter(node => node.stays).length), 3);
  assert.equal(await frame.locator('body').evaluate(() => (window as any).taken), undefined, 'the messages were not taken away');
});

await check('the menu of a phone leaves the page under it as it is', async ({ frame, page, open }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open('world');
  await frame.locator('body').evaluate(() => { (document.querySelector('#page-content') as any).stays = true; });
  const stays = () => frame.locator('body').evaluate(() => [(document.querySelector('#page-content') as any).stays, document.querySelector('.main-shell')!.hasAttribute('inert')]);
  await frame.locator('[data-action="mobile-nav"]:visible').first().click();
  await page.waitForTimeout(300);
  assert.deepEqual(await stays(), [true, true]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  assert.deepEqual(await stays(), [true, false]);
});

await check('messages come and go in a browser without popovers', async ({ frame, open }) => {
  await open('world');
  // As in Safari before 17: no such method, and the selector is an error.
  await frame.locator('body').evaluate(() => {
    delete (HTMLElement.prototype as any).showPopover;
    const matches = Element.prototype.matches;
    Element.prototype.matches = function (selector: string) { if (selector.includes('popover-open')) throw new SyntaxError(selector); return matches.call(this, selector); };
  });
  const toggle = frame.locator('[data-action="system:toggle"][data-system="world"]').first();
  await toggle.click();
  await toggle.click();
  assert.deepEqual(await frame.locator('#toasts .toast p').allTextContents(), ['World State is off.', 'World State is on.']);
});

await check('a change is saved, and export gives a file', async ({ page, frame, open, go }) => {
  await open('world');
  await go('body');
  const before = (await saves(page)).length;
  await frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  await frame.getByText('Body State is off.').waitFor();
  const made = await saves(page, before + 1);
  assert.equal(made.length, before + 1);
  assert.equal(made.at(-1).clientId, 'page', 'the frame’s writes are the page’s');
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
  assert.equal(JSON.parse((await saves(page, made.length + 1)).at(-1).value).values['bodyState.enabled'], true);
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

await check('a save another window overtook', async ({ page, frame, open, go, shot, closeButton, gone }) => {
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
  await closeButton.click();
  await frame.getByText('could not be saved').first().waitFor();
  assert.equal(await page.locator('iframe').count(), 1, 'the first Close only warns');
  await closeButton.click();
  await gone();
});

await check('a save the backend could not write', async ({ page, frame, open, go, shot, closeButton }) => {
  await open('world');
  await go('body');
  const fail = () => page.evaluate(() => { const { sent, tell, scope } = window.lab, last = sent.filter(message => message.type === 'rw:store-set').at(-1) as any; tell({ type: 'rw:store-failed', origin: last.clientId, key: scope, error: 'ENOSPC' }); });
  await fail();
  const failed = 'Your latest changes could not be saved. Export a copy in Settings to keep them.';
  await frame.getByText(failed).waitFor();
  await frame.getByText('Unsaved · export to keep your changes').waitFor();
  // Every save fails now, as in the original when the browser's storage does.
  const before = (await saves(page)).length;
  await frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  await frame.getByText('Changed here, but not saved.').waitFor();
  await shot('save-failed');
  await closeButton.click();
  await frame.getByText('press Close again to close without them.').waitFor();
  assert.equal((await saves(page)).length, before);
  // It got through after all.
  await page.evaluate(() => { const { store, tell, scope, nextSeq, sent } = window.lab, now = store.get(scope)!, last = sent.filter(message => message.type === 'rw:store-set').at(-1) as any; tell({ type: 'rw:store', seq: nextSeq(), entries: [{ key: scope, value: now.value, rev: now.rev }], origin: last.clientId, saved: true }); });
  await frame.getByText('Your changes are saved.').waitFor();
  assert.equal(JSON.parse((await saves(page)).at(-1).value).values['bodyState.enabled'], false, 'with what was changed meanwhile');
  await go('settings');
  await frame.getByText('Saved in Lumiverse').waitFor();
});

await check('closing waits a moment for the last save, which a window opened again shows', async ({ page, frame, open, closeButton, gone }) => {
  await open('body');
  // Until it is said otherwise the wait for the answer (LEAVE_LIMIT) does not run out, however slow the machine.
  const limit = (on: boolean) => page.evaluate((on: boolean) => {
    const own = window as any;
    own.realTimeout ??= window.setTimeout.bind(window);
    window.setTimeout = on ? own.realTimeout : ((run: () => void, ms: number) => ms === 1000 ? 0 : own.realTimeout(run, ms)) as any;
  }, on);
  await limit(false);
  const toggle = () => frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  const off = frame.getByText('Body State is off', { exact: true });
  await page.evaluate(() => window.lab.hold());
  await toggle();
  await off.waitFor();
  await closeButton.click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('iframe').count(), 1, 'not before the answer');
  await page.evaluate(() => window.lab.release());
  await gone();
  await limit(true);
  // No answer at all: it closes all the same, and the page still holds the save.
  await open('body');
  await page.evaluate(() => window.lab.mute(true));
  await off.waitFor();
  await toggle();
  await off.waitFor({ state: 'detached' });
  await closeButton.click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('iframe').count(), 1);
  await gone();
  await open('body');
  await page.waitForTimeout(300);
  assert.equal(await off.count(), 0, 'on again, as it was left');
});

await check('a save refused while the window closes keeps it open, and it says why', async ({ page, frame, open, go, closeButton, focus }) => {
  await open('body');
  await go('quests');
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const { store, scope, hold } = window.lab, now = store.get(scope)!, set = window.setTimeout.bind(window);
    store.set(scope, { value: now.value, rev: now.rev + 1 });
    hold();
    // The wait for the answer does not run out, however slow the machine.
    window.setTimeout = ((run: () => void, ms: number) => ms === 1000 ? 0 : set(run, ms)) as any;
  });
  const toggle = frame.locator('[data-action="system:toggle"][data-system="quests"]').first();
  await toggle.click();
  await frame.getByText('Quests & Tasks is off', { exact: true }).waitFor();
  await toggle.focus();
  const box = (await toggle.boundingBox())!, made = (await saves(page)).length;
  // Close pressed without taking the focus out of the page, as its own Save & Close does.
  await closeButton.evaluate((button: HTMLElement) => button.click());
  await page.waitForTimeout(150);
  assert.equal(await focus(), 'Close', 'where a key still ends the wait');
  // It would switch the block on again, and be gone with the window without a question.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.lab.release());
  await frame.getByText('A newer workspace exists. Export this draft and reopen.').first().waitFor();
  assert.equal(await page.locator('iframe').count(), 1);
  assert.equal((await saves(page)).length, made, 'the page took no input while it closed');
  assert.equal(await focus(), 'frame', 'the focus is back where it was');
  await go('settings');
});

await check('a save nobody confirms', async ({ page, frame, open }) => {
  await open('body');
  await page.evaluate(() => window.lab.mute(true));
  await frame.locator('[data-action="system:toggle"][data-system="body"]').first().click();
  await page.getByText('Lumiverse has not confirmed your latest changes yet').waitFor({ timeout: 15_000 });
});

await check('the room beside the chat', async ({ page, frame, open }) => {
  await open('world');
  await page.evaluate(() => { window.labRoom = 'none'; });
  await frame.locator('[data-action="dock:toggle"]').click();
  await frame.getByText('There is no room beside your chat now, so only the World State button at the message box opens the window. To make room, set Chat Width to Compact or Comfortable in Lumiverse’s settings, under Chat.').waitFor();
  await page.evaluate(() => { window.labRoom = 'tab'; window.dispatchEvent(new Event('resize')); });
  await frame.getByText('There is too little room beside your chat now, so a small tab at the edge of the screen opens the window. To make room, choose a smaller size here, or a narrower Chat Width in Lumiverse’s settings, under Chat.').waitFor();
  await page.evaluate(() => { window.labRoom = 'panel'; window.dispatchEvent(new Event('resize')); });
  await frame.locator('.dock-note').waitFor({ state: 'detached' });
});

await check('which reply was colored', async ({ page, frame, open }) => {
  await open('addons');
  await frame.getByRole('button', { name: 'Add character' }).click();
  await frame.locator('#modal[open] input').first().fill('Mira');
  await frame.getByRole('button', { name: 'Save assignment' }).click();
  await frame.getByText('Assigned by you').waitFor();
  const id = JSON.parse((await saves(page, 1)).at(-1).value).values['dialogueColors.assignments'][0].id;
  // The chat page has colored a line with it, and says so a moment later.
  await page.evaluate((assignment: string) => { window.labDialogue = [{ assignment, index: 1, color: '#C8B5F1', before: null }]; window.dispatchEvent(new Event('resize')); }, id);
  await frame.getByText('Last displayed on reply 2. Display color applied.').waitFor();
});

await check('the fixed presets can be downloaded', async ({ page, frame, open }) => {
  await open('preset');
  for (const name of ['Radiance Within Holo Alpha 1', 'Radiant Rays V3.4', 'Radiance Within Holo Alpha 1 Experimental']) {
    const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('.s-release-fallback').getByRole('link', { name, exact: true }).click()]);
    assert.equal(saved(download.suggestedFilename()), saved(`${name}.json`));
    assert.ok(Buffer.from(await Bun.file(await download.path()).arrayBuffer()).equals(Buffer.from(await Bun.file(join(import.meta.dir, `../../upstream/release/${name}.json`)).arrayBuffer())), 'byte for byte');
  }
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

await check('an update behind a dialog or a field in use is drawn once it has closed or is left', async ({ page, frame, open, go }) => {
  await open('inventory');
  const reply = (lines: string) => page.evaluate((lines: string) => {
    const { tell, core, nextSeq } = window.lab, messages = core().snapshot.messages, last = messages.at(-1)!, n = messages.length, at = new Date(Date.parse('2026-12-03T18:00:00Z') + n * 60000).toISOString();
    tell({ type: 'rw:messages', chatId: 'chat-1', seq: nextSeq(), from: n, messages: [{ ...last, lumiId: `new-${n}`, is_user: false, send_date: at, gen_started: at, mes: `You go on.\n\n<!--\n${lines}\n-->` }] });
  }, lines);
  const sheet = frame.locator('.content-wrap');
  await frame.locator('.topbar [data-action="search"]').first().click();
  await reply('<Inventory_Update>\nItem+: brass key (in the pack) | About: Old, and warm to the touch | Why: found it\n</Inventory_Update>');
  await page.waitForTimeout(400);
  assert.doesNotMatch(await sheet.innerText(), /brass key/, 'not under a dialog');
  await page.keyboard.press('Escape');
  await sheet.getByText('brass key').first().waitFor();
  assert.match(await sheet.innerText(), /Old, and warm to the touch/);
  await go('notebook');
  const field = sheet.locator('select[name="notebookCap"]'), before = await sheet.innerText();
  await field.focus();
  await reply('<Notebook_Update>\nTruth+: T8 The brass key opens the mill.\nHidden from: Ari\n</Notebook_Update>');
  await page.waitForTimeout(400);
  assert.equal(await sheet.innerText(), before, 'not while a field is in use');
  await field.blur();
  await page.waitForTimeout(400);
  assert.notEqual(await sheet.innerText(), before);
});

/** Lumiverse's chat routes for the port's page, over the story it shows. Resolves to what is asked of them. */
async function lumiverseChats(page: any): Promise<[string, any][]> {
  const requests: [string, any][] = [];
  await page.route('**/api/v1/**', async (route: any) => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1/', '');
    requests.push([`${request.method()} ${path}`, request.postDataJSON()]);
    if (path === 'chats/import') return route.fulfill({ status: 201, json: { chat_id: 'chat-2' } });
    if (path === 'chats/character-chats/char-mira') return route.fulfill({ json: [{ id: 'chat-1', name: 'Mira' }] });
    // No preset is bound to this chat.
    if (path.startsWith('preset-profiles/')) return route.fulfill({ status: 404, json: {} });
    const messages = await page.evaluate(() => window.lab.core().snapshot.messages);
    return route.fulfill({ json: { chat: { name: 'Mira', metadata: {} },
      messages: messages.map((message: any) => ({ id: message.lumiId, is_user: message.is_user, name: message.name, content: message.mes, send_date: 1, swipes: [message.mes], swipe_dates: [1], swipe_id: 0, extra: {} })) } });
  });
  return requests;
}

await check('continue in a new chat: the dialog as in the original, and what it asks Lumiverse', async at => {
  const original = await visit('original');
  // Twelve replies, so that there is a choice of how many go along.
  await original.page.evaluate(() => { const { st } = (window as any).original; const pair = st.chat.slice(-2); for (let i = 0; i < 10; i++) st.chat.push(...structuredClone(pair)); });
  await at.page.evaluate(() => { const { lab } = window, pair = lab.messages.slice(-2);
    lab.start(lab.snapshot({ messages: [...lab.messages, ...Array.from({ length: 10 }, (_, i) => pair.map(message => ({ ...message, lumiId: `${message.lumiId}-${i}` }))).flat()] })); });
  const requests = await lumiverseChats(at.page);
  const dialog = async (side: Visit) => {
    await side.open('world');
    await side.frame.locator('[data-action="toolbar-more"]').first().click();
    const entry = await side.frame.locator('[data-action="next-chat"]').innerText();
    await side.frame.locator('[data-action="next-chat"]').click();
    const modal = side.frame.locator('#modal[open]');
    await modal.getByRole('button', { name: 'Start the new chat' }).waitFor();
    return { entry, text: await modal.innerText(), choices: await modal.locator('#next-replies option').allTextContents(), chosen: await modal.locator('#next-replies').inputValue() };
  };
  const theirs = await dialog(original), ours = await dialog(at);
  await original.context.close();
  assert.deepEqual(ours, theirs);
  assert.deepEqual(ours.choices, ['The last 5', 'The last 10', 'All 12']);
  assert.equal(ours.chosen, '10');
  await at.shot('next-chat');
  await at.frame.locator('#next-replies').selectOption('5');
  await at.frame.getByRole('button', { name: 'Start the new chat' }).click();
  await at.gone();
  assert.deepEqual(await at.page.evaluate(() => window.lab.opened), ['chat-2']);
  assert.deepEqual(requests.map(([request]) => request).sort(), ['GET chats/character-chats/char-mira', 'GET chats/chat-1/export', 'GET preset-profiles/chat/chat-1', 'PATCH chats/chat-2/metadata', 'POST chats/import']);
  const made = requests.find(([request]) => request === 'POST chats/import')![1];
  assert.equal(made.chat.name, 'Mira - Part 2');
  assert.equal(made.character_id, 'char-mira');
  assert.equal(made.messages.length, 10, 'the last five replies, with what the player wrote before them');
  // Chrome says the 404 for the binding itself.
  problems.splice(0, problems.length, ...problems.filter(problem => !problem.includes('404 (Not Found)')));
  const calls: { method: string; args: unknown[] }[] = await at.page.evaluate(() => window.lab.calls.filter((call: { method: string }) => call.method === 'saveRecords' || call.method === 'toast'));
  assert.deepEqual(calls.map(call => call.method), ['saveRecords', 'toast']);
  const records = calls[0]!.args[0] as { chatId: string; text: string };
  assert.equal(records.chatId, 'chat-2');
  assert.equal(JSON.parse(records.text).schemaVersion, 3);
  assert.deepEqual(calls[1]!.args, [{ kind: 'success', text: 'Your story goes on here. The old chat is still in your chat list.', duration: 9000 }]);
});

await check('continue in a new chat: a refusal is said, and the window stays', async ({ page, frame, open }) => {
  await page.route('**/api/v1/**', (route: any) => route.fulfill({ status: 500, json: {} }));
  await open('world');
  await frame.locator('[data-action="toolbar-more"]').first().click();
  await frame.locator('[data-action="next-chat"]').click();
  await frame.getByRole('button', { name: 'Start the new chat' }).click();
  await frame.getByText('Lumiverse did not answer. Check that it is still running.').waitFor();
  await frame.getByRole('button', { name: 'Start the new chat' }).and(frame.locator(':enabled')).waitFor();
  // Chrome says the failed requests itself.
  problems.length = 0;
});

await check('continue in a new chat: the frame waits as long as the job takes', async ({ page, frame, open, gone }) => {
  await page.clock.install();
  await lumiverseChats(page);
  await page.evaluate(() => { window.lab.records.hold = true; });
  await open('world');
  await frame.locator('[data-action="toolbar-more"]').first().click();
  await frame.locator('[data-action="next-chat"]').click();
  await frame.getByRole('button', { name: 'Start the new chat' }).click();
  await page.waitForFunction(() => window.lab.records.held.length === 1);
  // Longer than the frame waits for any other call, by the clock its timers go by.
  await page.clock.fastForward('02:00');
  await page.waitForTimeout(500);
  assert.equal(await frame.getByRole('button', { name: 'Starting…' }).count(), 1);
  await page.evaluate(() => window.lab.records.held.shift()!());
  await gone();
  assert.deepEqual(await page.evaluate(() => window.lab.opened), ['chat-2']);
  // Chrome says the 404 for the binding itself.
  problems.length = 0;
});

await both('another chat closes the window', async at => {
  await at.open('addons');
  await at.frame.getByRole('button', { name: 'Add character' }).click();
  await at.frame.locator('#modal[open] input').first().fill('Sela');
  // Without asking, also with an editor open.
  if (at.side === 'original') await at.page.evaluate(() => { const { st, emit } = (window as any).original; st.chatId = 'chat-2'; void emit('CHAT_CHANGED'); });
  else await at.page.evaluate(() => { const { tell, chat, snapshot, nextSeq } = window.lab; tell({ type: 'rw:snapshot', snapshot: snapshot({ seq: nextSeq(), context: { ...chat, chatId: 'chat-2' } }) }); });
  await at.gone();
  assert.match(String(await at.focus()), /^(?:opener|radiance-within-entry)$/);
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
  await frame.getByRole('button', { name: 'Use the Radiance Within preset' }).click();
  await frame.getByText('The Radiance Within preset is selected.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.lab.calls.filter(call => call.method === 'useRelease')), [{ method: 'useRelease', args: [{ restore: false }] }]);
  await frame.getByText('Radiance Within is off in this chat.').waitFor({ state: 'detached' });
});

await check('a preset made of [[tags]]', async ({ page, frame, open, shot }) => {
  await page.evaluate(() => window.lab.start(window.lab.snapshot({ context: { ...window.lab.chat, presetName: 'Radiance Within V1.0 Alpha', presetActive: false, presetTags: true } })));
  await open('preset');
  await frame.getByText('“Radiance Within V1.0 Alpha” is made for SillyTavern. Its [[tags]] are not filled in here. Press “Use the Radiance Within preset” to get the one that works in Lumiverse. Until then story replies get none of the tracking here.').waitFor();
  await shot('preset-tags');
  await frame.getByRole('button', { name: 'Use the Radiance Within preset' }).click();
  await frame.getByText('Radiance Within is off in this chat.').waitFor({ state: 'detached' });
});

await check('a preset bound to the chat goes first', async ({ page, frame, open }) => {
  await page.evaluate(() => { const { lab } = window; lab.presets.bound = true; lab.start(lab.snapshot({ context: { ...lab.chat, presetName: 'Default', presetActive: false } })); });
  await open('preset');
  await frame.getByRole('button', { name: 'Use the Radiance Within preset' }).click();
  await frame.getByText('The Radiance Within preset was selected, but this chat still uses “Default”, which is bound to the chat, the character, the persona or the connection. Change that binding in Lumiverse to use Radiance Within here.').waitFor();
  // One of ours is bound: that it runs is no sign that the chosen one does.
  await page.evaluate(() => { window.lab.usePreset('Radiance Within Holo Alpha 1'); });
  await frame.locator('.dm-version.active', { hasText: 'Radiance Within Holo Alpha 1' }).waitFor();
  await frame.locator('.dm-version', { hasText: 'Radiant Rays' }).getByRole('button').click();
  await frame.getByText('The “Radiant Rays V3.4” preset was selected, but this chat still uses “Radiance Within Holo Alpha 1”, which is bound').waitFor();
  // Nothing is bound any more, and Lumiverse does not use the chosen one in time.
  await page.evaluate(() => { Object.assign(window.lab.presets, { bound: false, unheard: true }); window.lab.usePreset('Radiance Within Holo Alpha 1'); });
  await frame.locator('.dm-version', { hasText: 'Experimental' }).getByRole('button').click();
  await frame.getByText('Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1 Experimental” in the presets.').waitFor();
});

await check('of two choices in quick succession the last one counts', async ({ page, frame, open }) => {
  await open('preset');
  const use = (name: string) => frame.locator('.dm-version', { hasText: name }).getByRole('button').click();
  // The backend is still adding the first one when the second is chosen, and is done with it only once that is in use.
  await page.evaluate(() => { window.lab.presets.hold = ['Radiant Rays V3.4']; });
  await use('Radiant Rays');
  await use('Experimental');
  await frame.getByText('Radiance Within Holo Alpha 1 Experimental is now in use.').waitFor();
  assert.equal(await page.evaluate(() => { const waiting = window.lab.presets.held.splice(0); for (const done of waiting) done(); return waiting.length; }), 1);
  await page.waitForTimeout(1500);
  assert.deepEqual(await page.evaluate(() => window.lab.presets.selected), ['Radiance Within Holo Alpha 1 Experimental']);
  // The first one is selected already, and its turn never comes.
  await page.evaluate(() => { Object.assign(window.lab.presets, { hold: [], unheard: true }); });
  await use('Radiant Rays');
  await page.waitForFunction(() => window.lab.presets.selected.length === 2);
  await page.evaluate(() => { window.lab.presets.unheard = false; });
  await frame.locator('.dm-version').filter({ hasNotText: 'Experimental' }).filter({ hasNotText: 'Radiant Rays' }).getByRole('button').click();
  await frame.getByText('Radiance Within Holo Alpha 1 is now in use.').waitFor();
  await frame.locator('.dm-version.active').filter({ hasNotText: 'Experimental' }).filter({ hasNotText: 'Radiant Rays' }).waitFor();
  // Longer than a choice waits (PRESET_WAIT). The first one has nothing to say, good or bad.
  await frame.locator('body').evaluate((body: HTMLElement) => { (window as any).said = []; new MutationObserver(() => { (window as any).said.push(body.innerText); }).observe(body, { childList: true, subtree: true }); });
  await page.waitForTimeout(4500);
  const said = await frame.locator('body').evaluate((body: HTMLElement) => [...(window as any).said, body.innerText].join('\n'));
  assert.doesNotMatch(said, /did not select|Radiant Rays V3\.4 is now in use/);
});

for (const [name, context] of [['', {}], [' without a chat', { chatId: null, characterId: null, characters: [] }]] as const) await check(`another preset is chosen elsewhere${name}`, async ({ page, frame, open }) => {
  await page.evaluate((change: object) => { const { lab } = window; lab.answers.releaseStatus = { state: 'selected-awaiting-request' }; lab.answers.presetEdited = true; lab.start(lab.snapshot({ context: { ...lab.chat, ...change }, ...('chatId' in change ? { messages: [] } : {}) })); }, context);
  await open('preset');
  const banner = frame.locator('.release-banner', { hasText: 'was edited' });
  await banner.getByText('The “Radiance Within Holo Alpha 1” preset was edited.').waitFor();
  // Nothing checked yet, before and after: only the preset is another one.
  await page.evaluate(() => { window.lab.answers.presetEdited = false; window.lab.usePreset('Radiant Rays V3.4'); });
  await frame.locator('.dm-version.active', { hasText: 'Radiant Rays' }).waitFor();
  assert.equal(await banner.count(), 0);
  await page.evaluate(() => { window.lab.answers.presetEdited = true; window.lab.usePreset('Radiance Within Holo Alpha 1 Experimental'); });
  await banner.getByText('The “Radiance Within Holo Alpha 1 Experimental” preset was edited.').waitFor();
  // The page can be behind for a moment. Its button restores what it names.
  await page.evaluate(() => { window.lab.answers.useRelease = { state: 'added' }; window.lab.answers.presetEdited = false; });
  await frame.getByRole('button', { name: 'Restore the original preset' }).click();
  await frame.getByText('The Radiance Within preset was added and selected.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.lab.calls.filter(call => call.method === 'useRelease').map(call => call.args)), [[{ restore: true, name: 'Radiance Within Holo Alpha 1 Experimental' }]]);
  await banner.waitFor({ state: 'detached' });
  // The restored one may not be confirmed yet (host-page.ts, 150 ms), and only the last choice counts.
  await page.evaluate(() => { clearTimeout(window.lab.presets.timer); window.lab.usePreset('Default'); });
  await frame.locator('.dm-version.active').waitFor({ state: 'detached' });
});

await check('the presets can be chosen as in the original', async at => {
  // The original offers them while the preset that Dev mode fills is selected, or another one; the port always.
  // Its other list, of writing styles, changes what Dev mode sends.
  const original = await visit('original', undefined, '?preset=Default'), PRESETS = '.dm-versions[aria-label="Built-in presets"]';
  const row = ({ frame }: Visit, name: string) => frame.locator(`${PRESETS} .dm-version`).filter({ has: frame.locator('.dm-version-name', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}(?:In use)?$`) }) });
  const look = async ({ frame }: Visit) => {
    await frame.locator(`${PRESETS} .dm-version`).first().waitFor();
    const list = (await frame.locator(PRESETS).evaluate((list: HTMLElement) => list.parentElement!.parentElement!.outerHTML)).replace(/data-action="[^"]*" data-(?:id|preset)="[^"]*"/g, 'data-action');
    const boxes = await frame.locator(`${PRESETS} .dm-version`).evaluateAll((rows: HTMLElement[]) => rows.map(row => [row.offsetWidth, row.offsetHeight, getComputedStyle(row).backgroundColor, getComputedStyle(row).borderColor]));
    await frame.locator('.brand-tokens').click();
    const tokens = await frame.locator('#token-breakdown-popover').innerText();
    await frame.locator('.brand-tokens').click();
    return { list, boxes, tokens };
  };
  await original.open('preset');
  await at.open('preset');
  const first = await look(at), names = ['Radiant Rays V3.4', 'Radiance Within Holo Alpha 1 Experimental', 'Radiance Within Holo Alpha 1'];
  assert.deepEqual(first, await look(original));
  assert.match(first.list, /aria-current="true".*Radiance Within Holo Alpha 1<.*In use/);
  await at.shot('presets');
  for (const name of names) {
    for (const side of [original, at]) {
      await row(side, name).getByRole('button', { name: 'Use this preset' }).click();
      await side.frame.getByText(`${name} is now in use. The next story request gets it.`).waitFor();
      await row(side, name).and(side.frame.locator('.active')).waitFor();
    }
    const ours = await look(at);
    assert.deepEqual(ours, await look(original), name);
    if (name === names[0]) { assert.notEqual(ours.tokens, first.tokens, 'the popover measures the one in use'); await at.shot('presets-rays'); }
  }
  await original.context.close();
  assert.deepEqual(await at.page.evaluate(() => window.lab.calls.filter(call => call.method === 'useRelease').map(call => call.args)), names.map(name => [{ restore: false, name }]));
});

await check('a chosen preset that was edited, or that Lumiverse does not use', async ({ page, frame, open }) => {
  await page.evaluate(() => { window.lab.answers.useRelease = { state: 'changed' }; });
  await open('preset');
  await frame.locator('.dm-version', { hasText: 'Radiant Rays' }).getByRole('button').click();
  await frame.getByText('It was edited; you can restore it from the note at the top.').waitFor();
  // The one that was in use before is ours as well: that is no reason to take the chosen one for selected.
  await page.evaluate(() => { const { lab } = window; lab.answers.useRelease = { state: 'selected' }; lab.presets.refuses = true; });
  await frame.locator('.dm-version', { hasText: 'Experimental' }).getByRole('button').click();
  await frame.getByText('Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1 Experimental” in the presets.').waitFor();
  await frame.locator('.dm-version.active', { hasText: 'Radiant Rays' }).waitFor();
});

await both('where Character State shows can be chosen on two pages', async at => {
  const { frame } = at;
  await at.open('settings');
  const now = () => frame.locator('.people-place [aria-pressed="true"]').innerText();
  assert.equal(await now(), 'Under each reply');
  await frame.getByRole('button', { name: 'In the World State window' }).click();
  await frame.getByText('Character State is a tab of the World State window now.').waitFor();
  assert.equal(await now(), 'In the World State window');
  await frame.getByText('Character thoughts and Bonds are a tab of the World State window, from the latest reply.').waitFor();
  if (at.side === 'port') await at.shot('people-place');
  await at.go('blocks');
  assert.equal(await now(), 'In the World State window');
  await frame.getByText('A tab of the World State window.', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Under each reply' }).click();
  await frame.getByText('Character State is under each reply now.').waitFor();
  assert.equal(await now(), 'Under each reply');
  if (at.side === 'port') assert.deepEqual(await at.page.evaluate(() => window.lab.sent.filter(message => message.type === 'rw:settings-patch').map(message => (message as any).patch.dock.people)), ['window', 'reply']);
  else assert.equal(await at.page.evaluate(() => (window as any).original.st.extensionSettings.radianceWithin.dock.people), 'reply');
});

await check('Standing and the trackers of Bonds, step by step as in the original', async at => {
  const original = await visit('original');
  /** The same steps on each side, and what the page says after each. */
  const steps = async (at: Visit): Promise<string[]> => {
    const { frame } = at, seen: string[] = [], modal = frame.locator('#modal[open]');
    const note = async (where = frame.locator('.content-wrap')) => { seen.push(`${await where.innerText()}\n${JSON.stringify(await where.locator('input, select').evaluateAll((all: HTMLInputElement[]) => all.map(({ name, value, placeholder }) => [name, value, placeholder])))}`); };
    const told = (text: string) => frame.getByText(text).first().waitFor();
    await at.open();
    await at.go('bonds');
    await note();
    // Numbers by hand, Standing among them.
    await frame.locator('[data-action="bonds:person-edit"][data-name="Mira"]').click();
    await note(modal);
    await modal.locator('[data-bond-field="Standing"]').fill('60');
    await modal.locator('[data-action="bonds:person-save"]').click();
    await told('Mira’s bonds are saved.');
    await note();
    // A title of one's own.
    await frame.locator('[data-action="bonds:titles"]').click();
    await modal.locator('[name="standing-title"]').last().fill('Beloved');
    await note(modal);
    await modal.locator('[data-action="bonds:titles-save"]').click();
    await told('Titles saved.');
    // The tracker editor: a rename, another maximum, one removed, a name that does not explain itself and one that does.
    await frame.locator('[data-action="bonds:trackers"]').click();
    await note(modal);
    const row = (index: number) => modal.locator('.b-tracker-row').nth(index), last = modal.locator('.b-tracker-row').last();
    await row(0).locator('[name="tracker-label"]').fill('Fondness');
    await row(0).locator('[name="tracker-about"]').fill('how fond of you they are');
    await row(1).locator('[name="tracker-max"]').fill('50');
    await row(2).locator('[data-action="bonds:tracker-remove"]').click();
    await modal.locator('[data-action="bonds:tracker-add"]').click();
    await last.locator('[name="tracker-label"]').fill('Zorble');
    await note(modal);
    await modal.locator('[data-action="bonds:trackers-save"]').click();
    await told('Say what Zorble measures, so the story knows when to move it.');
    await last.locator('[name="tracker-label"]').fill('Jealousy');
    await modal.locator('[data-action="bonds:trackers-save"]').click();
    await told('Trackers saved.');
    await note();
    if (at.side === 'port') await at.shot('bonds-trackers');
    await frame.locator('[data-action="bonds:prompt"]').click();
    await note(modal);
    await modal.locator('[data-action="close-modal"]').last().click();
    await frame.locator('[data-action="bonds:standing"]').click();
    await told('Standing is off.');
    await note();
    return seen;
  };
  const [theirs, ours] = [await steps(original), await steps(at)];
  await original.context.close();
  assert.deepEqual(ours, theirs.map(said));
});

await check('two entries joined, a phrase of one’s own and a couple made secret again, step by step as in the original', async at => {
  const original = await visit('original');
  const steps = async (at: Visit): Promise<string[]> => {
    const { frame } = at, seen: string[] = [], modal = frame.locator('#modal[open]');
    const note = async (where = frame.locator('.content-wrap')) => { seen.push(await where.innerText()); };
    const told = (text: string | RegExp) => frame.getByText(text).first().waitFor();
    await at.open();
    await at.go('bonds');
    await frame.locator('[data-action="bonds:join"][data-name="Tomas"]').click();
    await note(modal);
    await modal.locator('[data-action="bonds:join-with"][data-other="Mira"]').click();
    await note(modal);
    if (at.side === 'port') await at.shot('join');
    await modal.locator('[name="join-name"][value="Mira"]').check();
    await modal.locator('[data-action="bonds:join-save"]').click();
    await told('Tomas and Mira are one entry now: Mira.');
    await note();
    await at.go('writing');
    await frame.locator('[name="ownPhrase"]').fill('lifts his cup');
    await frame.locator('[data-action="writing:own-add"]').click();
    await frame.locator('.wc-chip', { hasText: 'lifts his cup' }).waitFor();
    await note();
    await at.go('relationships');
    await note();
    const secret = frame.locator('button', { hasText: 'Your character does not know after all' }).first();
    await secret.click();
    if (await modal.count()) { await note(modal); await modal.locator('.btn-primary, .btn.primary').last().click(); }
    await told(/Your character (?:knows nothing of them now|does not know this now)\./);
    await note();
    return seen;
  };
  const [theirs, ours] = [await steps(original), await steps(at)];
  await original.context.close();
  assert.deepEqual(ours, theirs.map(said));
});

await check('a page that does not load', async ({ page, frame, press, status, closeButton, gone, shot }) => {
  let broken = true;
  await page.route('**/workspace.html', (route: any) => broken ? route.fulfill({ status: 502, body: '' }) : route.continue());
  await press();
  await page.getByText('The workspace could not load. Check that Lumiverse is still running, then close this window and open it again.').waitFor();
  await shot('load-error');
  assert.equal(await page.evaluate(() => window.lab.shows()), false);
  problems.length = 0;
  await closeButton.click();
  await gone();
  // Nothing is held on to: it opens the next time.
  broken = false;
  await press();
  await frame.locator('.app-shell').waitFor();
  assert.equal(await status.innerText(), 'Radiance Within');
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
  assert.equal((await saves(page, 1)).length, 1);
  // The page goes on as any other: it hears of another preset.
  await frame.locator('.rail-button[data-nav="preset"]').click();
  await page.evaluate(() => { window.lab.usePreset('Radiant Rays V3.4'); });
  await frame.locator('.dm-version.active', { hasText: 'Radiant Rays' }).waitFor();
  void open;
});

await check('an unsaved chat is asked for again as it opens, and a tracker’s news for the status', async ({ page, frame, open }) => {
  await open('world');
  const openings = await page.evaluate(() => window.lab.sent.filter(message => message.type === 'rw:hello').map(message => message.type === 'rw:hello' && message.opening));
  assert.deepEqual(openings, [true], 'so that it starts from the settings of now (upstream addFrame)');
  const asked = () => page.evaluate(() => window.lab.calls.filter(call => call.method === 'publicContextStatus').length);
  await frame.locator('.app-shell').waitFor();
  await page.waitForTimeout(300);
  const before = await asked();
  await page.evaluate(() => { const { lab } = window; lab.tell({ type: 'rw:updated', chatId: lab.chat.chatId! }); });
  await page.waitForFunction((count: number) => window.lab.calls.filter(call => call.method === 'publicContextStatus').length > count, before);
});

await check('an unsaved chat’s workspace waits for the answer to its own question', async ({ page, frame, press, status, closeButton, gone }) => {
  await page.evaluate(() => window.lab.mute(true));
  await press();
  await page.waitForFunction(() => window.lab.sent.some(message => message.type === 'rw:hello'));
  const answer = (mine: boolean) => page.evaluate((mine: boolean) => {
    const { lab } = window, asked = lab.sent.find(message => message.type === 'rw:hello');
    lab.tell({ type: 'rw:snapshot', snapshot: { ...structuredClone(lab.core().snapshot), seq: lab.nextSeq() }, ...(mine && asked?.type === 'rw:hello' ? { ask: asked.ask } : {}) });
  }, mine);
  await answer(false);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('iframe').count(), 0, 'another snapshot is no answer');
  assert.equal(await page.evaluate(() => window.lab.shows()), false, 'with no page, a refusal is for the toast');
  assert.equal(await status.innerText(), 'Opening workspace…');
  const asks = () => page.evaluate(() => window.lab.sent.flatMap(message => message.type === 'rw:hello' ? [message.ask] : []));
  const [first] = await asks();
  // Closed while it waits, it holds on to nothing: it opens the next time.
  await closeButton.click();
  await gone();
  await page.evaluate(() => { window.lab.sent.length = 0; });
  await press();
  await page.waitForFunction(() => window.lab.sent.some(message => message.type === 'rw:hello'));
  assert.notEqual((await asks())[0], first, 'or the backend takes it for the first one said again, and keeps its text');
  await answer(true);
  await frame.locator('.app-shell').waitFor();
  assert.equal(await status.innerText(), 'Radiance Within');
  await page.waitForFunction(() => window.lab.shows());
});

await check('a question of the workspace that was lost is said again once the page is heard', async ({ page, frame, press, status }) => {
  await page.evaluate(() => window.lab.mute(true));
  await press();
  await page.waitForFunction(() => window.lab.sent.some(message => message.type === 'rw:hello'));
  // The line is back: the page's own question is answered, not the lost one.
  await page.evaluate(() => { const { lab } = window; lab.mute(false); lab.tell({ type: 'rw:snapshot', snapshot: { ...structuredClone(lab.core().snapshot), seq: lab.nextSeq() } }); });
  await frame.locator('.app-shell').waitFor();
  assert.equal(await status.innerText(), 'Radiance Within');
  const asked = await page.evaluate(() => window.lab.sent.filter(message => message.type === 'rw:hello').map(message => message.type === 'rw:hello' && message.ask));
  assert.equal(asked.length, 2);
  assert.equal(asked[0], asked[1], 'under the same name');
});

await check('another chat closes the workspace at once, and one asked for meanwhile waits for it', async ({ page, frame, open, press, status, gone }) => {
  await open('world');
  await page.evaluate(() => window.lab.move(true));
  await gone();
  await press();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('iframe').count(), 0);
  assert.equal(await status.innerText(), 'Opening workspace…');
  await page.evaluate(() => window.lab.move(false));
  await frame.locator('.app-shell').waitFor();
});

await check('gold is never see-through as the pointer comes to it', async ({ page, frame, open, go }) => {
  await open();
  await go('quests');
  for (const [selector, plain] of [['.btn-primary:visible', 'rgb(255, 240, 198)'], ['.rail-home', 'rgb(255, 242, 207)']] as const) {
    const gold = frame.locator(selector).first();
    const under = () => gold.evaluate((node: HTMLElement) => getComputedStyle(node).backgroundColor);
    // The plain colour it goes to stands under the gradient already, so there is nothing to fade.
    assert.equal(await under(), plain, selector);
    await gold.evaluate((node: any) => { node.faded = []; node.addEventListener('transitionrun', (event: TransitionEvent) => node.faded.push(event.propertyName)); });
    await gold.hover();
    await page.waitForTimeout(300);
    assert.equal(await under(), plain, selector);
    assert.ok(!(await gold.evaluate((node: any) => node.faded)).includes('background-color'), selector);
  }
});

await check('a portrait can be chosen', async ({ page, frame, open, shot }) => {
  await open('family');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.getByText('Add picture', { exact: true }).click()]);
  await chooser.setFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: await page.screenshot() });
  await frame.locator('.content-wrap img[src^="data:image/"]').first().waitFor();
  await shot('family-portrait');
  const last = JSON.parse((await saves(page, 1)).at(-1).value);
  assert.match(JSON.stringify(last.values['familyTree.bots']), /data:image\//, 'the picture is saved');
});

await check('on a phone', async ({ page, frame, open, shot, closeButton, gone }) => {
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
  await closeButton.click();
  await gone();
// No deviceScaleFactor: Playwright's pretended one does not reach sandboxed frames, and they come out half size.
}, 'port', { width: 390, height: 780 });

await check('on a phone the trackers of Bonds have room for their words', async ({ frame, open, shot }) => {
  await open('bonds');
  const widths = (selector: string) => frame.locator(selector).evaluateAll((all: HTMLElement[]) => all.map(one => one.getBoundingClientRect().width / one.parentElement!.getBoundingClientRect().width));
  const wide = (all: number[], what: string) => { assert.ok(all.length >= 4, what); for (const part of all) assert.ok(part > 0.8, `${what}: ${part}`); };
  wide(await widths('.b-tracker > span'), 'what a tracker measures');
  await frame.locator('.b-trackers').scrollIntoViewIfNeeded();
  await shot('phone-trackers');
  await frame.locator('[data-action="bonds:trackers"]').click();
  wide(await widths('.b-tracker-row [name="tracker-label"]'), 'the name in the editor');
  // The rest of a row stands side by side under it.
  const tops = await frame.locator('.b-tracker-row').first().locator('select, [name="tracker-max"], button').evaluateAll((all: HTMLElement[]) => all.map(one => { const { top, height } = one.getBoundingClientRect(); return top + height / 2; }));
  assert.equal(tops.length, 3);
  assert.ok(Math.max(...tops) - Math.min(...tops) < 3, `${tops}`);
  await shot('phone-tracker-editor');
}, 'port', { width: 360, height: 780 });

// What a page measures for a phone when it is drawn, it has to measure right in the sandbox frame too.
await check('on a phone the pages fit, and the map and the tree open as in the original', async at => {
  const look = async (side: Visit) => {
    const { frame } = side, seen: Record<string, unknown> = {};
    await side.open('inventory');
    for (const id of PAGES) {
      await side.go(id);
      await side.page.waitForTimeout(100);
      if (side.side === 'port' && ['inventory', 'bonds', 'relationships', 'family', 'reputation', 'settings'].includes(id)) await side.shot(`phone-fits-${id}`);
      seen[id] = await frame.locator('body').evaluate((body: HTMLElement) => {
        const map = body.querySelector<HTMLElement>('.nr-map-scroll'), tree = body.querySelector<HTMLElement>('.fd-scroll-region'), outside = [...body.querySelectorAll('.rp-inv-group, .dock-choice button, .sys-row, .b-titles li')].filter(node => { const { left, right } = node.getBoundingClientRect(); return left < 0 || right > innerWidth; });
        return { sideways: document.documentElement.scrollWidth > innerWidth, outside: outside.length,
          map: map && [map.clientWidth, map.scrollWidth, Math.round(map.scrollLeft), !!map.closest('.is-wider'), getComputedStyle(body.querySelector('.nr-map-swipe')!).display],
          tree: tree && [tree.clientWidth, tree.scrollWidth, Math.round(tree.scrollLeft), Math.round(tree.scrollTop)] };
      });
    }
    await side.go('reputation');
    await frame.locator('.rp-audience-menu > summary').click();
    seen.audiences = await frame.locator('.rp-menu').evaluate((menu: HTMLElement) => { const { left, right } = menu.getBoundingClientRect(); return left >= 0 && right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; });
    return seen;
  };
  const original = await visit('original', { width: 390, height: 844 }), [theirs, ours] = [await look(original), await look(at)] as Record<string, any>[];
  await original.context.close();
  assert.deepEqual(ours, theirs);
  for (const id of PAGES) assert.deepEqual([id, ours![id].sideways, ours![id].outside], [id, false, 0]);
  assert.ok(ours!.relationships.map && ours!.family.tree);
  assert.equal(ours!.audiences, true);
}, 'port', { width: 390, height: 844 });

// The original's 0.9.0: its window fills a phone upright and on its side, and every page fits down to 320 pixels.
await check('the smallest phone and phones on their side: the window fills the screen, and the pages fit', async at => {
  const window = (side: Visit) => side.page.locator('#radiance-within-dialog').evaluate((dialog: HTMLElement) => {
    const { x, y, width, height } = dialog.getBoundingClientRect(), style = getComputedStyle(dialog), header = dialog.querySelector('header')!;
    return { box: [x, y, width, height].map(Math.round), border: style.borderTopWidth, radius: style.borderTopLeftRadius, header: Math.round(header.getBoundingClientRect().height) };
  });
  const original = await visit('original', { width: 844, height: 390 });
  await at.page.setViewportSize({ width: 844, height: 390 });
  await original.open('world'); await at.open('world');
  assert.deepEqual(await window(at), await window(original));
  assert.deepEqual((await window(at)).box, [0, 0, 844, 390]);
  await original.context.close();
  await at.shot('side-world');
  for (const [width, height] of [[568, 320], [320, 568]] as const) {
    await at.page.setViewportSize({ width, height });
    await at.page.waitForTimeout(300);
    assert.deepEqual((await window(at)).box, [0, 0, width, height]);
    // A category chosen in the menu keeps it open, for a page to be chosen from it.
    await at.frame.locator('[data-action="mobile-nav"]:visible').first().click();
    await at.frame.locator('.rail-button[data-category="extension"]').click();
    await at.page.waitForTimeout(300);
    assert.equal(await at.frame.locator('[data-action="mobile-nav"]').first().getAttribute('aria-expanded'), 'true');
    await at.frame.locator('.nav-link[data-nav="quests"]').click();
    const slides: string[] = [];
    for (const id of PAGES) {
      await at.go(id);
      await at.page.waitForTimeout(100);
      if (await at.frame.locator('body').evaluate(() => document.documentElement.scrollWidth > innerWidth)) slides.push(id);
      if (['blocks', 'family', 'rivals'].includes(id)) await at.shot(`fits-${width}x${height}-${id}`);
    }
    assert.deepEqual([width, height, slides], [width, height, []]);
  }
}, 'port', { width: 844, height: 390 });

await browser.close();
site.stop();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
