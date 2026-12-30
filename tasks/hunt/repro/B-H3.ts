// B-H3: "edit and send" in place, on a message of the player that another one of the player follows: Lumiverse sends the history up to the
// edited message only, and the trackers tell the story as it stands at the end of the chat.
//   LAB_NAME=hunt-b LAB_PORT=7890 LAB_FAKE_PORT=7891 scripts/bun.sh tasks/hunt/repro/B-H3.ts
import { hide, start, textOf } from '../../../lab/hunt/b-lib';
const hunt = await start(), { lab } = hunt, reply = (n: number): [boolean, string] => [false, `Reply ${n}.${hide({ World_Update: `Clock: 1${n}:00\nLoc: Place ${n}` })}`];
const chat = await hunt.chat([[false, 'Mira looks up.'], [true, 'Say 1.'], reply(1), [true, 'Say 2.'], [true, 'Say more.'], reply(2), [true, 'Say 3.'], reply(3)], 'B-H3'); await hunt.open(chat);
const edited = (await lab.messages(chat))[3]!, from = lab.events.length;
await lab.script(['Anew.']);
await lab.request('POST', `/chats/${chat}/edit-and-send`, { messageId: edited.id, content: 'Said otherwise.', expectedVersion: edited.revision ?? 1, requestId: crypto.randomUUID(), branchChatOnEditAndSend: false });
await lab.waitForEvent('GENERATION_ENDED', from, (payload: any) => payload.chatId === chat); await lab.settle();
const texts = (await lab.lastRequest()).body.messages.map(textOf), history = texts.filter(text => /^(Mira looks|Say|Said|Reply)/.test(text)), told = texts.find(text => text.startsWith('<Player_Abilities>'))!.match(/Place \d/)?.[0];
await lab.deleteChat(chat);
console.log(`The history ends with ${JSON.stringify(history.at(-1))}, after ${JSON.stringify(history.at(-2))}; the instruction says the story is at ${told} (should be Place 1).`);
lab.close(); process.exit(told === 'Place 1' ? 0 : 1);
