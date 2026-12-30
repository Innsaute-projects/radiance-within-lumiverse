// Which lines of the instruction differ from what the core says, for a private chat: letters become a, digits 0, only tags and marks stay.
import { expected, start, textOf } from './b-lib';
const ids = JSON.parse(process.argv[2]!), hunt = await start(); await hunt.open(ids.chatId);
await hunt.until('the preset', () => hunt.client.core!.snapshot.context.presetActive); await Bun.sleep(500);
const told = await expected(hunt, 'normal', hunt.client.core!.snapshot.messages.length), { messages } = await hunt.dryRun(ids.chatId, { persona_id: ids.personaId });
const sent = messages.map(textOf).find((text: string) => /<Author_Notebook>/.test(text) && text.startsWith('<Player_Abilities>'))!, shape = (line = '') => line.replace(/\p{L}/gu, 'a').replace(/\d/g, '0').replace(/a{2,}/g, 'a+').slice(0, 200);
const a = told.split('\n'), b = sent.split('\n'), last = a.slice(0, a.findIndex((line, at) => line !== b[at])).findLast(line => /^<\/?\w+>$/.test(line));
console.log(a.length, b.length, 'the tag before:', last, '; braces in what the core says:', (told.match(/\{\{/g) ?? []).length, ', in what is sent:', (sent.match(/\{\{/g) ?? []).length);
a.forEach((line, at) => { if (line !== b[at] && at < 400) console.log(at, line.length, shape(line), '\n   ', b[at]?.length, shape(b[at])); });
hunt.lab.close(); process.exit();
