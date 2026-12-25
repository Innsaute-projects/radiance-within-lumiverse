// What somebody without this extension's page sees, such as a multiplayer guest.
import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
import { URL_BASE } from '/home/claude/radiance-within-lumiverse/lab/config.ts';
const { chromium } = await import('/opt/npm-tools/node_modules/playwright/index.mjs');
const lab = await connectLab(); const { extensions } = await lab.request('GET', '/spindle'), ext = extensions.find((e: any) => e.identifier === 'radiance_within');
await lab.request('POST', `/spindle/${ext.id}/disable`);
try {
  const chat = await lab.newChat('Guest view'), browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await context.addCookies(lab.cookie.split('; ').map((part: string) => { const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: URL_BASE }; }));
  const page = await context.newPage(); await page.goto(`${URL_BASE}/chat/${chat}`); await page.locator('[data-component$="Message"]').first().waitFor();
  const block = '<Notebook_Update>\nTruth+: T1 SECRETWORD sold the route.\n</Notebook_Update>';
  for (const [name, text] of [['comment', `She nods.\n\n<!--\n${block}\n-->`], ['bare', `She waves.\n\n${block}`]]) {
    await lab.script([{ text, delayMs: 60, chunkSize: 6 }]); const turn = await lab.send('Go.', { chatId: chat, wait: false }); let during = false;
    for (let i = 0; i < 25; i++) { await page.waitForTimeout(60); during ||= /SECRET/.test(await page.locator('body').innerText()); }
    await lab.finish(turn, chat); await page.waitForTimeout(500);
    console.log(name, '| seen while streaming:', during, '| in the finished reply:', /SECRETWORD/.test(await page.locator('body').innerText()));
  }
  await browser.close(); await lab.deleteChat(chat);
} finally { await lab.request('POST', `/spindle/${ext.id}/enable`); }
process.exit(0);
