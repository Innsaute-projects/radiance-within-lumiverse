import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
const { chromium } = await import('/opt/npm-tools/node_modules/playwright/index.mjs');
const URL_BASE = 'http://127.0.0.1:7860', lab = await connectLab();
const hide = (s: string) => `\n\n<!--\n${s}\n-->`;
const chats: string[] = [];
for (let c = 0; c < 2; c++) { const id = await lab.newChat('Review switch ' + c); await lab.script([1,2,3].map(n => `Reply ${n} of chat ${c}.${hide(`<World_Update>\nLoc: Room ${c}${n}\nMira.Mood: calm\n</World_Update>\n<Bonds_Update>\nMira.Trust: +1 (kind)\n</Bonds_Update>`)}`)); for (let n = 0; n < 3; n++) await lab.send('Go ' + n, { chatId: id }); chats.push(id); }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--js-flags=--expose-gc'] });
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
await context.addCookies(lab.cookie.split('; ').map(part => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; }));
const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', (e: Error) => errors.push(e.message));
await page.goto(`${URL_BASE}/chat/${chats[0]}`); await page.locator('.radiance-cstate').first().waitFor({ timeout: 20000 });
const cdp = await context.newCDPSession(page); const measure = async () => { await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'); const of = (n: string) => metrics.find((m: any) => m.name === n)?.value; return { listeners: of('JSEventListeners'), nodes: of('Nodes'), heapMB: +(of('JSHeapUsedSize') / 1e6).toFixed(1) }; };
await cdp.send('Performance.enable');
const go = async (id: string) => { await page.evaluate((path: string) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')); }, `/chat/${id}`); await page.waitForTimeout(900); };
for (let i = 0; i < 4; i++) await go(chats[i % 2]); console.log('after 4 switches ', await measure(), 'bars', await page.locator('.radiance-cstate').count());
for (let i = 0; i < 30; i++) await go(chats[i % 2]); console.log('after 34 switches', await measure(), 'bars', await page.locator('.radiance-cstate').count(), await page.locator('.radiance-cstate').last().innerText().then((t: string) => t.slice(0, 60)));
console.log({ errors }); await browser.close(); process.exit(0);
