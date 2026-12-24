// Through the real UI: log in, open the seeded chat, send a message, watch the reply stream in.
//   bun lab/smoke.ts [--tab "<drawer tab title>"] [--expect-system <text in the model's request>]
// Screenshots go to LAB_SHOTS. Needs `up` and `seed`; works with or without an extension installed.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { connectLab } from './api';
import { account, SHOTS, URL_BASE } from './config';

const { chromium } = createRequire('/opt/npm-tools/node_modules/')('playwright');

const option = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const tab = option('--tab'), expectSystem = option('--expect-system');

const lab = await connectLab();
const marker = `smoke-${Date.now().toString(36)}`;
const sent = `Where is the atlas? (${marker})`;
const opening = `Mira turns the key slowly (${marker}).`;
const ending = `"It was here all along (${marker} end)," she says.`;
await lab.script([{ text: `${opening} ${'The rain keeps time on the roof. '.repeat(8)}${ending}\n\n<!--\n<World_Update>\nLoc: The upper gallery\n</World_Update>\n-->`, delayMs: 150, chunkSize: 12 }]);
await lab.clearRequests();

mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e: Error) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m: any) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`console: ${m.text()}`); });
  // The seeded character and persona have no avatar, so those 404s are expected.
  page.on('response', (r: any) => { if (r.status() >= 400 && !r.url().includes('/avatar')) errors.push(`http ${r.status()} ${r.url()}`); });
  const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

  await page.goto(`${URL_BASE}/login`);
  await page.fill('#username', account().username);
  await page.fill('#password', account().password);
  for (let attempt = 0; ; attempt++) {
    const answer = page.waitForResponse((r: any) => r.url().includes('/api/auth/sign-in/'));
    await page.click('button[type=submit]');
    const res = await answer;
    if (res.status() !== 429 || attempt >= 10) break;
    // Lumiverse allows only about 8 sign-ins per 5 minutes.
    const seconds = (await res.json()).retryAfterSeconds ?? 30;
    console.log(`Sign-in limit reached, waiting ${seconds} s`);
    errors.length = 0;
    await page.waitForTimeout((seconds + 1) * 1000);
  }
  await page.waitForURL((u: URL) => !u.pathname.startsWith('/login'));
  await page.goto(`${URL_BASE}/chat/${lab.seed.chatId}`);
  const input = page.locator('[data-component="InputArea"] textarea');
  await input.waitFor({ timeout: 30_000 });
  await page.locator('[data-component$="Message"]').first().waitFor();
  await page.waitForTimeout(1500);
  await shot('1-chat');

  await input.fill(sent);
  await input.press('Enter');
  await page.getByText(opening).first().waitFor({ timeout: 30_000 });
  const early = await page.getByText(ending).count();
  await shot('2-streaming');
  await page.getByText(ending).first().waitFor({ timeout: 30_000 });
  await lab.settle(800);
  await shot('3-reply');
  if (early) throw new Error('The whole reply appeared at once: it did not stream');

  const reply = await lab.lastReply();
  if (!reply.content.includes(marker)) throw new Error('The reply in the database is not the scripted one');
  if (expectSystem) {
    const { body } = await lab.lastRequest();
    if (!body.messages.some(m => m.role === 'system' && String(m.content).includes(expectSystem))) throw new Error(`No system message with ${expectSystem} reached the model`);
    console.log(`Model request carried: ${expectSystem}`);
  }

  if (tab) {
    // Open the drawer by its handle at the right edge; the tabs in it are buttons titled by their name.
    await page.locator('button[class*="_drawerTab_"]').click();
    await page.locator(`button[title="${tab}"]`).click();
    await page.waitForTimeout(1000);
    await shot('4-tab');
  }
  console.log(`Smoke passed. Stored reply: ${reply.content.length} chars. Screenshots in ${SHOTS}`);
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0];
  await page?.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => {});
  throw error;
} finally {
  if (errors.length) console.log(`Browser errors (${errors.length}):\n  ${[...new Set(errors)].slice(0, 15).join('\n  ')}`);
  await browser.close();
  lab.close();
}
