// The extension stopped and started at many moments: during a reply, between two, and right after a save. The next prompt
// must hold everything.   scripts/bun.sh lab/hunt/c/restart.ts <reply | save | off> [tries]
import { start, world, told, expected, firstDifference, wrongHistory, change, until, extension, saves, ready } from '../c-kit.ts';
import { openPage } from './page.ts';
const [what = 'reply', tries = '12'] = process.argv.slice(2), { lab, chatId, page } = await start(`Restart ${what}`), { id } = await extension(lab);
const restart = () => lab.request('POST', `/spindle/${id}/restart`);
const running = () => until('the extension runs', async () => (await extension(lab)).status === 'running');
let wrong = 0, bare = 0, lost = 0;
async function peace(n: string) {
  const user = await lab.addUserMessage(`Peace ${n}.`, chatId), from = lab.events.length;
  await lab.script(['Still.']);
  const turn = await lab.generate({ chatId, wait: false }); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
  const request = await lab.lastRequest(), rows = await lab.messages(chatId), before = rows.slice(0, rows.findIndex(row => row.id === user.id) + 1);
  const problem = firstDifference(told(request), await expected(lab, page, chatId, { unseen: user.id, messages: before })) || wrongHistory(request, before);
  if (problem) { wrong++; console.log(`${n}: WRONG ${problem}`); }
}
await lab.script([`She nods.${world('Loc: The mill, Harrow\nClock: 08:15\nMira.Mood: calm')}`]); await lab.send('I wave.', { chatId });
for (let n = 0; n < Number(tries); n++) {
  if (what === 'save') {
    // Confirmed to the page, and the extension stops at once.
    const mark = `Mark ${n}`; change(page, values => { values['world.player'] = { ...values['world.player'], outfit: mark }; });
    const scope = page.client.core!.workspaceScope()!;
    // Not later than the page is told "saved": from the moment it says it, in steps of 0.3 ms.
    for (const end = performance.now() + n * .3; performance.now() < end;) await Bun.sleep(0);
    const going = restart(); await Bun.sleep(1); const heard = !page.client.waiting(); await going; const told = heard ? mark : ''; await running();
    const disk = saves(lab.userId).find(item => item.key === scope);
    if (!disk?.value.includes(mark)) { lost++; console.log(`try ${n}: told "saved" before the stop: ${told.includes(mark)}; not on the disk after it`); }
    await until('the page is back', () => page.client.core && !page.client.waiting()); await Bun.sleep(300);
    if (!page.client.core!.storage.getItem(scope)!.includes(mark)) console.log(`   and the page fell back to the older one`);
  } else if (what === 'reply') {
    const text = `She does thing ${n}.${world(`Clock: ${10 + n % 10}:1${n % 10}\nMira.Mood: mood ${n}`)}`;
    await lab.script([{ text, delayMs: 20, chunkSize: 8 }]);
    const user = await lab.addUserMessage(`Say ${n}.`, chatId), from = lab.events.length, turn = await lab.generate({ chatId, wait: false });
    await Bun.sleep(n * 25); const stopping = restart();
    await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId); await stopping; await running();
    const request = (await lab.requests()).findLast(item => JSON.stringify(item.body).includes(`Say ${n}.`))!; if (!told(request)) { bare++; console.log(`${n * 25} ms: this prompt went out without the trackers; hidden blocks in its history: ${/_Update>/.test(request.body.messages.filter(row => row.role === 'assistant').map(row => row.content).join())}`); }
    if (n % 2) await Bun.sleep(700);
    await peace(`${n}`);
  } else {
    await lab.request('POST', `/spindle/${id}/disable`);
    await lab.script([`She does thing ${n}.${world(`Clock: ${10 + n % 10}:1${n % 10}\nMira.Mood: mood ${n}`)}`]); await lab.send(`Say ${n}.`, { chatId });
    const rows = await lab.messages(chatId); await lab.edit(rows.findLast(row => !row.is_user)!.id, `She does thing ${n}.${world(`Clock: ${11 + n % 10}:2${n % 10}\nMira.Mood: other ${n}`)}`, chatId);
    await lab.request('POST', `/spindle/${id}/enable`); await running(); if (n % 2) await Bun.sleep(700);
    await peace(`${n}`);
  }
}
console.log(`${what}: ${tries} tries, ${wrong} wrong prompts afterwards, ${bare} prompts without the trackers, ${lost} saves lost`);
page.close(); lab.close(); process.exit();
