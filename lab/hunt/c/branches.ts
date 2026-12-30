// A branch made while a reply is written in its parent, while the parent's records change, and before the parent is deleted.
//   scripts/bun.sh lab/hunt/c/branches.ts [tries] [ms between the branch and what happens to its parent]
import { start, world, told, expected, firstDifference, wrongHistory, change, until, ready } from '../c-kit.ts';
import { openPage } from './page.ts';
const tries = Number(process.argv[2] ?? 10), gap = Number(process.argv[3] ?? 0), { lab, page } = await start('Branches');
let wrong = 0, inherited = 0, later = 0, lost = 0;
for (const kind of (gap ? ['then the parent changes', 'then the parent is deleted', 'all at once'] : ['during a reply', 'then the parent changes', 'then the parent is deleted', 'all at once']) as ('during a reply' | 'then the parent changes' | 'then the parent is deleted' | 'all at once')[]) {
  inherited = later = lost = wrong = 0;
  for (let n = 0; n < tries; n++) {
    const parent = await lab.newChat(`Branches ${n}`); page.open(parent); await ready(page, parent);
    const say = async (text: string, mood: string) => { await lab.script([`She nods.${world(`Loc: The mill, Harrow\nMira.Mood: ${mood}`)}`]); await lab.request('POST', `/chats/${parent}/messages`, { is_user: true, name: 'Kai', content: text }); const from = lab.events.length, turn = await lab.generate({ chatId: parent, wait: false }); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId); };
    await say('One.', 'serene'); await say('Two.', 'gloomy');
    const coat = (mark: string) => change(page, values => { values['world.player'] = { ...values['world.player'], outfit: mark }; });
    coat(`before ${n}`); await until('saved', () => !page.client.waiting());
    const at = (await lab.messages(parent)).filter(row => !row.is_user)[1]!;
    let running = Promise.resolve() as Promise<unknown>;
    if (kind !== 'then the parent changes' && kind !== 'then the parent is deleted') { await lab.script([{ text: `She laughs.${world('Mira.Mood: euphoric')}`, delayMs: 15, chunkSize: 8 }]); await lab.addUserMessage('Three.', parent); const from = lab.events.length, turn = await lab.generate({ chatId: parent, wait: false }); running = lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId).catch(() => {}); await Bun.sleep(n * 20); }
    const branch = (await lab.branch(at.id, parent)).id;
    if (gap) await Bun.sleep(gap);
    if (kind === 'then the parent changes' || kind === 'all at once') coat(`after ${n}`);
    if (kind === 'then the parent is deleted' || kind === 'all at once') { await lab.stop(undefined, parent).catch(() => {}); await lab.deleteChat(parent); }
    if (kind === 'during a reply') await running;
    const own = await openPage(lab, branch); await ready(own, branch); await lab.script(['Still.']);
    const user = await lab.addUserMessage('In the branch.', branch), from = lab.events.length, turn = await lab.generate({ chatId: branch, wait: false }); await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
    const request = await lab.lastRequest(), text = told(request), rows = await lab.messages(branch), before = rows.slice(0, rows.findIndex(row => row.id === user.id) + 1);
    if (text.includes(`before ${n}`)) inherited++; if (text.includes(`after ${n}`)) later++; if (!/before \d|after \d/.test(text)) lost++;
    const problem = firstDifference(text, await expected(lab, own, branch, { unseen: user.id, messages: before })) || wrongHistory(request, before) || (/euphoric/.test(text) ? 'it knows of the reply after it' : !/serene|gloomy/.test(text) ? 'its replies are not told' : '');
    if (problem) { wrong++; console.log(`${kind}, ${n}: ${problem}`); }
    own.close();
  }
  console.log(`branch, ${kind}, ${gap} ms: ${tries} tries: the records as they were ${inherited}, the parent's later ones ${later}, none ${lost}; wrong prompts ${wrong}`);
}
page.close(); lab.close(); process.exit();
