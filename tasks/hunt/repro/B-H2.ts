// B-H2: Lumiverse's "HTML tags" context filter runs before our clean-up and takes our tags away from the text: older replies keep an
// empty comment, and a secret in a block that was never closed is no longer known as one.
//   LAB_NAME=hunt-b LAB_PORT=7890 LAB_FAKE_PORT=7891 scripts/bun.sh tasks/hunt/repro/B-H2.ts
import { hide, start, textOf } from '../../../lab/hunt/b-lib';
const hunt = await start(), { lab } = hunt, secret = 'the steward poisoned the well';
const rows: [boolean, string][] = [[false, 'Mira looks up.'], [true, 'Say 0.'], [false, `Reply 0.\n\n<!--\n<World_Update>\nClock: 09:00\n</World_Update>\n<Notebook_Update>\nTruth+: T1 ${secret}.\n-->`]];
for (let n = 1; n <= 6; n++) rows.push([true, `Say ${n}.`], [false, `Reply ${n}.${hide({ World_Update: `Clock: 1${n}:00` })}`]);
const chat = await hunt.chat(rows, 'B-H2'); await hunt.open(chat);
async function sent(on: boolean) {
  await lab.request('PUT', '/settings/contextFilters', { value: { htmlTags: { enabled: on, keepDepth: 3 }, detailsBlocks: { enabled: false }, loomItems: { enabled: false } } });
  await lab.script(['She nods.']); await lab.generate({ chatId: chat, body: { generation_type: 'swipe' } }); const story = (await lab.lastRequest()).body.messages.map(textOf);
  await lab.script(['I look.']); await lab.generate({ chatId: chat, body: { generation_type: 'impersonate', impersonate_draft: true } }); const other = (await lab.lastRequest()).body.messages.map(textOf);
  return { marks: story.filter(text => /^Reply [1-6]/.test(text) && /<!--/.test(text)), leak: other.some(text => /^Reply 0/.test(text) && text.includes(secret)) };
}
const off = await sent(false), on = await sent(true);
await lab.request('PUT', '/settings/contextFilters', { value: { htmlTags: { enabled: false, keepDepth: 3 } } }); await lab.deleteChat(chat);
console.log(`Filter off: ${off.marks.length} replies with comment marks, secret in Impersonate: ${off.leak}. Filter on: ${on.marks.length} replies with comment marks, such as ${JSON.stringify(on.marks[0])}, secret in Impersonate: ${on.leak}.`);
lab.close(); process.exit(on.marks.length || on.leak ? 1 : 0);
