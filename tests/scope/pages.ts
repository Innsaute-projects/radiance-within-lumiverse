// Opens every screen of the extension on the two make-believe Lumiverse pages, and gives what each one shows:
// its text, where every element stands and how it is coloured. A fixed clock and no animations, so two runs agree.
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { CHROME, CHROME_ARGS, PLAYWRIGHT } from '../../lab/config.ts';
import { serve as serveInchat } from '../inchat/serve.ts';
import { serve as serveWorkspace } from '../workspace/harness.ts';
import type { Areas } from './engine.ts';

const PAGES = ['preset', 'addons', 'writing', 'blocks', 'world', 'inventory', 'bonds', 'abilities', 'quests', 'body', 'family', 'layout', 'reputation', 'rivals', 'relationships', 'notebook', 'settings'];
const STILL = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

/** Every visible element below `root`, shadow roots too: tag, id or class, box, colours, own text. */
function look(root: Element): string {
  const out: string[] = [];
  const walk = (node: Element, depth: number) => {
    const box = node.getBoundingClientRect(), style = getComputedStyle(node);
    if (style.display === 'none' || node.tagName === 'STYLE' || node.tagName === 'SCRIPT') return;
    const own = [...node.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent!.trim()).filter(Boolean).join(' ');
    const name = `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${typeof node.className === 'string' && node.className ? `.${node.className.trim().split(/\s+/).join('.')}` : ''}`;
    out.push(`${' '.repeat(depth)}${name} [${[box.x, box.y, box.width, box.height].map(Math.round)}] ${style.color} ${style.backgroundColor} ${style.fontSize}${style.visibility === 'visible' ? '' : ' hidden'} ${own}`);
    if (node.tagName === 'svg') return;
    for (const child of [...(node.shadowRoot?.children ?? []), ...node.children]) walk(child, depth + 1);
  };
  walk(root, 0);
  return out.join('\n');
}

export async function pages(shots: string): Promise<Areas> {
  const { chromium } = await import(PLAYWRIGHT), areas: Areas = {};
  await mkdir(shots, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, args: CHROME_ARGS });
  const visit = async (url: string, size: { width: number; height: number }) => {
    const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce', timezoneId: 'UTC', locale: 'en-GB' });
    await context.clock.setFixedTime(new Date('2026-12-03T20:00:00Z'));
    const page = await context.newPage(), errors: string[] = [];
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error: Error) => errors.push(error.message));
    await page.goto(url);
    return { page, context, errors };
  };
  const keep = async (area: string, page: any, at: any) => {
    areas[area] = await at.evaluate(look);
    await page.screenshot({ path: join(shots, `${area.replace(/\W+/g, '-')}.png`) });
  };
  /** A screen that cannot be opened is a finding, and the others are still looked at. */
  const part = async (area: string, run: () => Promise<unknown>) => { try { await run(); } catch (error) { areas[area] = `could not be opened: ${String(error).split('\n')[0]}`; } };

  const workspace = async () => {
    const site = await serveWorkspace();
    await Promise.all([['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 780 }]].map(async ([device, size]: any) => {
      const { page, context, errors } = await visit(site.url, size), frame = page.frameLocator('iframe');
      await page.waitForFunction(() => 'lab' in window);
      await part(`workspace ${device}`, async () => {
        for (const id of PAGES) await part(`workspace ${device} ${id}`, async () => {
          // A fresh window for each, as from a link to that page.
          await page.evaluate((page: string) => { void window.lab.open(page); }, id);
          await frame.locator(`body[data-view="${id}"]`).waitFor({ state: 'attached' });
          await frame.locator('body').evaluate((body: HTMLElement, css: string) => { const style = body.ownerDocument.createElement('style'); style.textContent = css; body.append(style); return body.ownerDocument.fonts.ready.then(() => {}); }, STILL);
          await page.waitForTimeout(250);
          await keep(`workspace ${device} ${id}`, page, frame.locator('#app'));
          await page.reload(); await page.waitForFunction(() => 'lab' in window);
        });
      });
      areas[`workspace ${device} errors`] = errors.join('\n');
      await context.close();
    }));
    site.stop();
  };
  const inchat = async () => {
    const site = await serveInchat();
    await Promise.all([['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]].map(async ([device, size]: any) => {
      const { page, context, errors } = await visit(site.url, size);
      await page.waitForFunction(() => 'rwLab' in window);
      await page.addStyleTag({ content: STILL });
      await part(`chat ${device}`, async () => {
        await page.evaluate(() => { window.rwLab.start(); });
        await page.waitForTimeout(500);
        await keep(`chat ${device} page`, page, page.locator('body'));
        await page.evaluate(() => { for (const head of document.querySelectorAll('[data-spindle-inj-id] > div')) (head.shadowRoot?.querySelector('.radiance-cstate button, .radiance-cstate summary') as HTMLElement | null)?.click(); });
        await page.waitForTimeout(200);
        await keep(`chat ${device} Character State`, page, page.locator('.virtual'));
        await page.locator(device === 'desktop' ? '#radiance-within-hud-button' : '.action:has-text("World State")').first().evaluate((node: HTMLElement) => node.click());
        const hud = page.locator('#radiance-hud-window'), tabs = hud.locator('.rp-tab');
        await tabs.first().waitFor(); await page.waitForTimeout(200);
        for (let i = 0, count = await tabs.count(); i < count; i++) {
          const label = (await tabs.nth(i).getAttribute('data-tab')) ?? (await tabs.nth(i).innerText()).trim() ?? String(i);
          await tabs.nth(i).evaluate((node: HTMLElement) => node.click()); await page.waitForTimeout(120);
          await keep(`World State window ${device} tab ${i + 1} ${label}`, page, hud);
        }
        await page.evaluate(() => { document.querySelector('.drawer')!.classList.add('open'); for (const tell of window.rwLab.host.drawer) tell({ open: true }); });
        await page.waitForTimeout(200);
        await keep(`drawer tab ${device}`, page, page.locator('.drawer'));
      });
      areas[`chat ${device} errors`] = errors.join('\n');
      await context.close();
    }));
    site.stop();
  };
  await Promise.all([workspace(), inchat()]);
  await browser.close();
  return areas;
}
export const digest = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 12);
