// Lumiverse's "edit and send": an earlier message of the player is edited and answered anew, in a branch or in place.
import { done, expected, hide, last, look, ok, outline, start, textOf } from './b-lib';
const hunt = await start(), { lab } = hunt;
const reply = (n: number) => `Reply ${n}.${hide({ World_Update: `Clock: 1${n}:00\nLoc: Place ${n}` })}`;
const make = (rows: [boolean, string][], name: string) => hunt.chat([[false, 'Mira looks up.'], ...rows], name);
const plain: [boolean, string][] = [1, 2, 3, 4].flatMap(n => [[true, `Say ${n}.`], [false, reply(n)]] as [boolean, string][]);
async function edit(chat: string, says: string, branch: boolean) {
  await hunt.open(chat);
  const rows = await lab.messages(chat), at = rows.findIndex(row => row.content === says), from = lab.events.length, before = (await lab.requests()).length;
  await lab.script(['Anew.']);
  const answer = await lab.request<any>('POST', `/chats/${chat}/edit-and-send`, { messageId: rows[at]!.id, content: 'Said otherwise.', expectedVersion: rows[at]!.revision ?? 1, requestId: crypto.randomUUID(), branchChatOnEditAndSend: branch });
  const where = answer.branchChatId ?? answer.payload?.branchChatId;
  await lab.waitForEvent('GENERATION_ENDED', from, (payload: any) => payload.chatId === where, 20_000); await lab.settle();
  ok((await lab.requests()).length === before + 1, 'one request');
  return { where, at, request: await last(lab), types: lab.events.slice(from).filter(e => e.event === 'GENERATION_STARTED').map(e => `${e.payload.generationType} ${e.payload.targetMessageId ? 'with' : 'without'} a target`) };
}
for (const branch of [true, false]) {
  const chat = await make(plain, `B edit ${branch}`), { where, at, request, types } = await edit(chat, 'Say 2.', branch);
  await hunt.open(where); const told = await expected(hunt, 'swipe', at + 2);
  console.log(' ', types.join(), 'history', request.body.messages.filter(row => /^(Mira looks|Say|Said|Reply)/.test(textOf(row))).length);
  ok(/Clock: 11:00|11:00/.test(told) && !/12:00|14:00/.test(told), 'expected: the story after reply 1');
  await look(hunt, `edit and send, ${branch ? 'in a branch' : 'in place'}`, request, { told, after: 'Said otherwise.' });
}
// Two messages of the player in a row, the first of them edited: no reply follows it directly, so Lumiverse writes a new one.
for (const branch of [true, false]) {
  const chat = await make([...plain.slice(0, 2), [true, 'Say 2.'], [true, 'Say more.'], ...plain.slice(3)], `B edit two ${branch}`), { where, at, request, types } = await edit(chat, 'Say 2.', branch);
  await hunt.open(where);
  const instruction = request.body.messages.map(textOf).find(text => /<Author_Notebook>/.test(text) && text.length < 60000) ?? '', clock = instruction.match(/Clock: .*/)?.[0] ?? instruction.match(/1\d:00/)?.[0];
  console.log(' ', types.join(), 'history', request.body.messages.map(textOf).filter(text => /^(Mira looks|Say|Said|Reply)/.test(text)).map(text => text.slice(0, 12)).join(' | '), '; told:', clock, instruction.match(/Place \d/)?.[0]);
  ok(/Place 1/.test(instruction) && !/Place [234]/.test(instruction), `two in a row, ${branch ? 'in a branch' : 'in place'}: told of the story up to the edited message only`, `Place ${[...new Set([...instruction.matchAll(/Place (\d)/g)].map(m => m[1]))]}`);
}
done(lab);
