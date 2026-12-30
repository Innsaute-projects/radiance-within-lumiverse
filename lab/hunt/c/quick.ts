// The next message sent the moment a reply is stored or ended; and a reply stopped, cut or broken at every part of its hidden
// block, with the next message right behind it.   scripts/bun.sh lab/hunt/c/quick.ts [tries]
import { start, world, told, expected, firstDifference, wrongHistory } from '../c-kit.ts';
const tries = Number(process.argv[2] ?? 30), { lab, chatId, page } = await start('Quick');
await lab.script(['Begin.']); await lab.send('I begin.', { chatId });
const text = (n: string) => `She does thing ${n}.${world(`Loc: The mill, Harrow\nClock: 08:15\nMira.Mood: mood ${n}`)}`;
const go = async () => (await lab.generate({ chatId, wait: false })).generationId;
async function next(name: string, mark?: string): Promise<boolean> {
  await lab.script(['Still.']); const user = await lab.addUserMessage('And then?', chatId), from = lab.events.length, id = await go(); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === id);
  const request = await lab.lastRequest(), rows = await lab.messages(chatId), before = rows.slice(0, rows.findIndex(row => row.id === user.id) + 1);
  const problem = (mark && !told(request).includes(mark) ? `the newest state (${mark}) is missing; ` : '') + (firstDifference(told(request), await expected(lab, page, chatId, { unseen: user.id, messages: before })) || wrongHistory(request, before));
  if (problem) console.log(`${name}: ${problem.slice(0, 260)}`); return !problem;
}
for (const event of ['GENERATION_ENDED', 'MESSAGE_EDITED']) {
  let bad = 0;
  for (let n = 0; n < tries; n++) { await lab.script([{ text: text(`${event.length}${n}`), delayMs: n % 3 }]); await lab.addUserMessage('Go on.', chatId); const from = lab.events.length; await go(); await lab.waitForEvent(event, from); if (!await next(`right at ${event}`, `mood ${event.length}${n}`)) bad++; }
  console.log(`sent right at ${event}: ${bad} wrong of ${tries}`);
}
const whole = text('100'), places: Record<string, number> = { 'before the first word': 0, 'in the story': 8, 'in "<!--"': whole.indexOf('<!--') + 2, 'in the tag': whole.indexOf('<World') + 7, 'in a line': whole.indexOf('Clock:') + 8, 'in the last value': whole.indexOf('Mood: mood') + 9, 'in the closing tag': whole.indexOf('</World') + 6, 'after the tag': whole.indexOf('-->') , 'in "-->"': whole.indexOf('-->') + 2 };
let bad = 0, count = 0;
for (const [name, at] of Object.entries(places)) for (const how of ['length', 'drop'] as const) for (const kind of ['send', 'swipe', 'continue'] as const) {
  await lab.script([{ text: text('7'), cut: { at, mode: how } }]); if (kind === 'send') await lab.addUserMessage('Go on.', chatId); const from = lab.events.length;
  const { generationId } = await (kind === 'send' ? lab.generate({ chatId, wait: false }) : lab[kind]({ chatId, wait: false })); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === generationId);
  count++; if (!await next(`${kind}, ${how} ${name}`)) bad++;
}
console.log(`cut or broken at ${Object.keys(places).length} places, two ways, in three kinds: ${bad} wrong of ${count}`);
bad = 0; count = 0;
for (const kind of ['send', 'swipe', 'continue', 'regenerate'] as const) for (let ms = 0; ms <= 440; ms += 40) {
  await lab.script([{ text: text('8'), delayMs: 25, chunkSize: 10 }]); if (kind === 'send') await lab.addUserMessage('Go on.', chatId); const from = lab.events.length;
  const { generationId } = await (kind === 'send' ? lab.generate({ chatId, wait: false }) : lab[kind]({ chatId, wait: false })); await Bun.sleep(ms); await lab.stop(generationId, chatId);
  await Promise.race([lab.waitForEvent('GENERATION_STOPPED', from), lab.waitForEvent('GENERATION_ENDED', from)]); count++; if (!await next(`${kind}, stopped after ${ms} ms`)) bad++;
}
console.log(`stopped at 12 moments, in four kinds: ${bad} wrong of ${count}`);
page.close(); lab.close(); process.exit();
