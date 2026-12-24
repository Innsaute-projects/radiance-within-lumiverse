// The whole extension in a real Lumiverse: story replies in, prompts out, and the workspace in between.
//
//   bun lab/lab.ts up && bun lab/lab.ts seed && bun run build && bun lab/lab.ts install && bun tests/e2e/full.ts [screenshots]
//
// Not part of `bun test`: it needs the lab (lab/README.md), Chrome and playwright.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { connectLab } from '../../lab/api.ts';
import { URL_BASE } from '../../lab/config.ts';

const { chromium } = await import(process.env.PLAYWRIGHT ?? '/opt/npm-tools/node_modules/playwright/index.mjs');
const shots = process.argv[2] ?? '/home/claude/shots/e2e';
await mkdir(shots, { recursive: true });
const lab = await connectLab();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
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
        await page.locator('button[class*="_drawerTab_"]').click();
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
await check('a reply is tracked, and its hidden blocks leave the stored text', async () => {
  story = await lab.newChat('End to end');
  await lab.script([`Mira bars the door. The rain is louder now.${hide({
    World_Update: 'Loc: The Copper Kettle, Harrow (common room)\nClock: 21:15\nWx: Heavy rain\nMira.Mood: Worried\nMira.Outfit: Green wool dress\nOffscreen: Tomas = stable, hiding a letter',
    Inventory_Update: 'Item+: iron lantern (in the pack)\nWealth: 34 silver',
    Bonds_Update: 'Mira.Known: Affection 38, Trust 52 (old friends)',
    Notebook_Update: 'Truth+: T1 The innkeeper sold the route to the bandits.\nHidden from: Kai',
  })}`, `She pours two cups and says nothing.${hide({ World_Update: 'Clock: 21:30\nMira.Mood: Calmer' })}`]);
  const first = await lab.send('I close the shutters.', { chatId: story });
  assert.equal(first.error, undefined);
  assert.equal(first.message!.content, 'Mira bars the door. The rain is louder now.');
  assert.ok(!/World_Update|sold the route/.test(first.message!.swipes.join('')), 'no swipe holds a hidden block');
  await lab.send('"Who else is here?"', { chatId: story });
  const { ours, all, texts } = await told();
  assert.match(ours, /Copper Kettle/); assert.match(ours, /21:15/); assert.match(ours, /Heavy rain/);
  assert.match(all, /iron lantern/); assert.match(all, /34 silver/); assert.match(all, /Affection/);
  assert.match(all, /sold the route to the bandits/, 'the story keeps its own secret');
  const history = texts.filter(text => text.startsWith('Mira bars the door'));
  assert.deepEqual(history, ['Mira bars the door. The rain is louder now.'], 'the history has the plain reply');
});

await check('somebody off screen does not wake the lorebook', async () => {
  const entry = await lab.request('GET', `/world-books/${lab.seed.worldBookId}/entries`).catch(() => null);
  const lore = JSON.stringify(entry), content = /"content":"((?:[^"\\]|\\.)*)"/.exec(lore)?.[1];
  assert.ok(content, 'the lab has its Tomas entry');
  assert.ok(!(await told()).all.includes(JSON.parse(`"${content}"`)), 'Tomas was only named in a hidden block');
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

await check('another preset, and nothing is added', async () => {
  const other = await lab.request('POST', '/presets', { name: `Plain ${Date.now()}`, provider: 'loom', engine: 'classic', parameters: {}, prompt_order: [{ id: 'h', name: 'Chat History', content: '', role: 'system', enabled: true, position: 'pre_history', depth: 0, marker: 'chat_history', isLocked: false, color: null, injectionTrigger: [], group: null }], prompts: {}, metadata: {} });
  await lab.script(['Plain.']);
  await lab.send('I wait.', { chatId: story, body: { preset_id: other.id, force_preset_id: true } });
  const { all } = await told();
  assert.ok(!/<World_Update>|<Current_World_State>/.test(all));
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
