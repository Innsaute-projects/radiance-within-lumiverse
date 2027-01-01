// Runs the in-chat windows in a real Chrome, on a make-believe Lumiverse page (lumiverse.ts), and takes pictures.
//
//   bun tests/inchat/browser.ts [folder for screenshots] [only checks whose name holds this]
//
// Not part of `bun test`: it needs Chrome and playwright (CHROME and PLAYWRIGHT say where). BROWSER=firefox or webkit runs it there.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { BROWSER, launch, SHOTS } from '../../lab/config.ts';
import { mine } from '../scope/shard.ts';
import { watchNotices } from './came-in.ts';
import { serve } from './serve.ts';

const shots = process.argv[2] ?? join(SHOTS, 'inchat'), only = process.argv[3] ?? '';
await mkdir(shots, { recursive: true });
const site = await serve();
const browser = await launch();
// Playwright's WebKit, drawing without a graphics card, can take longer for one frame than a check waits, and what changed is
// drawn in the next frame. scripts/check.sh shows the line.
const webkit = BROWSER === 'webkit';
if (webkit) console.log('exception: webkit: a pause ends only after the next frame, which can come late on a busy machine');
const WIDE = { viewport: { width: 1440, height: 900 } }, PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const problems: string[] = [];
let failed = 0;

