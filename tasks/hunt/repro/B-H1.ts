// B-H1: with a Context Size set, the request is larger than it, by about the size of the trackers' instruction.
//   LAB_NAME=hunt-b LAB_PORT=7890 LAB_FAKE_PORT=7891 scripts/bun.sh tasks/hunt/repro/B-H1.ts [context size]
// Exit 1 while the bug is there. A real request, counted by Lumiverse's own measure for this model (characters / 4).
import { hide, start, textOf } from '../../../lab/hunt/b-lib';
const hunt = await start(), { lab } = hunt, size = Number(process.argv[2] ?? 80_000), answer = 1000;
const samplers = (change: object) => hunt.preset(preset => Object.assign(preset.parameters.samplerOverrides, change));
const rows: [boolean, string][] = [[false, 'Mira looks up.']];
for (let n = 1; n <= 80; n++) rows.push([true, `Say ${n}. ${'I walk along the shelves and look for the map. '.repeat(8)}`], [false, `Reply ${n}. ${'She turns a page and reads on in the lamp light. '.repeat(30)}${hide({ World_Update: `Clock: 1${n % 10}:00\nLoc: Archive\nMira.Mood: calm, step ${n}` })}`]);
const chat = await hunt.chat(rows, 'B-H1'); await hunt.open(chat);
await samplers({ contextSize: size, maxTokens: answer });
let bad = false;
try {
  await lab.script(['She nods.']); await lab.addUserMessage('I wait.', chat); await lab.generate({ chatId: chat });
  const { messages } = (await lab.lastRequest()).body, tokens = (row: any) => Math.ceil((row.role.length + 1 + textOf(row).length) / 4);
  const ours = messages.findIndex(row => /<Author_Notebook>/.test(textOf(row)) && textOf(row).startsWith('<Player_Abilities>')), total = messages.reduce((sum, row) => sum + tokens(row), 0);
  const history = messages.filter(row => /^(Say|Reply|I wait)/.test(textOf(row))).length;
  bad = total > size - answer;
  console.log(`Context Size ${size}, of it ${answer} for the answer: the request holds about ${total} tokens (${history} of 162 messages); without the instruction (${tokens(messages[ours]!)}) it would be ${total - tokens(messages[ours]!)}. ${bad ? 'Too large.' : 'It fits.'}`);
} finally { await samplers({ contextSize: null, maxTokens: null }); await lab.deleteChat(chat); }
lab.close(); process.exit(bad ? 1 : 0);
