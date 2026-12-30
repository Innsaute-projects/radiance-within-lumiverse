// A context size that cuts the history: how large is the request that goes out? Counted as Lumiverse counts, from its own preview.
import { hide, start, textOf } from './b-lib';
const hunt = await start(), { lab } = hunt;
const [size, answer] = [Number(process.argv[2] ?? 64000), 1000];
const rows: [boolean, string][] = [[false, 'Mira looks up.']];
for (let n = 1; n <= 60; n++) rows.push([true, `Say ${n}. ${'I walk along the shelves and look for the map. '.repeat(12)}`], [false, `Reply ${n}. ${'She turns a page and reads on in the lamp light. '.repeat(30)}${n === 1 ? hide({ World_Update: 'Clock: 10:00\nLoc: Archive' }) : ''}`]);
const chat = await hunt.chat(rows, 'B context'); await hunt.open(chat);
const samplers = (change: object) => hunt.preset(preset => Object.assign(preset.parameters.samplerOverrides, change));
await samplers({ contextSize: size, maxTokens: answer });
const count = async (messages: any[]) => { let sum = 0; for (const row of messages) sum += (await lab.request<any>('POST', '/tokenizers/count', { model: 'fake-story', text: `${row.role}\n${textOf(row)}` }).catch(error => { console.log(String(error).slice(0, 200)); throw error; })).tokens ?? NaN; return sum; };
try {
  const { messages, contextClipStats: stats } = await hunt.dryRun(chat);
  console.log(JSON.stringify(stats));
  const chars = messages.reduce((sum: number, row: any) => sum + textOf(row).length, 0), ours = messages.find((row: any) => /<Author_Notebook>|<Current_World_State>/.test(textOf(row)) && !/^Reply/.test(textOf(row)) && textOf(row).length < 60000 && /Player_Abilities/.test(textOf(row)));
  console.log(`${messages.length} messages, ${chars} characters; the instruction ${textOf(ours).length}`);
  const total = await count(messages).catch(() => null), mine = await count([ours]).catch(() => null);
  console.log(`size ${size}, answer ${answer}: may send ${size - answer}, sends ${total}, of it the instruction ${mine}`);
} finally { await samplers({ contextSize: null, maxTokens: null }); await lab.deleteChat(chat); }
lab.close(); process.exit();
