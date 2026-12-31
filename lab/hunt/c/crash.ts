// This lab's Lumiverse killed or stopped at many moments of a reply, and right after a save, and started again.
//   scripts/bun.sh lab/hunt/c/crash.ts <reply | save> <KILL | TERM> [tries]
import { join } from 'node:path';
import { start, world, told, expected, firstDifference, wrongHistory, change, until, saves } from '../c-kit.ts';
import { RUN, readJson, REPO } from '../../config.ts';
const [what = 'reply', signal = 'KILL', tries = '8'] = process.argv.slice(2);
const made = await start(`Crash ${what}`), { chatId, page } = made; let { lab } = made;
// Only the process that `up` of this very lab wrote down (guard.ts has made sure which lab that is).
const kill = () => { const { pid } = readJson<{ pid: number }>(join(RUN, 'lumiverse.pid'))!; try { process.kill(-pid, `SIG${signal}` as any); } catch { process.kill(pid, `SIG${signal}` as any); } return pid; };
const gone = (pid: number) => until('it is gone', () => { try { process.kill(pid, 0); return false; } catch { return true; } });
async function up() {
  const done = Bun.spawnSync(['scripts/bun.sh', 'lab/lab.ts', 'up'], { cwd: REPO, env: process.env }); if (done.exitCode) throw new Error(done.stderr.toString());
  lab.close(); const { connectLab } = await import('../../api.ts'); lab = await connectLab();
  await until('the extension runs', async () => (await lab.request<any>('GET', '/spindle')).extensions[0]?.status === 'running');
}
let wrong = 0, lost = 0, empty = 0;
await lab.script([`She nods.${world('Loc: The mill, Harrow\nClock: 08:15\nMira.Mood: calm')}`]); await lab.send('I wave.', { chatId });
for (let n = 0; n < Number(tries); n++) {
  if (what === 'save') {
    const mark = `Mark ${n}`; await until('the page is there', () => page.client.core); change(page, values => { values['world.player'] = { ...values['world.player'], outfit: mark }; });
    const scope = page.client.core!.workspaceScope()!; let heard = 0;
    for (const end = performance.now() + n * .5; performance.now() < end;) await Bun.sleep(0);
    if (!page.client.waiting()) heard = 1;
    const pid = kill(); await gone(pid); await up();
    const disk = saves(lab.userId).find(item => item.key === scope)?.value.includes(mark);
    await until('the page is back', () => page.client.core && !page.client.waiting(), 30_000); await Bun.sleep(1500);
    const kept = page.client.core!.storage.getItem(scope)!.includes(mark);
    if (!kept) lost++;
    console.log(`${n * .5} ms after the save: told "saved": ${!!heard}; on the disk: ${!!disk}; in the end: ${kept ? 'kept' : 'LOST'}`);
  } else {
    await lab.script([{ text: `She does thing ${n}.${world(`Clock: ${10 + n % 10}:1${n % 10}\nMira.Mood: mood ${n}`)}`, delayMs: 20, chunkSize: 8 }]);
    await lab.addUserMessage(`Say ${n}.`, chatId); await lab.generate({ chatId, wait: false }); await Bun.sleep(n * 70);
    const pid = kill(); await gone(pid); await up();
    const left = (await lab.messages(chatId)).at(-1)!; if (!left.is_user && !left.content) empty++;
    await until('the page is there', () => page.client.core);
    const user = await lab.addUserMessage(`Peace ${n}.`, chatId); await lab.script(['Still.']);
    const from = lab.events.length, turn = await lab.generate({ chatId, wait: false }); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
    const request = await lab.lastRequest(), rows = await lab.messages(chatId), before = rows.slice(0, rows.findIndex(row => row.id === user.id) + 1);
    const problem = firstDifference(told(request), await expected(lab, page, chatId, { unseen: user.id, messages: before })) || wrongHistory(request, before);
    const without = firstDifference(told(request), await expected(lab, page, chatId, { unseen: user.id, messages: before.filter(row => row.is_user || row.content) }));
    if (problem) wrong++;
    console.log(`${n * 70} ms into the reply: left behind: ${left.is_user ? 'nothing' : left.content ? `${left.content.length} characters` : 'an empty reply'}; next prompt ${problem ? `WRONG ${problem}` : 'right'}${without ? `; the empty reply counts: ${without}` : ''}`);
  }
}
console.log(`${what}, SIG${signal}: ${tries} tries, ${wrong} wrong prompts, ${lost} saves lost, ${empty} empty replies left`);
page.close(); lab.close(); process.exit();
