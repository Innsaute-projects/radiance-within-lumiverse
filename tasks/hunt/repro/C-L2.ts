// Lumiverse's own: two restarts of an extension that overlap leave two of it running. Ours then writes its instruction twice.
//   LAB_NAME=hunt-c LAB_PORT=7892 LAB_FAKE_PORT=7893 scripts/bun.sh tasks/hunt/repro/C-L2.ts [ms between the two] [tries]
// Exit 1 when a prompt has the instruction more than once. Run `lab.ts down` and `up` afterwards: nothing else gets rid of the second one.
import { start, told, extension, until } from '../../../lab/hunt/c-kit.ts';
const [gap = 0, tries = 10] = process.argv.slice(2).map(Number), { lab, chatId, page } = await start('Restarts'), { id } = await extension(lab), seen: number[] = [];
const copies = async () => { await lab.script(['Still.']); await lab.send('I wait.', { chatId }); return (told(await lab.lastRequest()).match(/^<Player_Abilities>/gm) ?? []).length; };
const restart = () => lab.request('POST', `/spindle/${id}/restart`).catch(error => String(error.message));
const runs = () => until('the extension runs', async () => (await extension(lab)).status === 'running');
for (let n = 0; n < tries; n++) { await restart(); await runs(); }
console.log(`one after the other, ${tries} times: ${await copies()} instruction(s)`);
for (let n = 0; n < tries && (seen.at(-1) ?? 1) < 2; n++) { const one = restart(); if (gap) await Bun.sleep(gap); await Promise.all([one, restart()]); await runs(); seen.push(await copies()); }
console.log(`two at once, ${gap} ms apart: instructions in the prompt after each pair: ${seen.join(', ')}`);
page.close(); lab.close(); process.exit(seen.at(-1)! > 1 ? 1 : 0);