async function visit(options: object = WIDE) {
  const context = await browser.newContext(options), page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('console', (message: any) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error: Error) => problems.push(`${error.message}\n${error.stack}`));
  await page.goto(site.url);
  await page.waitForFunction(() => 'rwLab' in window);
  const pause = async (ms = 160) => { await page.waitForTimeout(ms); if (webkit) await page.evaluate(() => new Promise(done => { requestAnimationFrame(() => requestAnimationFrame(done)); })); };
  return {
    page, context, pause,
    start: async (change: object = {}, connect = true) => { await page.evaluate(([given, on]: any) => window.rwLab.start(given, on), [change, connect]); await pause(300); },
    shot: (name: string, more: object = {}) => page.screenshot({ path: join(shots, `${name}.png`), ...more }),
    bar: (id: string) => page.locator(`.row[data-message-id="${id}"] .radiance-cstate`),
    /** One letter for each message: O an open bar, c a closed one, - none. */
    bars: (): Promise<string> => page.evaluate(() => window.rwLab.back.chat().map(message => {
      const bar = [...window.rwLab.chatView.row(message.lumiId)?.querySelectorAll('[data-spindle-inj-id] > div') ?? []].map(host => host.shadowRoot?.querySelector('.radiance-cstate')).filter(Boolean);
      return bar.length > 1 ? '2' : !bar.length ? '-' : bar[0]!.classList.contains('is-open') ? 'O' : 'c';
    }).join('')),
    hud: page.locator('#radiance-hud-window:not(.is-docked)'), dock: page.locator('#radiance-hud-window.is-docked'), edge: page.locator('#radiance-dock-tab'),
    /** The World State button: at the message box, or on a phone in the Extras menu. */
    async world() { await page.locator((page.viewportSize()?.width ?? 0) > 600 ? '#radiance-within-hud-button' : '.action:has-text("World State")').click(); await page.locator('#radiance-hud-window:not(.is-docked) .rp-tab').first().waitFor(); await pause(); },
    /** Presses what something else may stand over. */
    press: (selector: string) => page.locator(selector).evaluate((node: HTMLElement) => node.click()),
    /** What has the focus: its text, or its id. */
    focused: (): Promise<string> => page.evaluate(() => { let node = document.activeElement; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement; return node?.textContent || node?.id || node?.tagName || ''; }),
    async drawer(on = true) { await page.evaluate((open: boolean) => { document.querySelector('.drawer')!.classList.toggle('open', open); for (const tell of window.rwLab.host.drawer) tell({ open }); }, on); await pause(60); },
  };
}
type Visit = Awaited<ReturnType<typeof visit>>;
async function check(name: string, run: (at: Visit) => Promise<unknown>, options?: object) {
  if (!name.includes(only) || !mine()) return;
  const at = await visit(options);
  problems.length = 0;
  const late = new Promise((_, stop) => setTimeout(() => stop(new Error('It took longer than 60 seconds.')), 60_000));
  try { await Promise.race([run(at), late]); assert.deepEqual(problems, []); console.log(`ok    ${name}`); } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error instanceof Error ? error.stack : error}`);
    await at.shot(`failed-${name.replace(/\W+/g, '-')}`).catch(() => {});
  } finally { await at.context.close(); }
}
/** The messages whose notices came in moving since this was last asked; watchNotices() first. */
const cameIn = (page: any): Promise<string[]> => page.evaluate(() => (window as any).cameIn.splice(0));
const memory = (page: any) => page.evaluate(() => JSON.parse(localStorage.getItem('radiance-within:hud-window') ?? '{}'));

// ------------------------------------------------------------ Character State --
await check('a bar under each story reply', async ({ page, start, shot, bar, bars, pause }) => {
  await start();
  assert.equal(await bars(), '--c-c-O', 'none under yours or the greeting; the newest is open');
  assert.match(await bar('m7').innerText(), /Mira[\s\S]*Frightened[\s\S]*If the blade had been a hand higher\. <b>Stop it\.<\/b> Sew\.[\s\S]*Bonds[\s\S]*you came back to her first/);
  assert.equal(await bar('m7').locator('blockquote b').count(), 0, 'what a reply says is text');
  assert.equal(await bar('m3').locator('.radiance-cstate-body').innerHTML(), '', 'a closed one is drawn when it is opened');
  assert.equal(await page.locator('.card .radiance-cstate').count(), 0, 'never in the message');
  await bar('m7').scrollIntoViewIfNeeded();
  await shot('bar-newest');
  await bar('m3').locator('.radiance-cstate-head').click();
  assert.equal(await bars(), '--O-c-O');
  await pause(500);
  const older = await bar('m3').innerText();
  assert.match(older, /He really came[\s\S]*Keep smiling[\s\S]*Trust/);
  assert.doesNotMatch(older, /came back to her first|Dorian/, 'as of that reply');
  await shot('bar-older');
  // Everyone's bonds, remembered; Edit opens the page.
  await bar('m7').locator('[data-rp-bonds="all"]').click();
  await pause();
  assert.match(await bar('m7').innerText(), /Tomas/);
  assert.equal((await memory(page)).bondsAll, true);
  await bar('m7').locator('[data-nav="bonds"]').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['bonds']);
  // The way the newest is left is how the next one comes.
  await bar('m7').locator('.radiance-cstate-head').click();
  assert.equal((await memory(page)).stateOpen, false);
});

await check('a bar Lumiverse has forgotten still goes when it is taken away', async ({ page, start, bars, pause }) => {
  await start();
  // The list is emptied and filled again: Lumiverse no longer knows what was put under the messages.
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.show([]); chatView.show(back.chat()); });
  await pause(300);
  assert.equal(await bars(), '--c-c-O');
  await page.evaluate(() => window.rwLab.back.core.setDock({ people: 'window' }));
  await pause(300);
  assert.equal(await page.locator('.radiance-cstate:not(.is-tab)').count(), 0);
});

await check('bars follow the story', async ({ page, start, bar, bars, pause }) => {
  await start();
  await bar('m3').locator('.radiance-cstate-head').click();
  await page.evaluate(() => { (window as any).kept = window.rwLab.chatView.row('m3')!.lastElementChild; });
  // Scrolled away and back: the same bar, open as it was.
  await page.evaluate(() => { window.rwLab.chatView.unmount('m3'); });
  await pause();
  // It is there before Lumiverse puts it back itself, or the row is measured without it and the chat jumps.
  assert.ok(await page.evaluate(async () => { const { chatView, back } = window.rwLab; chatView.mount(back.chat()[2]!); await null; return (window as any).kept === chatView.row('m3')!.lastElementChild; }), 'back at once');
  await pause(300);
  assert.equal(await bars(), '--O-c-O');
  assert.ok(await page.evaluate(() => (window as any).kept === window.rwLab.chatView.row('m3')!.lastElementChild));
  // Only what is on the page has a bar at first; a row that comes later gets one.
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.unmount('m5'); back.messages(4, [{ ...back.chat()[4]!, mes: back.chat()[4]!.mes.replace('One step to the left', 'One step to the right') }, ...back.chat().slice(5)]); });
  await pause();
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.mount(back.chat()[4]!); });
  await pause(300);
  await bar('m5').locator('.radiance-cstate-head').click();
  assert.match(await bar('m5').innerText(), /One step to the right/);
  // A swipe to another version, and an edit that takes the thoughts out.
  await page.evaluate(() => { const { put, back, story } = window.rwLab, last = back.chat()[6]!; put(6, [{ ...last, swipe_id: 1, send_date: '2026-12-04T10:00:00.000Z', gen_started: '2026-12-04T10:00:00.000Z', mes: `She slaps you.\n\n${story.hidden({ World_Update: ['Mira.Mood: Furious'], Bonds_Update: ['Mira.Trust: -3 (you lied about the arm)'], NPC_Inner_Chatter: ['Mira: Idiot.'] })}` }]); });
  await pause();
  const swiped = await bar('m7').innerText();
  assert.match(swiped, /Furious[\s\S]*Idiot\.[\s\S]*you lied about the arm/);
  assert.doesNotMatch(swiped, /hand higher|came back to her first/);
  // A deleted reply takes its bar along, and the one before it is the newest again.
  await page.evaluate(() => { const { put } = window.rwLab; put(5, []); });
  await pause();
  assert.equal(await bars(), '--O-O');
  assert.equal(await page.locator('.radiance-cstate').count(), 2);
  // Another chat, and back.
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.open({ chatId: 'chat-2' }, []); chatView.show([]); });
  await pause();
  assert.equal(await page.locator('.radiance-cstate').count(), 0);
  await page.evaluate(() => { const { back, chatView, story } = window.rwLab; back.open({ chatId: 'chat-1' }, story.story()); chatView.show(back.chat()); });
  await pause(300);
  assert.equal(await bars(), '--c-c-O');
});

await check('a reply that changed a title of Standing says so, above its bar', async ({ page, start, shot, pause }) => {
  await start();
  // Each message that has notices of Standing: what they say, and what stands in its part, from the top.
  const parts = () => page.evaluate(() => Object.fromEntries(window.rwLab.back.chat().flatMap(({ lumiId }) => {
    const roots = [...window.rwLab.chatView.row(lumiId)?.querySelectorAll('[data-spindle-inj-id] > div') ?? []].map(host => host.shadowRoot!), found = roots.filter(root => root.querySelector('.radiance-notice'));
    if (found.length > 1) throw new Error(`${lumiId} has its notices twice`);
    return found.map(root => [lumiId, [...[...root.querySelectorAll('.radiance-notice')].map(one => `${one.classList.contains('is-up') ? '+' : '-'} ${one.querySelector('.radiance-notice-text')!.textContent}`), ...[...root.children].filter(node => node.tagName === 'DIV').map(node => node.classList[0]!.replace('radiance-', ''))]]);
  })));
  const says = async (...lines: string[]) => { await page.evaluate((bonds: string[]) => { const { put, back, story } = window.rwLab; put(back.chat().length, [story.message(true, 'Go on.'), story.reply('She looks up.', { Bonds_Update: bonds, NPC_Inner_Chatter: ['Mira: Well then.'] })]); }, lines); await pause(300); };
  assert.deepEqual(await parts(), {}, 'points alone are no news');
  await says('Mira.Known: Standing 23 (old friends)', 'Rem.Known: Affection 12, Standing -23 (you broke her fence)');
  assert.deepEqual(await parts(), {}, 'nor is a first impression');
  await says('Mira.Standing: +3 (you kept your word)', 'Rem.Standing: -3 (you laughed at her)');
  const both = ['+ Your standing with Mira has changed to Familiar', '- Your standing with Rem has changed to Disliked', 'notices', 'cstate'];
  assert.deepEqual(await parts(), { m11: both });
  assert.equal(await page.locator('.row[data-message-id="m11"] .radiance-notice').first().getAttribute('title'), 'Was Stranger. you kept your word');
  assert.equal(await page.locator('.card .radiance-notice').count(), 0, 'never in the message');
  // It comes in once, and not again when Lumiverse puts the row back.
  await pause(900);
  await page.locator('.row[data-message-id="m11"]').scrollIntoViewIfNeeded();
  await shot('standing-notice');
  assert.equal(await page.locator('.radiance-notices.is-new').count(), 0);
  await page.evaluate(() => { window.rwLab.chatView.unmount('m11'); });
  await pause();
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.mount(back.chat().at(-1)!); });
  await pause(300);
  assert.deepEqual([await parts(), await page.locator('.radiance-notices.is-new').count()], [{ m11: both }, 0]);
  // With the bars in the window the notices stay, and the bar comes back below them.
  await page.evaluate(() => window.rwLab.back.core.setDock({ people: 'window' }));
  await pause(300);
  assert.deepEqual(await parts(), { m11: both.slice(0, 3) });
  assert.equal(await page.locator('.radiance-cstate:not(.is-tab)').count(), 0);
  await page.evaluate(() => window.rwLab.back.core.setDock({ people: 'reply' }));
  await pause(300);
  assert.deepEqual(await parts(), { m11: both });
  // Another version of the reply has its own, or none.
  const swipe = async (at: number, bonds: string[]) => { await page.evaluate(([at, bonds]: any) => { const { put, back, story } = window.rwLab, chat = back.chat(), last = chat.at(-1)!; put(chat.length - 1, [{ ...last, swipe_id: at, mes: `She waits.\n\n${story.hidden({ Bonds_Update: bonds, NPC_Inner_Chatter: ['Mira: Hm.'] })}` }]); }, [at, bonds]); await pause(300); };
  await swipe(1, ['Rem.Standing: -3 (you laughed at her)']);
  assert.deepEqual(await parts(), { m11: both.slice(1) });
  await swipe(2, ['Mira.Trust: +1 (you waited)']);
  assert.deepEqual(await parts(), {});
  assert.equal(await page.locator('.row[data-message-id="m11"] .radiance-cstate').count(), 1);
  await swipe(0, ['Mira.Standing: +3 (you kept your word)']);
  assert.deepEqual(await parts(), { m11: [both[0], 'notices', 'cstate'] });
  // While it goes on there is neither, and then it is there once.
  await page.evaluate(() => window.rwLab.back.generating(true, 'continue'));
  await pause();
  assert.deepEqual(await parts(), {});
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.deepEqual(await parts(), { m11: [both[0], 'notices', 'cstate'] });
  // Written anew it comes in again, also with the same words; going on, it did not.
  assert.equal(await page.locator('.radiance-notices.is-new').count(), 0);
  await page.evaluate(watchNotices);
  await page.evaluate(() => window.rwLab.back.generating(true, 'regenerate'));
  await pause();
  assert.deepEqual(await parts(), {});
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.deepEqual(await cameIn(page), ['m11']);
  // Another chat takes them along.
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.open({ chatId: 'chat-2' }, []); chatView.show([]); });
  await pause();
  assert.equal(await page.locator('.radiance-notices').count(), 0);
});

// Rivals, a wound, Stamina and Mana, Infamy, Fame, quests and Standing in one reply: upstream's words in upstream's order, with your answer in the first.
const TOLD = {
  Body_Update: ['Thorax: critical | bleeding | run through', 'Stamina: 28/100 | staggering', 'Mana: 8/100 | one spell too many'],
  Rivals_Update: ['Julius Juukulius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time I will be faster." | Wants: to prove himself', 'Kai.New: hostile | Cause: grudge | Tie: stranger | Said: "You took my place."'],
  Fame_Update: ['Deed: Robbed the granary | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: the miller saw it', 'Deed: Carried the elder home | Among: Harrow townsfolk | Seen as: admired | Weight: major | Source: the elder'],
  Quests_Update: ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3'],
  Bonds_Update: ['Mira.Standing: +3 (you kept your word)'], NPC_Inner_Chatter: ['Mira: Well then.'],
};
const noticesIn = (page: any, id: string): Promise<string[]> => page.evaluate((id: string) => [...window.rwLab.chatView.row(id)?.querySelectorAll('[data-spindle-inj-id] > div') ?? []].flatMap(host => [...host.shadowRoot!.querySelectorAll('.radiance-notices > *')]).map(node => node.className.split(' ')[0]!.replace('radiance-', '')), id);
const ALL = ['rival-notice', 'rival-notice', 'body-notice', 'meter-notice', 'meter-notice', 'infamy-notice', 'fame-notice', 'quest-notice', 'notice'];
/** The story goes on with this reply; first, Mira is met, so that her Standing can change, and people have heard of you: the first report is what they knew before. */
async function tells(page: any, pause: Visit['pause'], told: Record<string, string[]>) {
  await page.evaluate(() => { const { put, back, story } = window.rwLab; put(back.chat().length, [story.message(true, 'Go on.'), story.reply('She nods.', { Bonds_Update: ['Mira.Known: Standing 23 (old friends)'], Fame_Update: ['Known as: a traveller | Type: occupation | Among: Arlam villagers'] })]); });
  await pause(300);
  await page.evaluate((told: any) => { const { put, back, story } = window.rwLab; put(back.chat().length, [story.message(true, 'Go on.'), story.reply('She looks up.', told)]);
    // Lumiverse follows the end of the chat by itself.
    let area = document.querySelector<HTMLElement>('.row')!.parentElement!; while (!/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement!; area.scrollTop = area.scrollHeight; }, told);
  await pause(300);
}
await check('all notices of a reply, and your answer to a rival', async ({ page, start, shot, pause }) => {
  await start();
  await page.evaluate(watchNotices);
  await tells(page, pause, TOLD);
  assert.deepEqual(await noticesIn(page, 'm11'), ALL);
  const row = page.locator('.row[data-message-id="m11"]'), kept = () => page.evaluate(() => { const core = window.rwLab.back.core; return core.services.rivals.read() && JSON.parse(core.storage.getItem(core.currentScope()!)!).values['rivalState.data']; });
  assert.deepEqual(await cameIn(page), ['m11'], 'they come in under the reply just written');
  // The light on the fame notice runs longer than the notices move, and is not cut off.
  await page.waitForFunction(() => (window as any).cutOff.length > 0);
  assert.deepEqual(await page.evaluate(() => (window as any).cutOff), [false]);
  assert.match(await row.locator('.radiance-infamy-notice').innerText(), /^Due to your recent choices, the Arlam villagers see you as Distrusted/);
  assert.match(await row.locator('.radiance-fame-notice').innerText(), /Due to your recent goodwill, the Harrow townsfolk recognize you as Respected/);
  await row.scrollIntoViewIfNeeded();
  await row.locator('.radiance-notices').evaluate((node: HTMLElement) => node.scrollIntoView());
  await shot('notices');
  // As large as the chat's text.
  const size = () => row.locator('.radiance-fame-notice p').first().evaluate((node: Element) => getComputedStyle(node).fontSize);
  assert.equal(await size(), '14px');
  await page.evaluate(() => document.documentElement.style.setProperty('--lumiverse-font-scale', '1.5'));
  assert.equal(await size(), '21px');
  await shot('notices-large');
  await page.evaluate(() => document.documentElement.style.removeProperty('--lumiverse-font-scale'));
  // A double click answers one of them, not the one that moves up, and is saved as your own act.
  await row.locator('[data-answer="accept"]').first().dblclick();
  await pause();
  assert.deepEqual(await noticesIn(page, 'm11'), ALL.slice(1));
  assert.deepEqual(await cameIn(page), [], 'the others do not come in again');
  assert.match(JSON.stringify((await kept()).rivals ?? await kept()), /Julius Juukulius/);
  assert.equal(await page.evaluate(() => { const { back } = window.rwLab; return back.byHand.length === 1 && back.byHand[0] === back.core.currentScope() && back.sent.some(message => message.type === 'rw:store-set' && message.key === back.byHand[0]); }), true);
  await row.locator('[data-answer="deny"]').click();
  await pause();
  assert.deepEqual(await noticesIn(page, 'm11'), ALL.slice(2));
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), []);
  // The line in the pane opens the page.
  await row.locator('.radiance-infamy-notice [data-nav]').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['reputation']);
  // Another device was first: the question is back, and it is said.
  await page.evaluate(() => { const { back } = window.rwLab; back.refuse(back.byHand[0]!); });
  await pause();
  assert.match(JSON.stringify(await page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'toast'))), /were not saved/);
});

await check('a wound has its notice, whose heart beats under the newest message only', async ({ page, start, shot, pause }) => {
  const pictures: string[] = [], allMoves = (id: string): Promise<string[]> => page.evaluate((id: string) => [...window.rwLab.chatView.row(id)!.querySelectorAll('[data-spindle-inj-id] > div')].flatMap(host => host.shadowRoot!.querySelector('.radiance-notices')?.getAnimations({ subtree: true }) ?? []).map(one => (one as CSSAnimation).animationName), id);
  // Much moves at once; the beat tells which stage it is. Where none beats, nothing else may move either.
  const moves = async (id: string) => { const names = await allMoves(id), beats = names.filter(name => name.startsWith('radiance-body-beat')); return beats.length ? beats : names; };
  const parts = async (id: string) => [...new Set((await allMoves(id)).map(name => name.replace('radiance-body-', '')))].sort();
  page.on('response', (response: any) => { const name = /([\w-]+)\.webp$/.exec(response.url())?.[1]; if (name) pictures.push(`${name} ${response.status()}`); });
  const last = () => page.evaluate(() => window.rwLab.back.chat().at(-1)!.lumiId), told = (body: string[]) => tells(page, pause, { Body_Update: body });
  await start();
  assert.deepEqual([await noticesIn(page, 'm5'), await noticesIn(page, 'm7')], [['body-notice', 'meter-notice'], []], 'the cut at the ford, said once, and the breath it took');
  await page.locator('.row[data-message-id="m5"]').scrollIntoViewIfNeeded();
  await pause(300);
  const stamina = ['stamina-glow 200', 'stamina-lungs 200', 'stamina-smear 200'];
  assert.deepEqual([...new Set(pictures)].sort(), ['body-bleed-1 200', 'body-glow 200', 'body-heart 200', 'body-ink 200', ...stamina], 'only what is shown is fetched');
  await shot('body-notice-1');
  await page.evaluate(watchNotices);
  await told(['Right leg: severe | bleeding, fracture | the shin is broken']);
  const second = await last(), row = (id: string) => page.locator(`.row[data-message-id="${id}"]`);
  assert.deepEqual(await noticesIn(page, second), ['body-notice']);
  assert.match(await row(second).locator('.radiance-body-notice.is-2').innerText(), /Check Body State\. You’re at risk of dying\./);
  assert.deepEqual(await cameIn(page), [second]);
  // The heart beats for good. The notice has come in all the same, and does not again when the row is put back.
  await pause(1000);
  assert.deepEqual([await moves(second), await page.locator('.radiance-notices.is-new').count()], [['radiance-body-beat-2'], 0]);
  assert.deepEqual(await parts(second), ['beat-2', 'echo-2', 'flick-2', 'glow-2', 'part-2', 'pen', 'pump-2', 'slip-2', 'still', 'wave']);
  await row(second).scrollIntoViewIfNeeded();
  await shot('body-notice-2');
  await told(['Thorax: critical | bleeding | run through']);
  await pause(1000);
  const third = await last();
  assert.deepEqual([await moves(second), await moves(third)], [[], ['radiance-body-beat-3']]);
  assert.deepEqual(await parts(third), ['beat-3', 'echo-3', 'flick-3', 'glow-3', 'jolt-3', 'part-3', 'pen', 'pump-3', 'slip-3', 'still', 'wave']);
  await row(third).scrollIntoViewIfNeeded();
  await shot('body-notice-3');
  assert.deepEqual([...new Set(pictures)].sort(), ['body-bleed-1 200', 'body-bleed-2 200', 'body-bleed-3 200', 'body-glow 200', 'body-heart 200', 'body-ink 200', ...stamina]);
  // Scrolled away and back, it goes on as before and does not come in again.
  await cameIn(page);
  await page.evaluate((id: string) => { window.rwLab.chatView.unmount(id); }, third);
  await pause();
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.mount(back.chat().at(-1)!); });
  await pause(300);
  assert.deepEqual([await moves(third), await cameIn(page)], [['radiance-body-beat-3'], []]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await moves(third), []);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Another version of the reply has a notice of its own.
  const swipe = async (at: number, line: string) => { await page.evaluate(([at, line]: any) => { const { put, back, story } = window.rwLab, chat = back.chat(), old = chat.at(-1)!; put(chat.length - 1, [{ ...old, swipe_id: at, mes: `She waits.\n\n${story.hidden({ Body_Update: [line] })}` }]); }, [at, line]); await pause(1000); };
  await swipe(1, 'Thorax: severe | bleeding | a deep cut');
  assert.deepEqual(await moves(third), ['radiance-body-beat-2']);
  await swipe(2, 'Thorax: critical | bleeding | run through');
  assert.deepEqual(await moves(third), ['radiance-body-beat-3']);
  // Your own message is the newest too.
  await page.evaluate(() => { const { put, back, story } = window.rwLab; put(back.chat().length, [story.message(true, 'I fall.')]); });
  await pause(300);
  assert.deepEqual([await noticesIn(page, third), await moves(third)], [['body-notice'], []]);
  // Deleted, the one before it is; and a reply on its way takes its place with its first words.
  await page.evaluate(() => { const { put, back } = window.rwLab; put(back.chat().length - 1, []); });
  await pause(300);
  assert.deepEqual(await moves(third), ['radiance-body-beat-3']);
  await page.evaluate(() => { const { chatView, back, story } = window.rwLab, next = story.reply('Morning.', {}); (window as any).next = next; back.generating(true, 'normal', next.lumiId); chatView.show([...back.chat(), { ...next, mes: '' }]); });
  await pause(300);
  assert.deepEqual(await moves(third), ['radiance-body-beat-3'], 'no words yet');
  await page.evaluate(() => { window.rwLab.chatView.mount((window as any).next, 'Morn', true); });
  await pause(300);
  assert.deepEqual(await moves(third), []);
  await row(third).locator('.radiance-body-notice [data-nav]').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['body']);
});

// Stamina and Mana: one notice each under the reply that brought them past a line, or full again.
const spent = (stamina: number, mana: number) => ({ Body_Update: [`Stamina: ${stamina}/100`, `Mana: ${mana}/100`] });
/** Of each notice of Stamina and Mana under a message: its kind and stage, and its last line. */
const metersIn = (page: any, id: string): Promise<string[]> => page.evaluate((id: string) => [...window.rwLab.chatView.row(id)?.querySelectorAll('[data-spindle-inj-id] > div') ?? []].flatMap(host => [...host.shadowRoot!.querySelectorAll('.radiance-meter-notice')]).map(node => `${node.className.replace(/radiance-meter-notice| ?is-/g, ' ').trim().replace(/\s+/g, ' ')} | ${node.querySelector('small')!.textContent}`), id);
/** Width and height of each, and the width of what they stand in. */
const meterBoxes = (page: any, id: string): Promise<number[][]> => page.evaluate((id: string) => [...window.rwLab.chatView.row(id)!.querySelectorAll('[data-spindle-inj-id] > div')].flatMap(host => [...host.shadowRoot!.querySelectorAll('.radiance-meter-notice')]).map(node => [node.getBoundingClientRect().width, node.getBoundingClientRect().height, node.parentElement!.getBoundingClientRect().width].map(Math.round)), id);
/** The names of what moves in them, without the extension's prefix. */
const metersMove = (page: any, id: string): Promise<string[]> => page.evaluate((id: string) => [...new Set([...window.rwLab.chatView.row(id)!.querySelectorAll('[data-spindle-inj-id] > div')].flatMap(host => [...host.shadowRoot!.querySelectorAll('.radiance-meter-notice')]).flatMap(node => node.getAnimations({ subtree: true })).map(one => (one as CSSAnimation).animationName.replace('radiance-', '')))].sort(), id);
const METER_PICTURE = /\/(?:stamina|mana)-[\w-]+\.webp$/;
/** You go on, and this is the answer; gives its message's id. */
const answers = (page: any, told: Record<string, string[]>) => page.evaluate((told: any) => { const { put, back, story } = window.rwLab; put(back.chat().length, [story.message(true, 'Go on.'), story.reply('She watches you.', told)]); return back.chat().at(-1)!.lumiId; }, told);

await check('Stamina and Mana have their notices, with their pictures, at their height at once', async ({ page, start, shot, pause }) => {
  const pictures = new Set<string>();
  let arrive = () => {};
  const held = new Promise<void>(done => { arrive = done; });
  await page.route(METER_PICTURE, async (route: any) => { await held; await route.continue(); });
  page.on('response', (response: any) => { if (METER_PICTURE.test(response.url())) pictures.add(`${/([\w-]+)\.webp$/.exec(response.url())![1]} ${response.status()}`); });
  await start();
  await page.evaluate(watchNotices);
  // The cut at the ford already told the first stage of Stamina, so the walk begins at the second.
  await tells(page, pause, { ...spent(25, 25), Quests_Update: ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3'] });
  const first = await page.evaluate(() => window.rwLab.back.chat().at(-1)!.lumiId);
  assert.deepEqual(await noticesIn(page, first), ['meter-notice', 'meter-notice', 'quest-notice'], 'Stamina first, above the rest');
  assert.deepEqual(await metersIn(page, first), ['stamina 2 | Stamina State • 25%', 'mana 2 | Mana State • 25%']);
  assert.deepEqual(await cameIn(page), [first]);
  await pause(900);
  // Nothing of a picture has a size of its own: or the chat would jump as one arrived.
  const before = await meterBoxes(page, first);
  assert.equal(pictures.size, 0);
  arrive();
  await page.waitForLoadState('networkidle');
  await pause(300);
  assert.deepEqual(await meterBoxes(page, first), before);
  for (const [width, height, of] of before) assert.ok(width! <= of! && height! >= 108, `${width} x ${height} in ${of}`);
  assert.deepEqual(await metersMove(page, first), ['body-pen', 'body-still', 'lungs-2', 'mana-glow', 'mana-run', 'mana-spark']);
  const row = (id: string) => page.locator(`.row[data-message-id="${id}"] .radiance-notices`), look = async (id: string, name: string) => { await row(id).evaluate((node: HTMLElement) => node.scrollIntoView({ block: 'center' })); await pause(300); await shot(name); };
  await look(first, 'meters-2');
  // Each stage, and full again. Only the newest goes on moving.
  const third = await answers(page, spent(5, 5));
  await pause(1500);
  assert.deepEqual(await metersIn(page, third), ['stamina 3 | Stamina State • 5%', 'mana 3 | Mana State • 5%']);
  assert.deepEqual([await metersMove(page, first), await metersMove(page, third)], [[], ['body-pen', 'body-still', 'lungs-3', 'mana-flicker', 'mana-run', 'mana-spark']]);
  await look(third, 'meters-3');
  const full = await answers(page, spent(100, 100));
  await pause(1500);
  assert.deepEqual(await metersIn(page, full), ['stamina full | Stamina State • 100%', 'mana full | Mana State • 100%']);
  assert.match(await row(full).innerText(), /You’re at your full strength\.[\s\S]*Your arcane fuel is back at full capacity\./);
  assert.deepEqual(await metersMove(page, full), ['body-pen', 'body-still', 'lungs-full', 'mana-glow', 'mana-run', 'mana-spark']);
  await look(full, 'meters-full');
  const low = await answers(page, spent(55, 55));
  await pause(1500);
  assert.deepEqual(await metersIn(page, low), ['stamina 1 | Stamina State • 55%', 'mana 1 | Mana State • 55%']);
  assert.deepEqual(await metersMove(page, low), ['body-pen', 'body-still', 'lungs-1', 'mana-glow', 'mana-run', 'mana-spark']);
  await look(low, 'meters-1');
  await page.waitForLoadState('networkidle');
  assert.deepEqual([...pictures].sort(), ['mana-crystal', 'mana-crystal-2', 'mana-crystal-3', 'mana-glow', 'mana-smear', 'stamina-glow', 'stamina-lungs', 'stamina-smear'].map(name => `${name} 200`));
  // Less motion: nothing moves, the sparks and the running light are gone, and the trace is drawn whole.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await metersMove(page, full), []);
  assert.deepEqual(await row(low).evaluate((node: Element) => [getComputedStyle(node.querySelector('.radiance-meter-sparks')!).visibility, getComputedStyle(node.querySelector('.is-stamina .radiance-meter-line > i')!).visibility, getComputedStyle(node.querySelector('.is-stamina .radiance-meter-line')!, '::before').opacity]), ['hidden', 'hidden', '0.85']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

await check('notices of Stamina and Mana come again only where the story brings them', async ({ page, start, pause }) => {
  await start();
  await page.evaluate(watchNotices);
  await tells(page, pause, spent(25, 25));
  const low = await page.evaluate(() => window.rwLab.back.chat().at(-1)!.lumiId), both = ['stamina 2 | Stamina State • 25%', 'mana 2 | Mana State • 25%'];
  const full = await answers(page, spent(100, 100));
  await pause(1500);
  assert.deepEqual(await cameIn(page), [low, full]);
  // Scrolled away and back.
  await page.evaluate((id: string) => { window.rwLab.chatView.unmount(id); }, full);
  await pause();
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.mount(back.chat().at(-1)!); });
  await pause(300);
  assert.deepEqual([(await metersIn(page, full)).length, await cameIn(page)], [2, []]);
  // Another version of the reply brings its own, and one that brings nothing takes them away.
  const swipe = (at: number, told: Record<string, string[]>) => page.evaluate(([at, told]: any) => { const { put, back, story } = window.rwLab, chat = back.chat(), old = chat.at(-1)!; put(chat.length - 1, [{ ...old, swipe_id: at, mes: `She waits.\n\n${story.hidden(told)}` }]); }, [at, told]);
  await swipe(1, spent(5, 80));
  await pause(1500);
  assert.deepEqual([await metersIn(page, full), await cameIn(page)], [['stamina 3 | Stamina State • 5%'], [full]]);
  await swipe(2, spent(45, 55));
  await pause(300);
  assert.deepEqual([await metersIn(page, full), await noticesIn(page, full)], [[], []]);
  await swipe(3, spent(100, 100));
  await pause(1500);
  assert.equal((await metersIn(page, full)).length, 2);
  await cameIn(page);
  // The newest is deleted: the one before it moves again, and does not come in again.
  await page.evaluate(() => { const { put, back } = window.rwLab; put(back.chat().length - 2, []); });
  await pause(300);
  assert.deepEqual([await metersIn(page, low), await cameIn(page)], [both, []]);
  assert.ok((await metersMove(page, low)).includes('lungs-2'));
  // Another chat, and back: they are old news.
  const chat = await page.evaluate(() => { const { back, chatView } = window.rwLab, kept = structuredClone(back.chat()); back.open({ chatId: 'chat-2' }, []); chatView.show([]); return kept; });
  await pause();
  assert.equal(await page.locator('.radiance-notices').count(), 0);
  await page.evaluate((chat: any) => { const { back, chatView } = window.rwLab; back.open({ chatId: 'chat-1' }, chat); chatView.show(back.chat()); }, chat);
  await pause(300);
  assert.deepEqual([await metersIn(page, low), await cameIn(page)], [both, []]);
  // A reply on its way has none, and with its first words it is the newest. You sent nothing, so that the one before it was until then.
  await page.evaluate((told: any) => { const { back, chatView, story } = window.rwLab, next = story.reply('Morning.', told); (window as any).next = next; back.generating(true, 'normal', next.lumiId); chatView.show([...back.chat(), { ...next, mes: '' }]); }, spent(8, 25));
  await pause(300);
  assert.ok((await metersMove(page, low)).includes('lungs-2'), 'no words yet');
  await page.evaluate(() => { window.rwLab.chatView.mount((window as any).next, 'Morn', true); });
  await pause(300);
  const next: string = await page.evaluate(() => (window as any).next.lumiId);
  assert.deepEqual([await metersIn(page, next), await metersMove(page, low)], [[], []]);
  await page.evaluate(() => { const { put, back } = window.rwLab; put(back.chat().length, [(window as any).next]); });
  await pause(300);
  assert.deepEqual(await metersIn(page, next), [], 'not before it is finished');
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause(1500);
  assert.deepEqual([await metersIn(page, next), await cameIn(page)], [['stamina 3 | Stamina State • 8%'], [next]]);
  // Written anew, it comes in anew, also with the same words.
  await page.evaluate(() => window.rwLab.back.generating(true, 'regenerate'));
  await pause(300);
  assert.deepEqual(await metersIn(page, next), []);
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause(1500);
  assert.deepEqual([await metersIn(page, next), await cameIn(page)], [['stamina 3 | Stamina State • 8%'], [next]]);
  // The workspace's switch for Body State notices is theirs too.
  await page.evaluate(() => { const { back, story } = window.rwLab, [entry] = story.saved('chat-1', { 'bodyState.notices': false }); back.store([{ ...entry!, rev: 2 }]); });
  await pause(300);
  assert.equal(await page.locator('.radiance-meter-notice').count(), 0);
});

await check('notices of Stamina and Mana on a phone', async ({ page, start, shot, pause }) => {
  await start();
  await tells(page, pause, spent(25, 25));
  const id = await page.evaluate(() => window.rwLab.back.chat().at(-1)!.lumiId);
  for (const [width, height, of] of await meterBoxes(page, id)) assert.ok(width! <= of! && of! <= 390 && height! >= 108, `${width} x ${height} in ${of}`);
  // The light around the lungs and the crystal reaches past the notice, as in upstream: never past the chat.
  assert.equal(await page.locator('.scroller').evaluate((area: HTMLElement) => area.scrollWidth - area.clientWidth), 0);
  await page.locator(`.row[data-message-id="${id}"] .radiance-notices`).evaluate((node: HTMLElement) => node.scrollIntoView({ block: 'center' }));
  await pause(1200);
  await shot('meters-phone');
}, PHONE);

await check('an answer that cannot be saved opens the Rivals page', async ({ page, start, pause }) => {
  await start();
  await tells(page, pause, TOLD);
  await page.evaluate(() => { window.rwLab.back.core.services.rivals.answer = () => false; });
  await page.locator('.row[data-message-id="m11"] [data-answer="accept"]').first().click();
  await pause();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['rivals']);
  assert.deepEqual(await noticesIn(page, 'm11'), ALL);
  assert.deepEqual(await page.evaluate(() => window.rwLab.back.byHand), []);
});

await check('notices move only under a reply that was just written', async ({ page, start, pause }) => {
  const moving = async () => (await cameIn(page)).length, quest = { Quests_Update: ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3'] };
  await start();
  await page.evaluate(watchNotices);
  // Not in a chat that is opened: its replies are old.
  await page.evaluate((quest: any) => { const { back, chatView, story } = window.rwLab; back.open({ chatId: 'chat-3' }, [...story.story(), story.message(true, 'Go on.'), story.reply('She nods.', quest)]); chatView.show(back.chat()); }, quest);
  await pause(300);
  const last = () => page.evaluate(() => window.rwLab.back.chat().at(-1)!.lumiId);
  assert.deepEqual([await noticesIn(page, await last()), await moving()], [['quest-notice'], 0]);
  // Not after an edit by hand.
  await page.evaluate(() => { const { put, back } = window.rwLab, chat = back.chat(), old = chat.at(-1)!; put(chat.length - 1, [{ ...old, mes: old.mes.replace('Wolf hunt', 'Boar hunt') }]); });
  await pause(300);
  assert.deepEqual([await noticesIn(page, await last()), await moving()], [['quest-notice'], 0]);
  // A new version of the reply, whose text comes after the word that it is finished.
  await page.evaluate(() => window.rwLab.back.generating(true, 'swipe'));
  await pause();
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  await page.evaluate(() => { const { put, back } = window.rwLab, chat = back.chat(), old = chat.at(-1)!; put(chat.length - 1, [{ ...old, swipe_id: 1, mes: old.mes.replace('Boar hunt', 'Bear hunt') }]); });
  await pause(300);
  assert.deepEqual([await noticesIn(page, await last()), await moving()], [['quest-notice'], 1]);
});

for (const [what, thoughts] of [['with an open bar under them', TOLD.NPC_Inner_Chatter], ['without one', []]] as const) await check(`tall notices leave the end of a new reply in view, ${what}`, async ({ page, start, pause }) => {
  await start();
  const top = () => page.evaluate(() => {
    const row = [...document.querySelectorAll<HTMLElement>('.row')].at(-1)!, notices = [...row.querySelectorAll('[data-spindle-inj-id] > div')].map(host => host.shadowRoot!.querySelector('.radiance-notices')).find(Boolean)!;
    let area = row.parentElement!; while (!/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement!;
    return (notices.getBoundingClientRect().top - area.getBoundingClientRect().top) / area.clientHeight;
  });
  await tells(page, pause, { ...TOLD, NPC_Inner_Chatter: [...thoughts] });
  await pause(1800);
  const at = await top();
  assert.ok(at > 0.23 && at < 0.9, `the notices begin at ${at} of the view, so the reply above them is seen`);
});

await check('no bar while a reply is written', async ({ page, start, bars, pause }) => {
  await start();
  // The new reply's message is left out of the chat until it has text, so until then the one before it is the newest.
  const id = await page.evaluate(() => { const { put, back, story } = window.rwLab, sent = story.message(true, 'I sleep.'), next = story.reply('Morning.', { World_Update: ['Mira.Mood: Calm'], NPC_Inner_Chatter: ['Mira: He snores.'] }); (window as any).next = next; put(7, [sent]); back.generating(true, 'normal', next.lumiId); return next.lumiId; });
  await pause();
  assert.equal(await bars(), '--c-c-O-');
  // The page has its row before the backend's message: it is the newest once words of it stand there, as upstream's is.
  await page.evaluate(() => { const { chatView, back } = window.rwLab; chatView.show([...back.chat(), { ...(window as any).next, mes: '' }]); });
  await pause();
  assert.equal(await bars(), '--c-c-O-', 'no words yet');
  await page.evaluate(() => { window.rwLab.chatView.mount((window as any).next, 'Morn', true); });
  await pause();
  assert.equal(await bars(), '--c-c-c-', 'the one before it closes with its first word');
  await page.evaluate(() => { const { put } = window.rwLab; put(8, [(window as any).next]); });
  await pause();
  assert.equal(await bars(), '--c-c-c--', 'the one before it closes, and it has none before it is finished');
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.equal(await bars(), '--c-c-c-O');
  assert.match(await page.locator(`.row[data-message-id="${id}"] .radiance-cstate`).innerText(), /He snores/);
  // A quiet question to the AI, or a line it writes for you, is no story reply.
  await page.evaluate(() => window.rwLab.back.generating(true, 'impersonate'));
  await pause();
  assert.equal(await bars(), '--c-c-c-O');
});

await check('only the message being written has no bar', async ({ page, start, bars, pause }) => {
  await start();
  const bar = async (want: string, why: string) => { await pause(); assert.equal(await bars(), want, why); };
  // You sent nothing, or another member of the group answers.
  await page.evaluate(() => { const { back, put, story } = window.rwLab, one = story.message(false, 'She yawns.'), two = story.message(false, 'Tomas laughs.'); (window as any).two = two; back.generating(true, 'normal', one.lumiId); put(7, [one]); });
  await bar('--c-c-c-', 'the first one has its text and not its end');
  // The second one begins, and nobody said that the first one has ended.
  await page.evaluate(() => { const { back } = window.rwLab; back.generating(true, 'normal', (window as any).two.lumiId); });
  await bar('--c-c-cO', 'the first one is finished');
  await page.evaluate(() => { const { back, put } = window.rwLab; put(8, [(window as any).two]); back.generating(false); });
  await bar('--c-c-ccO', 'and the second one');
  // Written anew, gone on with, and another version in the background, which leaves the one you read alone.
  await page.evaluate(() => { const { put, back } = window.rwLab, last = back.chat().at(-1)!; (window as any).last = { ...last }; put(8, [{ ...last, mes: '', swipe_id: 1 }]); back.generating(true, 'swipe'); });
  await bar('--c-c-cc-', 'written anew');
  await page.evaluate(() => { const { put, back } = window.rwLab; back.generating(false); put(8, [(window as any).last]); });
  await bar('--c-c-ccO', 'stopped');
  await page.evaluate(() => window.rwLab.back.generating(true, 'continue'));
  await bar('--c-c-cc-', 'gone on with');
  await page.evaluate(() => { const { back } = window.rwLab; back.generating(false); back.generating(true, 'swipe', null); });
  await bar('--c-c-ccO', 'in the background');
});

await check('a page that comes while a reply is written', async ({ page, start, bars, hud, dock, world, pause }) => {
  // The page is loaded again, or is a second one: the snapshot names the message, with its text there or not yet.
  const begin = (written: boolean, dock: object) => page.evaluate(([written, dock]: any) => { const { story } = window.rwLab, next = story.reply('Morning.', { NPC_Inner_Chatter: ['Mira: He snores.'] }); return { messages: [...story.story(), ...(written ? [{ ...next, lumiId: 'next' }] : [])], generating: true, running: { type: 'normal', writing: 'next' }, settings: { dock } }; }, [written, dock]);
  await start(await begin(false, {}));
  assert.equal(await bars(), '--c-c-O');
  await page.evaluate(() => window.rwLab.stop());
  await start(await begin(true, {}));
  assert.equal(await bars(), '--c-c-c-');
  await page.evaluate(() => window.rwLab.stop());
  // The window and the dock show the reply before it.
  await start(await begin(true, { people: 'window' }));
  await world();
  await hud.locator('[data-rw-tab="people"]').click();
  assert.match(await hud.locator('[data-rw-panel="people"]').innerText(), /hand higher/);
  await page.evaluate(() => window.rwLab.stop());
  await start(await begin(true, { people: 'window', on: true, size: 100, side: 'right' }));
  await dock.locator('[data-rw-tab="people"]').click();
  assert.match(await dock.locator('[data-rw-panel="people"]').innerText(), /hand higher/);
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.match(await dock.locator('[data-rw-panel="people"]').innerText(), /He snores/);
});

// ------------------------------------------- Character State as a tab of the window --
const WINDOW = { settings: { dock: { people: 'window' } } };
const COLORS = { 'addons.color': true, 'dialogueColors.assignments': [{ id: 'mira', name: 'Mira', color: '#12ab9f', traits: '', avoid: '' }] };
const words = (text: string) => text.replace(/\s+/g, ' ').trim();
const setDock = (page: any, patch: object) => page.evaluate((patch: object) => { window.rwLab.back.core.setDock(patch); }, patch);

await check('Character State moves to the window and back', async ({ page, start, shot, bar, bars, hud, world, pause, focused }) => {
  await start();
  await world();
  const tabs = () => hud.locator('[data-rw-tab]').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => node.dataset.rwTab)), under = words(await bar('m7').locator('.radiance-cstate-body').innerText());
  assert.deepEqual(await tabs(), ['world', 'layout', 'inventory', 'quests', 'body', 'abilities']);
  // With the window open: the bars go and the tab comes at once.
  await setDock(page, { people: 'window' });
  await pause();
  assert.equal(await bars(), '-------');
  assert.deepEqual(await tabs(), ['world', 'people', 'layout', 'inventory', 'quests', 'body', 'abilities']);
  const tab = hud.locator('[data-rw-tab="people"]'), panel = hud.locator('[data-rw-panel="people"]');
  assert.equal(words(await tab.innerText()), 'Character State');
  await tab.click();
  assert.equal(words(await panel.innerText()), under, 'what the bar of the newest reply showed');
  await shot('window-people');
  // Its own switch keeps the focus, and is the one the bars have.
  const all = hud.locator('[data-rp-bonds="all"]'), here = hud.locator('[data-rp-bonds="here"]');
  assert.doesNotMatch(await panel.innerText(), /Tomas/);
  await all.focus(); await page.keyboard.press('Enter');
  await pause(80);
  assert.match(await panel.innerText(), /Tomas[\s\S]*Not here/i);
  assert.deepEqual([await all.getAttribute('aria-pressed'), await here.getAttribute('aria-pressed')], ['true', 'false']);
  assert.match(await focused(), /^All characters/);
  assert.equal((await memory(page)).bondsAll, true);
  await shot('window-people-all');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter');
  await pause(80);
  assert.match(await focused(), /^In this scene/);
  assert.equal((await memory(page)).bondsAll, false);
  await all.click();
  // Back under the replies: the open tab is gone, and World State stands there instead.
  await setDock(page, { people: 'reply' });
  await pause(300);
  assert.equal(await bars(), '--c-c-O');
  assert.equal(await tab.count(), 0);
  assert.equal(await hud.locator('[data-rw-panel]').getAttribute('data-rw-panel'), 'world');
  assert.match(await bar('m7').innerText(), /Tomas/, 'everyone, as chosen in the window');
  // Both Edit buttons open its page.
  await setDock(page, { people: 'window' });
  await pause();
  await tab.click();
  await panel.locator('[data-nav="bonds"]').click();
  await world();
  await tab.click();
  await hud.locator('.radiance-hud-page').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['bonds', 'bonds']);
});

await check('the tab follows the newest reply', async ({ page, start, bars, hud, world, pause }) => {
  await start(WINDOW);
  await world();
  const text = () => hud.locator('[data-rw-panel="people"]').innerText();
  await hud.locator('[data-rw-tab="people"]').click();
  // A new reply counts when it is finished.
  await page.evaluate(() => { const { put, back, story } = window.rwLab, next = story.reply('Morning.', { World_Update: ['Mira.Mood: Calm'], NPC_Inner_Chatter: ['Mira: He snores.'] }); put(7, [story.message(true, 'I sleep.')]); back.generating(true, 'normal', next.lumiId); put(8, [next]); });
  await pause();
  assert.match(await text(), /hand higher/);
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.match(await text(), /Calm[\s\S]*He snores/);
  // Written anew: Lumiverse puts an empty version in its place first, so the replaced one is gone.
  for (const type of ['swipe', 'regenerate']) {
    await page.evaluate((type: string) => { const { put, back } = window.rwLab, last = back.chat().at(-1)!; put(8, [{ ...last, mes: '', swipe_id: last.swipe_id + 1 }]); back.generating(true, type); }, type);
    await pause();
    assert.match(await text(), /hand higher/, type);
    await page.evaluate((type: string) => { const { put, back, story } = window.rwLab, last = back.chat().at(-1)!; put(8, [{ ...last, mes: story.reply('Noon.', { NPC_Inner_Chatter: [`Mira: By ${type}.`] }).mes }]); }, type);
    await pause();
    assert.match(await text(), /hand higher/, type);
    await page.evaluate(() => window.rwLab.back.generating(false));
    await pause();
    assert.match(await text(), new RegExp(`By ${type}\\.`));
  }
  // The open window is not drawn while a reply goes on, as upstream's.
  await page.evaluate(() => window.rwLab.back.generating(true, 'continue'));
  await pause();
  assert.match(await text(), /By regenerate\./);
  await page.evaluate(() => window.rwLab.back.generating(false));
  // Deleted: the one before it.
  await page.evaluate(() => { window.rwLab.put(7, []); });
  await pause();
  assert.match(await text(), /hand higher/);
  assert.equal(await bars(), '-------');
  // No reply yet, and one that says nothing of anybody.
  await page.evaluate(() => { window.rwLab.put(1, []); });
  await pause();
  assert.match(await text(), /Nothing to show yet\./);
  // Both blocks out of the stack: no tab.
  await page.evaluate(() => { const { back, story } = window.rwLab, [entry] = story.saved('chat-1', { 'blockStack.order': ['world', 'inventory'] }); back.store([{ ...entry!, rev: 2 }]); });
  await pause();
  assert.equal(await hud.locator('[data-rw-tab="people"]').count(), 0);
});

await check('Character State in the dock', async ({ page, start, shot, bars, dock, pause }) => {
  await start({ settings: { dock: { on: true, side: 'right', size: 100, people: 'window' } } });
  assert.equal(await bars(), '-------');
  const panel = dock.locator('[data-rw-panel="people"]');
  await page.locator('.composer textarea').focus();
  await dock.locator('[data-rw-tab="people"]').click();
  await pause();
  await shot('dock-people');
  await dock.locator('[data-rp-bonds="all"]').click();
  await pause();
  assert.match(await panel.innerText(), /Tomas/);
  assert.equal(await page.evaluate(() => document.activeElement!.tagName), 'TEXTAREA', 'you go on typing');
  assert.ok(await panel.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1));
  await shot('dock-people-all');
  await setDock(page, { people: 'reply' });
  await pause(300);
  assert.equal(await bars(), '--c-c-O');
  assert.equal(await dock.locator('[data-rw-tab="people"]').count(), 0);
  await setDock(page, { people: 'window' });
  await pause(300);
  assert.equal(await bars(), '-------');
  assert.equal(await dock.locator('[data-rw-tab="people"]').count(), 1);
  // While a reply is written it shows what that reply was told: written anew, the story without it; gone on with, all of it.
  await dock.locator('[data-rw-tab="people"]').click();
  const during = async (type: string, blank: boolean, want: RegExp) => {
    await page.evaluate(([type, blank]: any) => { const { put, back } = window.rwLab, last = back.chat().at(-1)!; (window as any).last = { ...last }; if (blank) put(6, [{ ...last, mes: '', swipe_id: 1 }]); back.generating(true, type); }, [type, blank]);
    await pause();
    assert.match(await panel.innerText(), want, type);
    assert.match(await dock.locator('.radiance-hud-where').innerText(), /Reply in progress/i);
    await page.evaluate(() => { const { put, back } = window.rwLab; put(6, [(window as any).last]); back.generating(false); });
    await pause();
    assert.match(await panel.innerText(), /hand higher/, type);
  };
  await during('swipe', true, /One step to the left/);
  await during('continue', false, /hand higher/);
});

await check('the place of Character State, changed while a reply is written', async ({ page, start, bars, hud, dock, world, pause }) => {
  const begin = () => page.evaluate(() => { const { put, back, story } = window.rwLab, next = story.reply('Morning.', { NPC_Inner_Chatter: ['Mira: He snores.'] }); (window as any).next = next; put(7, [story.message(true, 'I sleep.')]); back.generating(true, 'normal', next.lumiId); });
  const end = async () => { await page.evaluate(() => { const { put, back } = window.rwLab; put(8, [(window as any).next]); back.generating(false); }); await pause(300); };
  const seen = async (at: any) => [(await bars()).slice(0, 7), await at.locator('[data-rw-tab="people"]').count()];
  // Not in the background: there at once, in an open window and in one that is opened then.
  await start();
  await world();
  await begin();
  await setDock(page, { people: 'window' });
  await pause(300);
  assert.deepEqual(await seen(hud), ['-------', 1]);
  assert.match(await hud.locator('.radiance-hud-where').innerText(), /^Live$/i, 'nothing is held here');
  await hud.locator('.radiance-hud-close').click();
  await setDock(page, { people: 'reply' });
  await pause(300);
  await world();
  assert.deepEqual(await seen(hud), ['--c-c-O', 0]);
  await setDock(page, { people: 'window' });
  await pause(300);
  await hud.locator('[data-rw-tab="people"]').click();
  assert.match(await hud.locator('[data-rw-panel="people"]').innerText(), /hand higher/);
  await end();
  assert.match(await hud.locator('[data-rw-panel="people"]').innerText(), /He snores/);
  await page.evaluate(() => window.rwLab.stop());
  // In the background it shows what the reply was told, as upstream: the bars follow at once and the tab at the end.
  await start({ settings: { dock: { on: true, side: 'right', size: 100 } } });
  await begin();
  await setDock(page, { people: 'window' });
  await pause(300);
  assert.deepEqual(await seen(dock), ['-------', 0]);
  await end();
  assert.deepEqual(await seen(dock), ['-------', 1]);
});

await check('dialogue colors on the people', async ({ page, start, shot, bar, hud, world, pause }) => {
  await page.evaluate((values: any) => { const lab = window.rwLab; lab.start({ store: lab.story.saved('chat-1', values) }); }, COLORS);
  await pause(300);
  /** Who wears which color, by the class of what shows them. */
  const worn = (at: any, selector: string) => at.locator(selector).evaluateAll((nodes: HTMLElement[]) => nodes.map(node => `${node.querySelector('h3, h4, strong')!.textContent} ${node.classList.contains('has-color') ? node.style.getPropertyValue('--who') : '-'}`));
  await bar('m3').locator('.radiance-cstate-head').click();
  await pause();
  assert.deepEqual(await worn(bar('m3'), '.rp-thought'), ['Mira #12AB9F', 'Tomas #5FA8FF'], 'yours, and the story’s own for whoever has none');
  assert.deepEqual(await worn(bar('m7'), '.rp-bond-row'), ['Mira #12AB9F']);
  const frame = (node: any) => node.evaluate((node: HTMLElement) => { const { borderTopColor, backgroundImage } = getComputedStyle(node); return `${borderTopColor} ${backgroundImage} ${getComputedStyle(node.querySelector('h4')!).color}`; });
  const colored = await frame(bar('m7').locator('.rp-thought'));
  await shot('bar-colors');
  await world();
  assert.deepEqual(await worn(hud, '.rp-character:not(.rp-you)'), ['Mira #12AB9F']);
  await shot('window-colors');
  // Another color, given in the workspace, is in older bars too; and off, nobody has one.
  const save = (values: object, rev: number) => page.evaluate(([values, rev]: any) => { const { back, story } = window.rwLab, [entry] = story.saved('chat-1', values); back.store([{ ...entry!, rev }]); }, [values, rev]);
  await save({ ...COLORS, 'dialogueColors.assignments': [{ ...COLORS['dialogueColors.assignments'][0], color: '#c0392b' }] }, 2);
  await pause();
  assert.deepEqual(await worn(bar('m3'), '.rp-thought'), ['Mira #C0392B', 'Tomas #5FA8FF']);
  assert.deepEqual(await worn(hud, '.rp-character:not(.rp-you)'), ['Mira #C0392B']);
  // A color the story picks later reaches the bars above it.
  await page.evaluate(() => { const { put, story } = window.rwLab; put(7, [story.reply('Tomas comes up.', { World_Update: ['Tomas.Mood: Sheepish'] }), story.message(true, 'Hm.'), story.reply('“You.”', { Colors_Update: ['Dorian = #7fd18b'], World_Update: ['Offscreen: Tomas = down in the cellar'] })]); });
  await pause();
  // The window stands over it.
  await bar('m5').locator('.radiance-cstate-head').evaluate((node: HTMLElement) => node.click());
  await pause();
  assert.deepEqual(await worn(bar('m5'), '.rp-thought'), ['Dorian #7FD18B']);
  assert.deepEqual(await worn(hud, '.rp-away > li'), ['Tomas #5FA8FF'], 'also of somebody who stepped away');
  await save({ ...COLORS, 'addons.color': false }, 3);
  await pause();
  assert.deepEqual([await worn(bar('m5'), '.rp-thought'), await worn(bar('m3'), '.rp-thought'), await worn(hud, '.rp-character:not(.rp-you)')], [['Dorian -'], ['Mira -', 'Tomas -'], ['Mira -']]);
  assert.notEqual(await frame(bar('m3').locator('.rp-thought').first()), colored);
});

await check('Standing, the sender’s own thoughts, and people met in passing', async ({ page, start, shot, bar, bars, pause }) => {
  await start();
  await page.evaluate(() => { const { put, story } = window.rwLab; put(7, [story.message(true, 'Hm.'), story.reply('She nods.', { Bonds_Update: ['Mira.Standing: +3 (you kept your word)', 'Otto.Start: Affection 3, Trust 4, Standing 2 (sold you a pipe)'], NPC_Inner_Chatter: ['He means it.'] })]); });
  await pause(300);
  const standing = bar('m9').locator('.rp-bond-row.has-standing .rw-standing');
  assert.ok(await standing.count() >= 1);
  assert.match(await bar('m9').innerText(), /Mira[\s\S]*He means it\.[\s\S]*Bonds/, 'a line without a name is the sender’s');
  const look = await standing.first().evaluate((node: HTMLElement) => { const track = node.querySelector('.rw-standing-track')!, dot = node.querySelector('.rw-standing-dot')!; return [track.getBoundingClientRect().height, dot.getBoundingClientRect().width, getComputedStyle(track, '::before').backgroundImage.startsWith('linear-gradient')]; });
  assert.deepEqual(look, [8, 14, true], 'the slider is drawn');
  await bar('m9').scrollIntoViewIfNeeded();
  await shot('bar-standing');
  const listed = async (at: any) => (await at.locator('.rp-bond-row h4').allInnerTexts()).sort();
  await bar('m9').locator('[data-rp-bonds="all"]').click();
  assert.deepEqual(await listed(bar('m9')), ['Mira', 'Otto', 'Tomas']);
  // Thirty messages later the others are left out, unless somebody gave a quest that is still open.
  const add = () => page.evaluate(() => { const { put, back, story } = window.rwLab; put(back.chat().length, Array.from({ length: 34 }, (_, n) => n % 2 ? story.message(false, `The rain goes on, ${n}.`) : story.message(true, `I wait, ${n}.`))); });
  await add();
  await pause(300);
  const last = page.locator('.row').last().locator('.radiance-cstate');
  assert.match(await bars(), /O$/);
  assert.deepEqual(await listed(last), ['Mira']);
  await page.evaluate(() => { const { back, put, story } = window.rwLab, bonds = back.core.services.bonds, history = bonds.history; bonds.history = () => ({ ...history(), askers: () => ['Otto'] }); put(back.chat().length, [story.message(true, 'Hm.'), story.message(false, 'She yawns.')]); });
  await pause(300);
  assert.deepEqual(await listed(page.locator('.radiance-cstate.is-open').last()), ['Mira', 'Otto']);
});

// ----------------------------------------------------------- World State window --
await check('the World State window', async ({ page, start, shot, hud, world, pause }) => {
  await start();
  await world();
  await shot('window-world');
  assert.match(await hud.innerText(), /World State[\s\S]*Live[\s\S]*23:05[\s\S]*upstairs room[\s\S]*Frightened, hiding it badly/i);
  assert.doesNotMatch(await hud.innerText(), /undefined|\[object|NaN|SillyTavern|Tomas sold/);
  for (const [tab, words] of Object.entries({ layout: /Copper Kettle · 1st floor[\s\S]*Mira/, inventory: /healing salve[\s\S]*29/i, quests: /The missing caravan/, body: /stitched and salved/, abilities: /Ember Ward/ })) {
    await hud.locator(`[data-rw-tab="${tab}"]`).click();
    await pause(80);
    assert.match(await hud.locator('.rp-panel').innerText(), words, tab);
    await shot(`window-${tab}`);
  }
  // Edit opens the open tab's page, and the window makes way.
  await hud.locator('.radiance-hud-page').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['abilities']);
  assert.equal(await hud.count(), 0);
  assert.equal(await page.locator('.widget').count(), 0);
});

await check('the room the story describes, in the window and the dock', async ({ page, start, shot, hud, dock, world, pause }) => {
  const said = (state: string) => page.evaluate((state: string) => {
    const { story, put, back } = window.rwLab, at = back.chat().length;
    put(at, [story.reply('Mira lights the lamp.', { World_Update: ['Loc: upstairs room, The Copper Kettle, Harrow'], Room_Update: ['Room: upstairs room, The Copper Kettle', 'Size: 5 x 4 m', 'Story: The innkeeper’s daughter slept here', `State: ${state}`,
      'Item: bed | far wall, left | 2 x 1.2 m', 'Item: chest | right wall', 'Item: letter | on the chest', 'Useful: letter | on the chest'] })]);
  }, state);
  const about = (at: any) => at.locator('.bl-room-about');
  const focused = () => page.evaluate(() => { let node = document.activeElement; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement; return (node as HTMLElement | null)?.dataset.action ?? ''; });
  await start();
  await said('one candle burns');
  await world();
  await hud.locator('[data-rw-tab="layout"]').click();
  await pause();
  assert.match(await about(hud).innerText(), /innkeeper’s daughter slept here[\s\S]*one candle burns[\s\S]*5 × 4 m/);
  assert.equal(await hud.locator('.bd-pin').count(), 1, 'the letter has its needle');
  await shot('window-room');
  // The view and the zoom are chosen here, and keep the focus over the redraw.
  await hud.locator('[data-action="layout:view-whole"]').click();
  await pause();
  assert.equal(await focused(), 'layout:view-whole');
  assert.equal(await hud.locator('[data-action="layout:view-whole"]').getAttribute('aria-pressed'), 'true');
  await shot('window-grounds');
  await hud.locator('[data-action="layout:zoom-in"]').click();
  await pause();
  assert.equal(await focused(), 'layout:zoom-in');
  await hud.locator('[data-action="layout:view-room"]').press('Enter');
  await pause();
  assert.equal(await focused(), 'layout:view-room');
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), [], 'choosing stays here');
  // What a reply says while it is written is not shown in the background before it is there.
  await page.evaluate(() => window.rwLab.stop());
  await start({ settings: { dock: { on: true, side: 'right', size: 100 } } });
  await said('one candle burns');
  await dock.locator('[data-rw-tab="layout"]').click();
  await page.evaluate(() => { const { back, story } = window.rwLab; back.generating(true, 'normal', story.reply('…', {}).lumiId); });
  await said('the window stands open');
  await pause(300);
  assert.match(await about(dock).innerText(), /one candle burns/);
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause(300);
  assert.match(await about(dock).innerText(), /the window stands open/);
  await shot('dock-room');
});

await check('clicks and keys in the window', async ({ page, start, hud, world, pause }) => {
  await start();
  await world();
  await hud.locator('[data-rp-fold="threads"] > summary').click();
  await pause(60);
  assert.equal((await memory(page)).folds.threads, true);
  await hud.locator('[data-rw-tab="world"]').press('End');
  assert.equal(await page.evaluate(() => (document.activeElement!.shadowRoot!.activeElement as HTMLElement).dataset.rwTab), 'abilities');
  await page.keyboard.press('ArrowRight');
  assert.equal(await hud.locator('[data-rp-fold="threads"]').getAttribute('open'), '', 'the fold stays open');
  await hud.locator('[data-rw-tab="body"]').click();
  await hud.locator('[data-action="body:layer"][data-layer="organs"]').click();
  assert.match(await hud.locator('.bs-live-layers .selected').innerText(), /organs/i);
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), [], 'choosing stays here');
  await hud.locator('[data-rw-tab="quests"]').click();
  await hud.locator('[data-action="quest:filter"]').nth(1).click();
  await pause(60);
  assert.ok(await page.evaluate(() => (document.activeElement!.shadowRoot!.activeElement as HTMLElement | null)?.dataset.action === 'quest:filter'), 'the filter keeps the focus');
  await hud.locator('[data-rw-tab="layout"]').click();
  await hud.locator('svg [data-action="layout:room-select"]').first().press('Enter');
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), []);
  await page.keyboard.press('Escape');
  await pause(60);
  assert.equal(await hud.count(), 0);
});

await check('it redraws only for a change, and keeps your place', async ({ page, start, hud, world, pause }) => {
  await start();
  await world();
  await hud.locator('[data-rw-tab="body"]').click();
  await page.evaluate(() => {
    const host = [...document.querySelectorAll('.widget *')].find(node => node.shadowRoot)!, body = host.shadowRoot!.querySelector('.radiance-hud-body')!;
    (window as any).host = host; (window as any).drawn = 0;
    new MutationObserver(changes => { (window as any).drawn += changes.filter(change => change.target === body).length; }).observe(body, { childList: true });
    host.scrollTop = 120;
    host.shadowRoot!.querySelector<HTMLElement>('[data-action="body:layer"]')!.focus({ preventScroll: true });
  });
  // Something else changed.
  await page.evaluate(() => { const { back } = window.rwLab; back.context({}); back.settings({ anything: 1 }); back.messages(7, [window.rwLab.story.message(true, 'Hm.')]); });
  await pause();
  assert.equal(await page.evaluate(() => (window as any).drawn), 0);
  await page.evaluate(() => { const { back, story } = window.rwLab; back.messages(8, [story.reply('You wince.', { Body_Update: ['Left hand: light | | grazed'] })]); });
  await pause();
  const after = await page.evaluate(() => { const { host, drawn } = window as any; return { drawn, top: host.scrollTop, focus: host.shadowRoot.activeElement?.dataset.action }; });
  assert.equal(after.drawn, 1);
  assert.equal(after.top, 120);
  assert.ok(await hud.evaluate((node: Element) => node.matches(':focus-within')), 'the focus is still in the window');
});

await check('it moves, resizes and remembers', async ({ page, start, shot, hud, world, pause }) => {
  await start();
  await world();
  const box = () => page.locator('.widget').boundingBox();
  const drag = async (x: number, y: number, by: number, down: number) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by / 2, y + down / 2, { steps: 4 }); await page.mouse.move(x + by, y + down, { steps: 4 }); await page.mouse.up(); await pause(60); };
  const first = await box();
  // The header moves it; a press in its body does not.
  await drag(first.x + 500, first.y + 300, 120, 60);
  assert.deepEqual(await box(), first);
  await drag(first.x + first.width - 2, first.y + first.height - 2, -400, -260);
  const small = await box();
  assert.ok(Math.abs(small.width - first.width + 400) < 4 && Math.abs(small.height - first.height + 260) < 4, JSON.stringify(small));
  await drag(small.x + 300, small.y + 20, -180, 90);
  const moved = await box();
  assert.ok(Math.abs(moved.x - small.x + 180) < 2 && Math.abs(moved.y - small.y - 90) < 2);
  await shot('window-small');
  await hud.locator('.radiance-hud-close').click();
  await world();
  assert.deepEqual(await box(), moved, 'it opens where it was left');
  await hud.locator('.radiance-hud-size').click();
  await pause(60);
  const large = await box();
  assert.deepEqual([large.x, large.y, large.width, large.height], [29, 27, 1382, 846], 'upstream’s 96 by 94 percent');
  await drag(large.x + 300, large.y + 20, -20, 60);
  assert.deepEqual(await box(), large, 'and it stays where it is');
  await hud.locator('.radiance-hud-size').click();
  await pause(60);
  assert.deepEqual(await box(), moved);
  // A smaller screen brings it back into view.
  await page.setViewportSize({ width: 800, height: 600 });
  await pause();
  const inside = await box();
  assert.ok(inside.x >= 0 && inside.x + inside.width <= 800 && inside.y + inside.height <= 600, JSON.stringify(inside));
  // A text in it can be selected.
  await hud.locator('.rp-scene-mood p').dblclick({ position: { x: 12, y: 8 } });
  assert.match(await page.evaluate(() => { const root: any = [...document.querySelectorAll('.widget *')].find(node => node.shadowRoot)!.shadowRoot; return String((root.getSelection?.() ?? getSelection())); }), /Quiet/);
});

await check('without ui_panels it opens as a pop-up', async ({ page, start, shot, hud, world, pause }) => {
  await page.evaluate(() => window.rwLab.host.granted.delete('ui_panels'));
  await start({ settings: { dock: { on: true } } });
  await world();
  assert.equal(await page.locator('.modal #radiance-hud-window').count(), 1);
  await shot('window-popup');
  await hud.locator('[data-rw-tab="inventory"]').click();
  assert.match(await hud.locator('.rp-panel').innerText(), /healing salve/i);
  await page.locator('.modal-head button').click();
  await pause(60);
  assert.equal(await hud.count(), 0);
  await world();
  await hud.locator('.radiance-hud-page').click();
  assert.equal(await page.locator('.modal').count(), 0);
});

await check('the preset is not in use', async ({ page, start, shot, hud, world, pause }) => {
  await start({ context: { chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira', characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: 'My <b>own</b>', presetActive: false } });
  await world();
  assert.match(await hud.innerText(), /Radiance Within is off\. The selected preset is “My <b>own<\/b>”/);
  await shot('window-off');
  await page.evaluate(() => { const { host, back, ctx } = window.rwLab, invoke = ctx.host.surfaces.invoke; ctx.host.surfaces.invoke = async (...args: any[]) => { await invoke(...args); setTimeout(() => back.context({ presetActive: true, presetName: 'Radiance Within Holo Alpha 1' }), 200); }; void host; });
  await hud.locator('[data-act="use-release"]').click();
  await page.waitForFunction(() => window.rwLab.back.calls.some(call => call.method === 'toast'));
  assert.deepEqual(await page.evaluate(() => window.rwLab.host.selected), ['preset-rw']);
  assert.deepEqual(await page.evaluate(() => window.rwLab.back.calls.at(-1)!.args), [{ kind: 'success', text: 'Radiance Within is on: its preset is selected.' }]);
  await pause();
  assert.doesNotMatch(await hud.innerText(), /is off\./);
});

await check('a chat opened while the preset is switched does not count as switched', async ({ page, start, hud, world, pause }) => {
  await start({ context: { chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira', characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: 'Default', presetActive: false } });
  await world();
  await hud.locator('[data-act="use-release"]').click();
  await page.evaluate(() => window.rwLab.back.leave());
  await pause(600);
  const said = () => page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'toast').map(call => (call.args[0] as any).kind));
  assert.deepEqual(await said(), [], 'nothing is known while the chat is on its way');
  // Longer than the choice waits (PRESET_WAIT).
  await page.waitForFunction(() => window.rwLab.back.calls.some(call => call.method === 'toast'), undefined, { timeout: 8000 });
  assert.deepEqual(await said(), ['warning']);
});

await check('the window closes as upstream’s does', async ({ page, start, hud, world, pause, press, focused }) => {
  await start();
  await world();
  // Something opened in it is closed again the next time, as long as there is no dock that shows it on.
  const more = hud.locator('[data-rp-more]:not([hidden])');
  await page.setViewportSize({ width: 700, height: 800 });
  await pause(300);
  if (await more.count()) { await more.first().click(); assert.equal(await hud.locator('.is-open[data-rp-person]').count(), 1); }
  await page.setViewportSize({ width: 1440, height: 900 });
  // The window can stand over its button.
  await press('#radiance-within-hud-button');
  await pause(60);
  assert.equal(await hud.count(), 0, 'its button closes it too');
  assert.equal(await focused(), 'radiance-within-hud-button');
  await world();
  assert.equal(await hud.locator('.is-open[data-rp-person]').count(), 0);
  // Another persona in the same chat, and another chat.
  await page.evaluate(() => window.rwLab.back.context({ personaId: 'persona-2' }));
  await pause(60);
  assert.equal(await hud.count(), 0);
  await world();
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.open({ chatId: 'chat-2' }, []); chatView.show([]); });
  await pause(60);
  assert.equal(await hud.count(), 0);
});

// ------------------------------------------------ the buttons at the message box --
await check('World State and Quick access at the message box', async ({ page, start, shot, hud, pause, press, focused }) => {
  await start();
  const quick = page.locator('#radiance-within-quick-button'), menu = page.locator('#radiance-quick-menu'), items = menu.locator('.radiance-quick-item');
  assert.deepEqual(await page.locator('.radiance-send-button').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => [node.title, node.getAttribute('aria-label')])), [['World State', 'World State'], ['Quick access: Radiance Within systems', 'Quick access: Radiance Within systems']]);
  assert.equal(await page.locator('.action:visible').count(), 0, 'not twice');
  await quick.click();
  assert.equal(await menu.locator('.radiance-quick-heading').innerText(), 'RADIANCE WITHIN');
  assert.deepEqual(await items.allInnerTexts(), ['Abilities', 'Family Tree', 'Building Layout', 'Fame & Infamy', 'Rivals', 'NPC Relationships', 'The Notebook', 'Open the whole workspace']);
  await pause(60);
  await shot('quick-menu');
  assert.equal(await focused(), 'Abilities');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(), 'Open the whole workspace');
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown');
  assert.equal(await focused(), 'Family Tree');
  await page.keyboard.press('Escape');
  assert.equal(await menu.count(), 0);
  assert.equal(await focused(), 'radiance-within-quick-button');
  await quick.click();
  await page.mouse.click(700, 100);
  assert.equal(await menu.count(), 0, 'a press beside it closes it');
  await quick.click();
  await items.nth(4).click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['rivals']);
  // The World State button makes way for the menu's page and closes the window.
  await page.locator('#radiance-within-hud-button').click();
  await hud.locator('.rp-tab').first().waitFor();
  assert.equal(await page.locator('#radiance-within-hud-button').getAttribute('aria-expanded'), 'true');
  // Off: said first, and one press switches it on.
  await page.evaluate(() => window.rwLab.back.context({ presetActive: false, presetName: 'Default' }));
  await press('#radiance-within-quick-button');
  assert.match(await menu.innerText(), /Off: the Radiance Within preset is not selected\.\s+Use the Radiance Within preset\s+Abilities/);
  await page.evaluate(() => { window.rwLab.host.presetSwitch = 'refuses'; });
  await press('#radiance-quick-menu [data-action="use-release"]');
  assert.equal(await focused(), 'radiance-within-quick-button', 'the focus is back at the button, at once');
  await page.waitForFunction(() => window.rwLab.back.calls.some(call => call.method === 'toast'));
  assert.deepEqual(await page.evaluate(() => window.rwLab.back.calls.at(-1)!.args), [{ kind: 'warning', text: 'Lumiverse did not select the preset. Pick “Radiance Within Holo Alpha 1” in the presets.' }]);
});

await check('a save that failed is said once', async ({ page, start, pause }) => {
  await start();
  const said = () => page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'toast').map(call => (call.args[0] as any).text));
  const fail = () => page.evaluate(() => window.rwLab.back.tell({ type: 'rw:store-failed', origin: 'page', key: 'k', error: 'Disk full' }));
  await fail(); await fail(); await pause(60);
  assert.deepEqual(await said(), ['Your latest changes could not be saved. Export a copy in Settings to keep them.']);
  await page.evaluate(() => window.rwLab.back.tell({ type: 'rw:store', seq: 2, entries: [{ key: 'k', value: null, rev: 1 }], origin: 'other', saved: true }));
  await pause(60);
  await fail(); await pause(60);
  assert.equal((await said()).length, 2);
  // The open workspace says it itself.
  await page.evaluate(() => { window.rwLab.workspaceOpen = true; window.rwLab.back.tell({ type: 'rw:store', seq: 3, entries: [{ key: 'k', value: null, rev: 1 }], origin: 'other', saved: true }); });
  await pause(60);
  await fail(); await pause(60);
  assert.equal((await said()).length, 2);
});

await check('a save refused after the workspace closed is said once', async ({ page, start, pause }) => {
  await start();
  const said = () => page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'toast').map(call => (call.args[0] as any).text));
  // The text and the settings of one save.
  const refuse = () => page.evaluate(() => { const { back } = window.rwLab, scope = back.core.workspaceScope()!; back.refuse(scope); back.refuse('radiance-within:preferences:user-1'); });
  await page.evaluate(() => { window.rwLab.workspaceOpen = true; });
  await refuse(); await pause(60);
  assert.deepEqual(await said(), [], 'the open workspace says it itself');
  await page.evaluate(() => { window.rwLab.workspaceOpen = false; });
  await refuse(); await pause(60);
  assert.deepEqual(await said(), ['Your latest changes in the workspace were not saved, because the same workspace was changed somewhere else first.']);
});

// ----------------------------------------------------------------- the dock --
await check('Open in the Background', async ({ page, start, shot, hud, dock, edge, pause, drawer }) => {
  await start({ settings: { dock: { on: true, side: 'right', size: 100 } } });
  await dock.locator('.rp-tab').first().waitFor();
  await pause();
  await shot('dock-right');
  const place = () => page.evaluate(() => { const box = [...document.querySelectorAll('[data-spindle-mount="chat_sidebar_right"] *')].find(node => node.shadowRoot)!.shadowRoot!.querySelector('.rw-dock')?.getBoundingClientRect(); return box ? [box.left, box.top, box.right, box.bottom].map(Math.round) : null; });
  assert.deepEqual(await place(), [1165, 3, 1437, 897], 'in what is free beside the chat');
  assert.match(await dock.innerText(), /23:05/);
  assert.equal(await dock.locator('.radiance-hud-close:visible').count(), 0, 'it has no Close, as in upstream');
  // A click in it leaves you typing.
  await page.locator('.composer textarea').focus();
  await dock.locator('[data-rw-tab="inventory"]').click();
  assert.equal(await page.evaluate(() => document.activeElement!.tagName), 'TEXTAREA');
  await dock.locator('.rp-panel').click({ position: { x: 5, y: 5 } });
  assert.equal(await page.evaluate(() => document.activeElement!.tagName), 'TEXTAREA');
  await dock.locator('[data-rw-tab="world"]').click();
  // While a reply is written it shows what that reply was told.
  await page.evaluate(() => { const { back, put, story } = window.rwLab; const next = story.reply('Morning.', { World_Update: ['Clock: 08:10', 'Wx: Clear'] }); put(7, [story.message(true, 'I sleep.')]); back.generating(true, 'normal', next.lumiId); put(8, [next]); });
  await pause();
  assert.match(await dock.innerText(), /Reply in progress[\s\S]*23:05/i);
  await shot('dock-writing');
  await page.evaluate(() => window.rwLab.back.generating(false));
  await pause();
  assert.match(await dock.innerText(), /Live[\s\S]*08:10/i);
  // Larger contents, the other side, and the large window in its place.
  await page.evaluate(() => { window.rwLab.back.settings({ dock: { on: true, side: 'left', size: 120 } }); });
  await pause(300);
  assert.deepEqual(await place(), [3, 3, 275, 897]);
  await dock.locator('[data-rw-tab="body"]').click();
  const scroll = (to?: number) => dock.evaluate((node: Element, top?: number) => { const host = (node.getRootNode() as ShadowRoot).host; if (top !== undefined) host.scrollTop = top; return host.scrollTop; }, to);
  assert.equal(await scroll(140), 140);
  await shot('dock-left-120');
  await dock.locator('.radiance-hud-size').click();
  await hud.locator('.rp-tab').first().waitFor();
  assert.equal(await hud.locator('.rp-tab.active').getAttribute('data-rw-tab'), 'body', 'enlarged, it shows the same');
  assert.equal(await dock.count(), 0, 'and stands in for the dock');
  await hud.locator('.radiance-hud-close').click();
  await dock.locator('.rp-tab').first().waitFor();
  await pause();
  assert.equal(await scroll(), 140, 'where it was left');
  // Lumiverse's drawer on its side takes its place.
  await drawer();
  assert.equal(await dock.isVisible(), false);
  await drawer(false);
  assert.equal(await dock.isVisible(), true);
  // Little room: a small tab that opens the large window. None: nothing.
  await page.setViewportSize({ width: 1200, height: 800 });
  await pause();
  assert.equal(await dock.count(), 0);
  assert.equal(await edge.innerText(), 'World State');
  await shot('dock-tab');
  await edge.click();
  await hud.locator('.rp-tab').first().waitFor();
  assert.equal(await edge.count(), 0);
  await hud.locator('.radiance-hud-close').click();
  await page.setViewportSize({ width: 900, height: 800 });
  await pause();
  assert.deepEqual([await dock.count(), await edge.count()], [0, 0]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await pause(300);
  assert.equal(await dock.count(), 1);
  // Another chat is shown from its beginning.
  await page.evaluate(() => window.rwLab.back.open({ chatId: 'chat-2' }, window.rwLab.story.story()));
  await pause(300);
  assert.equal(await scroll(), 0);
  await page.evaluate(() => { window.rwLab.back.core.setDock({ on: false }); });
  await pause();
  assert.equal(await dock.count(), 0);
});

await check('another chat closes the window and the menu at once, and the dock waits empty for its story', async ({ page, start, hud, dock, shot, pause, press }) => {
  await start({ settings: { dock: { on: true, side: 'right', size: 100 } } });
  await dock.locator('.rp-tab').first().waitFor();
  await page.locator('#radiance-within-hud-button').click();
  await hud.locator('.rp-tab').first().waitFor();
  await press('#radiance-within-quick-button');
  const menu = page.locator('#radiance-quick-menu');
  await menu.waitFor();
  // The page hears of the move before the backend has the new chat.
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.leave(); chatView.show([]); });
  await pause();
  assert.deepEqual([await hud.count(), await menu.count(), await page.locator('.radiance-cstate').count()], [0, 0, 0]);
  assert.match(await dock.innerText(), /Open a chat to see its World State\./);
  await shot('dock-between-chats');
  // Opened during the wait, the window is the new chat's and stays.
  await page.locator('#radiance-within-hud-button').click();
  await pause();
  await page.evaluate(() => { const { back, chatView, story } = window.rwLab; back.open({ chatId: 'chat-2' }, story.story()); chatView.show(back.chat()); });
  await pause(300);
  assert.equal(await hud.count(), 1);
  assert.match(await hud.innerText(), /23:05/);
});

// ----------------------------------------------------------------- the veil --
const SECRET = 'Tomas sold the caravan’s route';
const VARIANTS: Record<string, string> = {
  'a comment on its own line': `She smiles.\n\n<!--\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Ari\n</Notebook_Update>\n<Seeds_Update>\nPlanted: S1 | threat | ${SECRET}\n</Seeds_Update>\n-->`,
  'a comment after the text': `She smiles. <!-- <Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Ari\n</Notebook_Update>\n\n<Travel_Log>\nNight: ${SECRET}\n\n</Travel_Log> -->\n\nThe rain goes on.`,
  'bare tags': `She smiles.\n\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Ari\n</Notebook_Update>\n<World_Update>\nMira.Mood: Calm\n</World_Update>`,
  'bare tags in the middle': `She smiles.\n\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n\nHidden from: Ari\n</Notebook_Update>\n\nThe rain goes on.`,
  'a kind of update nobody lists': `She smiles.\n\n<Weather_Update>\nNight: ${SECRET}\n</Weather_Update>\n\nThe rain goes on.`,
  'the Blocks envelope': `She smiles.\n\n<Blocks>\n<World_Update>\nMira.Agenda: ${SECRET}\n</World_Update>\n</Blocks>`,
  'no end to the comment': `She smiles. <!--\n<Notebook_Update>\nTruth+: T1 ${SECRET}.\n</Notebook_Update>\n\n<Seeds_Update>\nPlanted: ${SECRET}\n</Seeds_Update>`,
};
const LEFT = /^She smiles\.(?:\s+The rain goes on\.)?$/;
await check('hidden blocks are never on the page while they come in', async ({ page, start }) => {
  await start();
  for (const [name, text] of Object.entries(VARIANTS)) {
    // Token by token, as it streams in; each state is looked at when it would be painted.
    const seen = await page.evaluate(async ({ text, secret }: any) => {
      const { chatView, back, put, story } = window.rwLab, at = back.chat().length;
      // The page has the new message at once, and the backend leaves it out until it has text.
      const message = story.message(false, '');
      back.generating(true, 'normal', message.lumiId);
      chatView.mount(message, '', true);
      const shown = () => (chatView.row(message.lumiId)!.querySelector('.content') as HTMLElement).innerText, bad: string[] = [];
      const words = secret.split(' ').slice(0, 2).join(' ');
      for (let end = 3; end <= text.length + 2; end += 3) {
        chatView.mount(message, text.slice(0, end), true);
        await new Promise(requestAnimationFrame);
        if (/Truth|Hidden from|Planted|Agenda|Night:|processing this|<[!A-Z]/.test(shown()) || shown().includes(words)) bad.push(shown());
      }
      // The end of the generation: Lumiverse draws the finished reply, and the backend's message comes later.
      chatView.mount(message, text, false);
      await Promise.resolve();
      if (/Truth|Hidden from|Planted|Agenda|Night:/.test(shown())) bad.push(`finished: ${shown()}`);
      back.generating(false);
      put(at, [{ ...message, mes: text }]);
      await new Promise(done => setTimeout(done, 80));
      return { bad, last: shown() };
    }, { text, secret: SECRET });
    assert.deepEqual(seen.bad, [], name);
    assert.match(seen.last.trim(), LEFT, name);
  }
});
await check('nor in a finished reply, before anything else has come', async ({ page, start }) => {
  await start();
  for (const [name, text] of Object.entries(VARIANTS)) for (const cut of [text.length, text.indexOf(SECRET) + SECRET.length, text.indexOf(SECRET) + 5]) {
    const shown = await page.evaluate(async (text: string) => {
      const { chatView, back, put, story } = window.rwLab, message = story.message(false, text);
      const read = () => (chatView.row(message.lumiId)!.querySelector('.content') as HTMLElement).innerText.trim();
      // The page has it before the backend's message: an old one that scrolls in, or the whole chat after a reload.
      chatView.show([...back.chat(), message]);
      await Promise.resolve();
      const first = read();
      chatView.unmount(message.lumiId); chatView.mount(message);
      await Promise.resolve();
      const again = read();
      // Another swipe of it, an edit, and the text as it was: the backend still knows only the last one.
      put(back.chat().length, [message]);
      chatView.mount(message, 'She smiles again.');
      await Promise.resolve();
      const edited = read();
      chatView.mount(message, text);
      await Promise.resolve();
      return { first, again, edited, back: read() };
    }, text.slice(0, cut));
    for (const text of [shown.first, shown.again, shown.back]) assert.match(text, LEFT, `${name}, ${cut}`);
    assert.equal(shown.edited, 'She smiles again.', name);
  }
});
await check('on a page that does not say what it draws', async ({ page, start, pause }) => {
  await page.evaluate(() => { window.rwLab.host.react = false; });
  await start();
  for (const [name, text] of Object.entries(VARIANTS)) {
    const cut = text.slice(0, text.indexOf(SECRET) + SECRET.length);
    const id = await page.evaluate((mes: string) => { const { back, put, story } = window.rwLab, message = story.message(false, mes); put(back.chat().length, [message]); return message.lumiId; }, cut);
    await pause(60);
    assert.match((await page.locator(`.row[data-message-id="${id}"] .content`).innerText()).trim(), LEFT, name);
  }
});
await check('ordinary text stays', async ({ page, start }) => {
  await start();
  const texts: [string, RegExp][] = [
    ['Type <!-- to open a comment, she says.', /^Type <!-- to open a comment, she says\.$/],
    ['He writes &lt;!-- x --&gt; on the slate.', /^He writes <!-- x --> on the slate\.$/],
    ['A card draws its own panel:\n\n<World_State>\nPlace: the inn\n</World_State>', /Place: the inn$/],
    ['Choose.\n\n<CYOA>\nGo left\n</CYOA>\n\n<Character_Sheet>\nName: Ari\n</Character_Sheet>', /Go left\s+Name: Ari$/],
    ['<Blocks>\n<Quest_Log>\nFind the cat 0/1\n</Quest_Log>\n</Blocks>', /^Find the cat 0\/1$/],
    ['Look.\n\n<NPC_Inner_Chatter>\nMira: Hm.\n</NPC_Inner_Chatter>', /Mira: Hm\.$/],
    // An update without its end goes with its paragraph, as in SillyTavern, and the story after it stays.
    ['She nods.\n\n<World_Update>\nLoc: The Copper Kettle\nClock: 21:15\n\nShe looks up at you.\n\nThen she smiles.', /^She nods\.\s+She looks up at you\.\s+Then she smiles\.$/],
    // A one-turn update is for the reader, whole or cut off.
    ['Look.\n\n<Blocks>\n<World_Update>\n[{"place":"the inn"}]\n</World_Update>\n</Blocks>', /^Look\.\s+\[\{"place":"the inn"\}\]$/],
    ['Look.\n\n<World_Update>\n[{"place":"the', /^Look\.\s+\[\{"place":"the$/],
  ];
  for (const [text, want] of texts) {
    const shown = await page.evaluate(async (mes: string) => { const { chatView, back, put, story } = window.rwLab; const message = story.message(false, mes); put(back.chat().length, [message]); await new Promise(done => setTimeout(done, 60));
      const area = chatView.row(message.lumiId)!.querySelector('.content') as HTMLElement, anchor = area.querySelector<HTMLElement>('[data-spindle-tag-display]')?.shadowRoot;
      return `${area.innerText}\n${[...anchor?.childNodes ?? []].filter(node => node.nodeName !== 'STYLE').map(node => node.textContent).join('')}`.trim(); }, text);
    assert.match(shown, want, text);
  }
});
await check('taken off the page, it leaves what was covered off', async ({ page, start, pause }) => {
  await start();
  const text = 'She smiles. <!-- <Notebook>\nTomas is the traitor.', whole = '<Notebook_Update>\nTomas is the traitor.';
  const ids = await page.evaluate(([text, whole]: string[]) => { const { back, put, story } = window.rwLab, one = story.message(false, text!), two = story.message(false, whole!); put(back.chat().length, [one, two]); return [one.lumiId, two.lumiId]; }, [text, whole]);
  const shown = (id: string) => page.locator(`.row[data-message-id="${id}"] .content`);
  await pause(60);
  assert.equal((await shown(ids[0]!).innerText()).trim(), 'She smiles.');
  assert.equal((await shown(ids[1]!).innerText()).trim(), '', 'covered from its first letter on');
  // What React made itself stays where it is, and shows again: here, a box around paragraphs that end in a line break.
  await page.evaluate((id: string) => { const area = document.querySelector(`.row[data-message-id="${id}"] .content`)!; area.innerHTML = '<div><p>Tomas is the traitor.</p>\n</div>'; (area.firstElementChild as any).__reactFiber$test = {}; }, ids[1]);
  await pause(60);
  await page.evaluate(() => window.rwLab.stop());
  await pause();
  assert.equal((await shown(ids[0]!).innerText()).trim(), 'She smiles.');
  assert.equal((await shown(ids[1]!).innerText()).trim(), '');
  assert.equal(await page.locator('.content [style*="display: none"]').count(), 0, 'a hidden box is not left for Lumiverse to use again');
  assert.equal(await page.evaluate((id: string) => (document.querySelector(`.row[data-message-id="${id}"] .content > div`) as HTMLElement).style.display, ids[1]), '');
  // Drawn again, by Lumiverse alone: all of it.
  await page.evaluate((id: string) => { const { chatView, back } = window.rwLab; chatView.mount(back.chat().find(message => message.lumiId === id)!, 'Tomas laughs.'); }, ids[0]);
  assert.equal((await shown(ids[0]!).innerText()).trim(), 'Tomas laughs.');
  await page.evaluate((id: string) => window.rwLab.chatView.unmount(id), ids[1]);
  await pause();
});
await check('stopped and started again on the same page, it hides nothing more', async ({ page, start, pause }) => {
  await start();
  // Twelve letters or more before the block: by those, a place is looked for when the block itself is not on the page.
  const text = 'She smiles across the table.\n\n<Notebook_Update>\ntruth: Tomas is the traitor\n\nThe rain goes on.';
  const id = await page.evaluate((mes: string) => { const { back, put, story } = window.rwLab, message = story.message(false, mes); put(back.chat().length, [message]); return message.lumiId; }, text);
  const shown = async () => (await page.locator(`.row[data-message-id="${id}"] .content`).innerText()).trim();
  const covered = /^She smiles across the table\.\s+The rain goes on\.$/;
  await pause(60);
  assert.match(await shown(), covered);
  // An update, or off and on: the page still has what the first one left, and Lumiverse does not draw it again.
  for (const again of [1, 2]) {
    await page.evaluate(() => { const { back } = window.rwLab, messages = back.chat(); window.rwLab.stop(); window.rwLab.start({ messages }); });
    await pause(300);
    assert.match(await shown(), covered, `start ${again}`);
  }
  // Drawn again from its full text.
  await page.evaluate((id: string) => { const { chatView, back } = window.rwLab, message = back.chat().find(message => message.lumiId === id)!; chatView.mount(message, `${message.mes} `); }, id);
  await pause(60);
  assert.match(await shown(), covered, 'drawn again');
});
await check('Dialogue Colors', async ({ page, start, pause }) => {
  const colors = { 'addons.color': true, 'dialogueColors.assignments': [{ id: 'mira', name: 'Mira', sourceAvatar: 'char-mira', color: '#12ab9f', traits: '', avoid: '' }] };
  await page.evaluate((values: any) => { const lab = window.rwLab; lab.start({ store: lab.story.saved('chat-1', values) }); }, colors);
  const add = (mes: string, own = false) => page.evaluate(({ mes, own }: any) => { const { back, put, story } = window.rwLab, message = story.message(own, mes); put(back.chat().length, [message]); return message.lumiId; }, { mes, own });
  const color = (id: string) => page.evaluate((id: string) => getComputedStyle(document.querySelector(`.row[data-message-id="${id}"] [class*="proseDialogue"]`)!).color, id);
  const said = await add('“Don’t wait for me.”'), told = await add('"Wait," she says.'), yours = await add('"I will."', true);
  await pause();
  assert.equal(await color(said), 'rgb(18, 171, 159)', 'one bare quotation by the card');
  assert.equal(await color(told), 'rgb(213, 179, 255)', 'not one with a narrator');
  assert.equal(await color(yours), 'rgb(213, 179, 255)');
  assert.deepEqual(await page.evaluate(() => window.rwLab.painted()), [{ assignment: 'mira', index: 7, color: '#12AB9F', before: '#D5B3FF' }], 'what the workspace is told');
  await page.evaluate(() => window.rwLab.back.context({ presetActive: false }));
  await pause();
  assert.equal(await color(said), 'rgb(213, 179, 255)', 'only while Radiance Within runs');
  assert.deepEqual(await page.evaluate(() => window.rwLab.painted()), []);
});

// ---------------------------------------------------------------- the drawer --
await check('the drawer tab', async ({ page, start, shot, drawer, pause, hud }) => {
  await page.evaluate(() => { window.rwLab.host.granted.delete('ui_panels'); });
  await start({}, false);
  await drawer();
  assert.match(await page.locator('.drawer .tab').innerText(), /Connecting/);
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.answers.missingPermissions = ['ui_panels', 'interceptor']; back.connect(); chatView.show(back.chat()); });
  const tab = page.locator('.drawer .tab');
  // A busy machine can need longer than any pause.
  await tab.getByText('Without it nothing is tracked').first().waitFor();
  assert.match(await tab.innerText(), /On in this chat[\s\S]*Holo Alpha 1[\s\S]*ui_panels[\s\S]*interceptor[\s\S]*Without it nothing is tracked/);
  await shot('drawer');
  await page.evaluate(() => { document.documentElement.classList.add('light'); });
  await shot('drawer-light');
  await page.evaluate(() => { document.documentElement.classList.remove('light'); window.rwLab.back.answers.missingPermissions = []; });
  await tab.locator('[data-do="allow"]').click();
  await pause();
  assert.doesNotMatch(await tab.innerText(), /Not allowed yet/i);
  await tab.locator('[data-page="rivals"]').click();
  await tab.locator('[data-page=""]').click();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['rivals', null]);
  // What upstream sets in its workspace is not here as well.
  assert.equal(await tab.locator('[role="switch"]').count(), 0);
  await tab.locator('[data-do="world"]').click();
  await hud.locator('.rp-tab').first().waitFor();
  await pause();
  const box = await page.locator('.widget').boundingBox();
  assert.ok(box.x >= 420, 'the window stands beside the drawer');
});
await check('the list of what is not allowed follows by itself', async ({ page, start, drawer, pause }) => {
  await start({}, false);
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.answers.missingPermissions = ['interceptor']; back.connect(); chatView.show(back.chat()); });
  await drawer();
  await pause(300);
  const tab = page.locator('.drawer .tab'), asked = () => page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'missingPermissions').length);
  assert.match(await tab.innerText(), /Not allowed yet/i);
  const before = await asked();
  // Given in Lumiverse's own list, with the tab open: the host tells the pages.
  await page.evaluate(() => { window.rwLab.back.answers.missingPermissions = []; window.rwLab.emit('SPINDLE_PERMISSION_CHANGED', { extensionId: 'another' }); });
  await pause();
  assert.equal(await asked(), before, 'not for another extension');
  await page.evaluate(() => { window.rwLab.emit('SPINDLE_PERMISSION_CHANGED', { extensionId: window.rwLab.ctx.host.extensionInstallationId }); });
  await pause();
  assert.doesNotMatch(await tab.innerText(), /Not allowed yet/i);
});
await check('the preset button', async ({ page, start, shot, drawer, pause }) => {
  const off = { chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira', characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: 'Default', presetActive: false };
  await start({ context: off });
  await drawer();
  const tab = page.locator('.drawer .tab');
  assert.match(await tab.innerText(), /Off in this chat[\s\S]*“Default”/);
  await shot('drawer-off');
  await page.evaluate(() => { window.rwLab.host.presetSwitch = 'refuses'; });
  await tab.locator('[data-do="preset"]').click();
  await tab.getByText('Pick “Radiance Within Holo Alpha 1” in the presets.').waitFor();
  await page.evaluate(() => { window.rwLab.host.presetSwitch = true; });
  // Selected, but the chat is bound to another one.
  await page.evaluate(() => { window.rwLab.back.context({ presetBound: true }); });
  await tab.locator('[data-do="preset"]').click();
  await tab.getByText('this chat still uses “Default”').waitFor();
  await page.evaluate(() => window.rwLab.back.open({ chatId: null }, []));
  await pause();
  assert.match(await tab.innerText(), /No chat is open/);
  await shot('drawer-no-chat');
});

// ------------------------------------------------------------------ a phone --
await check('on a phone', async ({ page, start, shot, bar, hud, dock, edge, world, drawer, pause }) => {
  await start({ settings: { dock: { on: true } } });
  assert.deepEqual([await dock.count(), await edge.count()], [0, 0], 'nothing over the chat');
  assert.equal(await page.locator('.radiance-send-button:visible').count(), 0, 'the message box keeps its room');
  await page.locator('.action', { hasText: 'Quick access: Radiance Within systems' }).tap();
  await page.locator('#radiance-quick-menu .radiance-quick-item').first().waitFor();
  await shot('phone-quick-menu');
  // The keyboard goes away as the menu opens, and comes: it moves with the message box. Turning the phone closes it.
  const menu = page.locator('#radiance-quick-menu'), gap = async () => { const [box, form] = [await menu.boundingBox(), await page.locator('.composer').boundingBox()]; return Math.round(form.y - box.y - box.height); };
  const above = await gap();
  for (const height of [520, 844]) {
    await page.setViewportSize({ width: 390, height });
    await pause();
    assert.deepEqual([height, await menu.count(), await gap()], [height, 1, above]);
  }
  // An iPhone lifts the message box without a word from the window.
  for (const lifted of ['280px', '']) {
    await page.evaluate((by: string) => { document.querySelector<HTMLElement>('.composer')!.style.marginBottom = by; }, lifted);
    await pause();
    assert.deepEqual([lifted, await gap()], [lifted, above]);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await pause();
  assert.equal(await menu.count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await pause();
  await page.locator('.action', { hasText: 'Quick access: Radiance Within systems' }).tap();
  await page.locator('#radiance-quick-menu .radiance-quick-item', { hasText: 'Rivals' }).tap();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), ['rivals']);
  await bar('m7').scrollIntoViewIfNeeded();
  await shot('phone-bar');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await bar('m3').locator('.radiance-cstate-head').tap();
  await pause(500);
  await shot('phone-bar-older');
  await world();
  const box = await page.locator('.widget').boundingBox();
  assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 390, 844]);
  for (const tab of ['world', 'layout', 'inventory', 'quests', 'body', 'abilities']) {
    await hud.locator(`[data-rw-tab="${tab}"]`).tap();
    await pause(80);
    await shot(`phone-${tab}`);
    const wide = await hud.evaluate((node: HTMLElement) => { const host = (node.getRootNode() as ShadowRoot).host; return host.scrollWidth - host.clientWidth; });
    assert.ok(wide <= 1, `${tab} is ${wide}px too wide`);
  }
  const close = await hud.locator('.radiance-hud-close').boundingBox();
  // Firefox measures the 40 pixels as 39.9999993.
  assert.ok(Math.round(close.width) >= 40 && Math.round(close.height) >= 40);
  await hud.locator('.radiance-hud-close').tap();
  await drawer();
  await shot('phone-drawer');
}, PHONE);

await check('Character State in the window on a phone', async ({ page, start, shot, bars, hud, world, pause }) => {
  await start({ ...WINDOW, store: await page.evaluate((values: any) => window.rwLab.story.saved('chat-1', values), COLORS) });
  assert.equal(await bars(), '-------');
  await world();
  await hud.locator('[data-rw-tab="people"]').tap();
  await pause(80);
  await shot('phone-people');
  await hud.locator('[data-rp-bonds="all"]').tap();
  await pause(80);
  assert.match(await hud.locator('[data-rw-panel="people"]').innerText(), /Tomas/);
  await shot('phone-people-all');
  const wide = await hud.evaluate((node: HTMLElement) => { const host = (node.getRootNode() as ShadowRoot).host; return host.scrollWidth - host.clientWidth; });
  assert.ok(wide <= 1, `${wide}px too wide`);
}, PHONE);

// ------------------------------------------------------ beside Megumin Suite --
// Megumin Suite 11.5 for Lumiverse: its card as blocks/render.js builds it (buildBlocksCard) in the box that
// features/blocks/chat.js hangs under a reply (wrapperFor), its button as lumi/window.js builds it (buildLauncher), and
// the few rules of style.css that decide what of them is shown.
const MEGUMIN_STYLE = `.meg-blocks { border: 1px solid #888; } .meg-blocks.meg-blocks-empty { display: none; } .meg-blocks-tabs { display: flex; } .meg-blocks.meg-blocks-shut .meg-blocks-panel { display: none; } .meg-choices { display: flex; flex-direction: column; }`;
const tab = (id: string, label: string, on = false) => `<button type="button" class="meg-blocks-tab${on ? ' active' : ''}" data-key="${id}" data-block-id="${id}" title="${label}" aria-label="${label}"><span class="meg-blocks-tab-emoji">*</span><span class="meg-blocks-tab-label">${label}</span></button>`;
const megCard = (choices: boolean) => `<div class="meg-blocks${choices ? '' : ' meg-blocks-shut'}" data-meg-blocks="1"><div class="meg-blocks-tabs">${tab('world_state', 'World State')}${choices ? tab('cyoa', 'Choices', true) : ''}<button type="button" class="meg-blocks-collapse" title="Fold">v</button></div><div class="meg-blocks-panel"><div class="meg-block-body" data-key="world_state" data-block-id="world_state" style="display: none;"><p>Tracked: the ford</p></div>${choices ? '<div class="meg-block-body meg-choices-pane" data-key="cyoa" data-block-id="cyoa"><div class="meg-choices-intro"><p>What now?</p></div><div class="meg-choices"><button type="button" class="meg-choice" data-choice="Follow the tracks"><span class="meg-choice-num">1</span><span class="meg-choice-body"><span class="meg-choice-label">Follow the tracks</span></span></button></div></div>' : ''}</div></div>`;
const EMPTY_CARD = '<div class="meg-blocks meg-blocks-empty" data-meg-blocks="1"></div>';
const BUTTON = '<button id="prompt-slot-fixed-btn" class="meg-float-btn" type="button" title="Megumin Suite" aria-label="Megumin Suite">M</button>';
/** Hangs a card under a message, as Megumin Suite does. */
const hang = (page: any, id: string, card: string) => page.evaluate(([message, html, style]: string[]) => {
  if (!document.getElementById('meg-style')) document.head.insertAdjacentHTML('beforeend', `<style id="meg-style">${style}</style>`);
  const box = window.rwLab.ctx.dom.inject(window.rwLab.chatView.row(message!)!.querySelector('[data-component="MessageContent"]'), '<div class="meg-blocks-host"></div>');
  box.classList.add('meg-blocks-inject');
  box.firstElementChild.innerHTML = html;
}, [id, card, MEGUMIN_STYLE]);

// ------------------------------------------------------- phones and tablets --
const TOUCH = { deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const SIDE = { viewport: { width: 844, height: 390 }, ...TOUCH };
const onScreen = async (page: any, selector: string) => {
  const box = await page.locator(selector).boundingBox(), view = page.viewportSize();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width + 1 && box.y + box.height <= view.height + 1, `${selector} at ${JSON.stringify(box)} on ${view.width}x${view.height}`);
};
const tooWide = (hud: any): Promise<number> => hud.evaluate((node: HTMLElement) => { const host = (node.getRootNode() as ShadowRoot).host; return host.scrollWidth - host.clientWidth; });

await check('a phone on its side: the window fills the screen, and the place from a wider one is kept', async ({ page, start, shot, hud, world, pause, drawer }) => {
  const wider = { left: 40, top: 50, width: 700, height: 500 };
  await page.evaluate((saved: any) => localStorage.setItem('radiance-within:hud-window', JSON.stringify(saved)), wider);
  await start();
  await world();
  const widget = () => page.locator('.widget').boundingBox().then((box: { x: number; y: number; width: number; height: number } | null) => [box!.x, box!.y, box!.width, box!.height].map(Math.round));
  assert.deepEqual(await widget(), [0, 0, 844, 390]);
  assert.deepEqual([await hud.locator('.radiance-hud-size').isVisible(), await hud.locator('.radiance-hud-grip').isVisible(), await page.locator('.widget [data-spindle-float-resize-handle]').isVisible()], [false, false, false]);
  // As wide as it is, it is laid out as a wide window, and upstream's own rule for a phone's window is not in it.
  assert.equal(await hud.evaluate((node: HTMLElement) => node.classList.contains('is-narrow')), false);
  assert.deepEqual(await hud.evaluate((node: HTMLElement) => { const style = getComputedStyle(node); return [style.position, Math.round(node.getBoundingClientRect().width)]; }), ['relative', 844]);
  for (const tab of ['world', 'layout', 'inventory', 'quests', 'body', 'abilities']) {
    await hud.locator(`[data-rw-tab="${tab}"]`).tap();
    await pause(80);
    assert.ok(await tooWide(hud) <= 1, `${tab} is too wide`);
    await shot(`side-${tab}`);
  }
  // Turned to a wide screen and back while it is open.
  await page.setViewportSize({ width: 1440, height: 900 });
  await pause();
  assert.deepEqual(await widget(), [40, 50, 700, 500]);
  await page.setViewportSize({ width: 844, height: 390 });
  await pause();
  assert.deepEqual(await widget(), [0, 0, 844, 390]);
  await hud.locator('.radiance-hud-close').tap();
  assert.deepEqual(await memory(page), wider);
  // Quick access stays on the screen and scrolls.
  await page.locator('#radiance-within-quick-button').tap();
  const menu = page.locator('#radiance-quick-menu');
  await menu.waitFor();
  await pause();
  await onScreen(page, '#radiance-quick-menu');
  assert.deepEqual(await menu.evaluate((node: HTMLElement) => [getComputedStyle(node).overflowY, node.scrollHeight > node.clientHeight]), ['auto', true]);
  assert.ok(Math.round((await menu.locator('.radiance-quick-item').first().boundingBox())!.height) >= 42, 'tall enough for a finger');
  await shot('side-quick-menu');
  await menu.locator('.radiance-quick-item', { hasText: 'Open the whole workspace' }).tap();
  assert.deepEqual(await page.evaluate(() => window.rwLab.opened), [null]);
  // From the drawer it opens over the drawer, not behind it.
  await drawer();
  await page.locator('.drawer-body [data-do="world"]').tap();
  await page.locator('.modal #radiance-hud-window .rp-tab').first().waitFor();
}, SIDE);

/** The phone's back gesture: Chrome gives the Escape key to the same listener, here with the focus outside the window. */
const goBack = async (page: any, pause: (ms?: number) => Promise<unknown>) => {
  await page.evaluate(() => { let node = document.activeElement as HTMLElement | null; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement as HTMLElement; node?.blur(); });
  await page.keyboard.press('Escape');
  await pause();
};
// Lumiverse takes no notice of the gesture.
await check('the phone’s back gesture closes the window', async ({ page, start, hud, world, pause }) => {
  await start();
  if (!await page.evaluate(() => 'CloseWatcher' in window)) { console.log(`exception: ${BROWSER}: no CloseWatcher, so the back gesture is the browser's own`); return; }
  await world();
  await goBack(page, pause);
  assert.equal(await hud.count(), 0);
  // One that was closed by its button listens no more, and the next one does.
  await world();
  await hud.locator('.radiance-hud-close').tap();
  await world();
  await goBack(page, pause);
  assert.equal(await hud.count(), 0);
  // Also Lumiverse's pop-up, where the window may not float.
  await page.evaluate(() => window.rwLab.host.granted.delete('ui_panels'));
  await page.locator('.action', { hasText: 'World State' }).tap();
  await page.locator('.modal #radiance-hud-window').waitFor();
  await goBack(page, pause);
  assert.equal(await page.locator('.modal').count(), 0);
  // A wide screen's window stays.
  await page.evaluate(() => window.rwLab.host.granted.add('ui_panels'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await pause();
  await world();
  await goBack(page, pause);
  assert.equal(await hud.count(), 1);
}, PHONE);

// Hidden with Lumiverse's own menu, its root leaves the page; no event says so, and Lumiverse can show it again.
await check('the back gesture is heard only by a window that is on the page', async ({ page, start, hud, world, pause }) => {
  await start();
  if (!await page.evaluate(() => 'CloseWatcher' in window)) { console.log(`exception: ${BROWSER}: no CloseWatcher`); return; }
  await page.evaluate(() => {
    const Real = (window as any).CloseWatcher, lab = window as any;
    lab.listening = 0;
    lab.CloseWatcher = class { real = new Real(); live = true; constructor() { lab.listening++; this.real.onclose = () => { this.destroy(); this.onclose?.(); }; } onclose: (() => void) | null = null; destroy() { if (this.live) lab.listening--; this.live = false; this.real.destroy(); } };
  });
  const listening = () => page.evaluate(() => (window as any).listening);
  await world();
  await pause();
  assert.equal(await listening(), 1);
  const hide = () => page.evaluate(() => { const widget = document.querySelector('.widget')!, at = widget.parentElement!; widget.remove(); (window as any).showAgain = () => at.append(widget); });
  await hide();
  await pause();
  assert.equal(await listening(), 0, 'nothing is left to swallow the next back');
  await page.evaluate(() => (window as any).showAgain());
  await pause();
  assert.equal(await listening(), 1);
  await goBack(page, pause);
  assert.equal(await hud.count(), 0);
  assert.equal(await listening(), 0);
}, PHONE);

await check('a window that fills the screen only by the UI scale hears the back gesture too', async ({ page, start, hud, pause }) => {
  await start();
  if (!await page.evaluate(() => 'CloseWatcher' in window)) { console.log(`exception: ${BROWSER}: no CloseWatcher`); return; }
  await page.evaluate(() => { window.rwLab.host.scale = 1.4; document.documentElement.style.setProperty('--lumiverse-ui-scale', '1.4'); });
  await page.locator('#radiance-within-hud-button').tap();
  await page.locator('.widget.fullscreen #radiance-hud-window').waitFor();
  await pause();
  await goBack(page, pause);
  assert.equal(await hud.count(), 0);
}, { viewport: { width: 820, height: 1180 }, ...TOUCH });

await check('the pop-up from the drawer follows the phone as it turns', async ({ page, start, shot, pause, drawer }) => {
  await start();
  await drawer();
  await page.locator('.drawer-body [data-do="world"]').tap();
  const window_ = page.locator('.modal #radiance-hud-window');
  await window_.locator('.rp-tab').first().waitFor();
  const narrow = () => window_.evaluate((node: HTMLElement) => node.classList.contains('is-narrow'));
  const height = async () => Math.round((await page.locator('.modal').boundingBox())!.height);
  assert.equal(await narrow(), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await pause();
  await shot('turned-popup');
  assert.equal(await narrow(), true);
  assert.ok(await height() > 600, `${await height()} high`);
  await page.setViewportSize({ width: 844, height: 390 });
  await pause();
  assert.equal(await narrow(), false);
  assert.ok(await height() <= 390, `${await height()} high`);
}, SIDE);

await check('Quick access stays on the screen where there is little room above the message box', async ({ page, start, shot, pause }) => {
  await start();
  const open = async (what: string) => {
    await page.locator((page.viewportSize().width > 600 ? '#radiance-within-quick-button' : '.action:has-text("Quick access")')).tap();
    const menu = page.locator('#radiance-quick-menu');
    await menu.waitFor();
    await pause();
    const box = (await menu.boundingBox())!, view = page.viewportSize();
    assert.ok(box.y >= 0 && box.y + box.height <= view.height + 1, `${what}: ${JSON.stringify(box)} on ${view.width}x${view.height}`);
    assert.equal(await menu.evaluate((node: HTMLElement) => getComputedStyle(node).overflowY), 'auto');
    // Its first entry can be reached by scrolling.
    await menu.evaluate((node: HTMLElement) => { node.scrollTop = 0; });
    assert.ok((await menu.locator('.radiance-quick-item').first().boundingBox())!.y >= 0, what);
    await shot(`little-room-${what}`);
    await menu.locator('.radiance-quick-item').first().press('Escape');
    assert.equal(await menu.count(), 0);
  };
  const draft = (height: number) => page.locator('.composer textarea').evaluate((node: HTMLElement, height: number) => { node.style.height = `${height}px`; }, height);
  await draft(300);
  await open('long-draft');
  await draft(40);
  // A keyboard leaves a low window.
  await page.setViewportSize({ width: 844, height: 160 });
  await pause();
  await open('keyboard');
  await page.setViewportSize({ width: 390, height: 360 });
  await pause();
  await draft(230);
  await open('upright-draft');
}, SIDE);

await check('phones of every size, upright and on their side, and a tablet', async ({ page, start, shot, hud, world, pause }) => {
  await start();
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [412, 915], [568, 320], [640, 360], [915, 412], [820, 1180], [1180, 820]] as const) {
    const size = `${width}x${height}`, fills = width <= 700 || width <= 1000 && height <= 500;
    await page.setViewportSize({ width, height });
    await pause();
    await world();
    const box = (await page.locator('.widget').boundingBox())!;
    if (fills) assert.deepEqual([size, box.x, box.y, box.width, box.height], [size, 0, 0, width, height]);
    else { assert.ok(box.width < width && box.height < height, `${size}: a window`); await onScreen(page, '.widget'); }
    await onScreen(page, '.radiance-hud-close');
    assert.equal(await page.locator('.widget [data-spindle-float-resize-handle]').isVisible(), !fills, size);
    for (const tab of ['world', 'layout', 'inventory', 'quests', 'body', 'abilities']) {
      await hud.locator(`[data-rw-tab="${tab}"]`).tap();
      await pause(80);
      assert.ok(await tooWide(hud) <= 1, `${size}: ${tab} is too wide`);
      if (tab === 'world' || width === 320) await shot(`size-${size}-${tab}`);
    }
    // The tabs slide sideways under a finger where they do not all fit.
    assert.deepEqual(await hud.locator('.rp-tabs').evaluate((tabs: HTMLElement) => [getComputedStyle(tabs).overflowX, tabs.getBoundingClientRect().right <= innerWidth + 1]), ['auto', true], size);
    await hud.locator('.radiance-hud-close').tap();
    await page.locator(width > 600 ? '#radiance-within-quick-button' : '.action:has-text("Quick access")').tap();
    await page.locator('#radiance-quick-menu').waitFor();
    await pause();
    await onScreen(page, '#radiance-quick-menu');
    await shot(`size-${size}-quick`);
    await page.locator('#radiance-quick-menu .radiance-quick-item').first().press('Escape');
    assert.equal(await page.locator('#radiance-quick-menu').count(), 0, size);
  }
}, PHONE);

await check('the notices and the bar on a small phone', async ({ page, start, shot, pause, bar }) => {
  await start();
  await tells(page, pause, TOLD);
  const notices = page.locator('.row[data-message-id="m11"] .radiance-notices');
  await notices.evaluate((node: HTMLElement) => node.scrollIntoView());
  await pause(1200);
  await shot('small-notices');
  assert.equal(await page.locator('.scroller').evaluate((area: HTMLElement) => area.scrollWidth - area.clientWidth), 0);
  // Where the words had a thin column between two ornaments, they have the whole width.
  assert.deepEqual(await notices.locator('.radiance-infamy-notice, .radiance-fame-notice').evaluateAll((all: HTMLElement[]) => all.map(node => getComputedStyle(node).gridTemplateColumns.split(' ').length)), [1, 1]);
  for (const answer of await notices.locator('[data-answer]').all()) assert.ok(Math.round((await answer.boundingBox())!.height) >= 38);
  // Whose bonds: both choices in one line.
  await bar('m11').locator('[data-rp-bonds]').first().scrollIntoViewIfNeeded();
  const tops = await bar('m11').locator('[data-rp-bonds]').evaluateAll((all: HTMLElement[]) => all.map(node => Math.round(node.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1, `${tops}`);
  await shot('small-bar');
}, { viewport: { width: 320, height: 640 }, ...TOUCH });

await check('a preset made of [[tags]]', async ({ page, start, shot, hud, drawer, pause }) => {
  const context = { chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira', characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: 'Radiance_Within_V1.0_Alpha', presetActive: false, presetTags: true as const };
  const NOTE = /“Radiance_Within_V1.0_Alpha” is made for SillyTavern\. Its \[\[tags\]\] are not filled in here\. Press “Use the Radiance Within preset”/, MEGUMIN = /“Megumin Suite V11 Universal” is made of \[\[tags\]\], which nothing fills in here\./;
  const said = () => page.evaluate(() => window.rwLab.back.calls.filter(call => call.method === 'toast').map(call => (call.args[0] as any).text));
  const reply = async (kind = 'normal') => { await page.evaluate((type: string) => { const { back } = window.rwLab; back.generating(true, type); back.generating(false); }, kind); await pause(); };
  await start({ context });
  await drawer();
  const tab = page.locator('.drawer .tab');
  assert.match(await tab.innerText(), NOTE);
  await shot('drawer-tags');
  assert.equal((await said()).length, 0, 'nothing before a reply');
  await reply('impersonate');
  assert.equal((await said()).length, 0, 'not a story reply');
  await reply(); await reply();
  assert.equal((await said()).length, 1, 'said once');
  assert.match((await said())[0]!, NOTE);
  // Megumin Suite fills in its own presets, and not one that goes by our name.
  await page.evaluate((button: string) => document.body.insertAdjacentHTML('beforeend', button), BUTTON);
  await page.evaluate(() => window.rwLab.back.context({ presetName: 'Megumin Suite V11 Universal' }));
  await reply();
  assert.match(await tab.innerText(), /This chat uses the preset “Megumin Suite V11 Universal”/);
  assert.equal((await said()).length, 1);
  await page.evaluate(() => document.getElementById('prompt-slot-fixed-btn')!.classList.add('ps-suite-off'));
  await tab.getByText(MEGUMIN).waitFor();
  await reply();
  assert.equal((await said()).length, 2);
  await page.evaluate(() => { document.getElementById('prompt-slot-fixed-btn')!.classList.remove('ps-suite-off'); window.rwLab.back.context({ presetName: 'Radiance_Within_V1.0_Alpha' }); });
  await pause();
  assert.match(await tab.innerText(), NOTE);
  await tab.locator('[data-do="world"]').click();
  await hud.getByText('Radiance Within is off.').waitFor();
  assert.match(await hud.innerText(), NOTE);
  await shot('world-tags');
});

await check('Megumin Suite’s cards make way while a Radiance Within preset is in use, choices stay', async ({ page, start, shot, pause }) => {
  await start();
  await hang(page, 'm3', megCard(false));
  await hang(page, 'm5', megCard(true));
  // Its preview, in a window of its own.
  await page.evaluate((html: string) => document.body.insertAdjacentHTML('beforeend', `<div id="meg-preview" style="position:fixed;bottom:0;right:0">${html}</div>`), megCard(false));
  const row = (id: string) => page.locator(`.row[data-message-id="${id}"] .meg-blocks`);
  const seen = async () => ({
    trackers: await row('m3').isVisible(), card: await row('m5').isVisible(), tabs: await row('m5').locator('.meg-blocks-tabs').isVisible(),
    state: await row('m5').locator('.meg-block-body[data-key="world_state"]').isVisible(), choice: await row('m5').locator('.meg-choice').isVisible(),
  });
  const HIDDEN = { trackers: false, card: true, tabs: false, state: false, choice: true }, SHOWN = { trackers: true, card: true, tabs: true, state: false, choice: true };
  await pause();
  assert.deepEqual(await seen(), HIDDEN);
  await row('m5').scrollIntoViewIfNeeded();
  await shot('megumin-choices');
  await page.evaluate(() => document.querySelector('.meg-choice')!.addEventListener('click', () => (window as any).chosen = true));
  await row('m5').locator('.meg-choice').click();
  assert.equal(await page.evaluate(() => (window as any).chosen), true);
  assert.equal(await page.locator('#meg-preview .meg-blocks').isVisible(), true, 'its own window is left alone');
  // Another preset: the cards are the reader's again.
  await page.evaluate(() => window.rwLab.back.context({ presetActive: false, presetName: 'Megumin Suite V11 Universal' }));
  await pause();
  assert.deepEqual(await seen(), SHOWN);
  // While another chat is on its way, they stay as they are.
  await page.evaluate(() => window.rwLab.back.leave());
  await pause();
  assert.deepEqual(await seen(), SHOWN);
  await page.evaluate(() => { const { back, chatView } = window.rwLab; back.open({ presetActive: true, presetName: 'Radiance Within Holo Alpha 1' }, back.chat()); chatView.show(back.chat()); });
  await pause();
  assert.deepEqual(await seen(), HIDDEN);
  // The extension goes, and so does its rule. (The make-believe page has one `ctx.dom` for all, so it takes the cards too.)
  await page.evaluate(() => window.rwLab.stop());
  await hang(page, 'm3', megCard(false));
  await pause();
  assert.equal(await row('m3').isVisible(), true);
});

await check('the World State window says that Megumin Suite is switched on too', async ({ page, start, shot, hud, world, pause }) => {
  const NOTE = /Megumin Suite is also switched on\. Switch it off in Lumiverse’s extension list, or the two will clash\./;
  const button = (html: string) => page.evaluate((markup: string) => { document.querySelector('.meg-float')?.remove(); document.body.insertAdjacentHTML('beforeend', `<div class="meg-float" style="position:fixed;right:0;bottom:0">${markup}</div>`); }, html);
  const off = (on: boolean) => page.evaluate((value: boolean) => document.getElementById('prompt-slot-fixed-btn')!.classList.toggle('ps-suite-off', value), on);
  /** The page is looked at once a second. */
  const says = async (said: boolean) => { await pause(1300); assert[said ? 'match' : 'doesNotMatch'](await hud.innerText(), NOTE); };
  await start();
  await world();
  await says(false);
  await button(BUTTON);
  await says(true);
  await shot('megumin-warning');
  assert.equal(await page.locator('#prompt-slot-fixed-btn').isVisible(), true, 'its button stays');
  await off(true);
  await says(false);
  await off(false);
  await says(true);
  await button('');
  await says(false);
  // A card with nothing in it says nothing; a card says so also without the button.
  await hang(page, 'm3', EMPTY_CARD);
  await says(false);
  await hang(page, 'm5', megCard(false));
  await says(true);
  await page.evaluate(() => document.querySelector('.row[data-message-id="m5"] .meg-blocks-inject')!.remove());
  await says(false);
  // Lumiverse takes replies far from the view out of the page: the answer stays for as long as the chat does.
  await button(BUTTON);
  await off(true);
  await says(false);
  await hang(page, 'm5', megCard(false));
  await says(true);
  await page.evaluate(() => document.querySelector('.row[data-message-id="m5"] .meg-blocks-inject')!.remove());
  await says(true);
  // Another chat, while the page still has the last one's replies.
  await hang(page, 'm5', megCard(false));
  await page.evaluate(() => { const { back } = window.rwLab, other = back.chat().slice(0, 1); back.leave(); back.open({}, other); });
  await pause();
  await world();
  await says(false);
});

await check('the dock standing open follows Megumin Suite too', async ({ page, start, dock, pause }) => {
  await start({ settings: { dock: { on: true, side: 'right', size: 100 } } });
  await dock.locator('.rp-tab').first().waitFor();
  const says = async (said: boolean) => { await pause(1300); assert[said ? 'match' : 'doesNotMatch'](await dock.innerText(), /Megumin Suite is also switched on\./); };
  await says(false);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<button id="prompt-slot-fixed-btn" class="meg-float-btn" type="button">M</button>'));
  await says(true);
  await page.evaluate(() => document.getElementById('prompt-slot-fixed-btn')!.classList.add('ps-suite-off'));
  await says(false);
});

await check('teardown leaves nothing', async ({ page, start, world, pause }) => {
  await start({ settings: { dock: { on: true } } });
  await world();
  const before = await page.evaluate(() => window.rwLab.interceptors.size);
  assert.ok(before >= 13);
  await page.evaluate(() => window.rwLab.stop());
  await pause();
  assert.deepEqual(await page.evaluate(() => ({ interceptors: window.rwLab.interceptors.size, injected: document.querySelectorAll('[data-spindle-inj-id]').length, widgets: document.querySelectorAll('.widget, .modal, .action, style.extension, [data-spindle-mount] > div > *').length, drawer: document.querySelector('.drawer-body')!.childElementCount })),
    { interceptors: 0, injected: 0, widgets: 0, drawer: 0 });
  // Later events find nobody.
  await page.evaluate(() => { const { back, story } = window.rwLab; back.messages(7, [story.message(true, 'Hm.')]); window.rwLab.emit('GENERATION_ENDED', {}); });
  await page.evaluate(() => { window.rwLab.start(); });
  await pause(300);
  assert.equal(await page.locator('.radiance-cstate').count(), 3);
});

await browser.close();
site.stop();
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
