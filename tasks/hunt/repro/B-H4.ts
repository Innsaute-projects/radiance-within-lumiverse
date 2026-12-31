// B-H4: Lumiverse closes an open <font> tag in the history before the interceptor sees it. Behind a hidden block that stands bare at the
// end of a reply, the block is then no longer at the end, and upstream's filter leaves it in.
//   LAB_NAME=hunt-b LAB_PORT=7890 LAB_FAKE_PORT=7891 scripts/bun.sh tasks/hunt/repro/B-H4.ts
import { strip } from '../../../src/backend/prompt';
import { start, textOf } from '../../../lab/hunt/b-lib';
const hunt = await start(), { lab } = hunt, text = 'Reply 1. <font color="#c8b5f1">She says yes and goes.\n\n<World_Update>\nClock: 11:00\nOffscreen: Tomas = mill\n</World_Update>';
const chat = await hunt.chat([[false, 'Mira looks up.'], [true, 'Say 1.'], [false, text], [true, 'Say 2.']], 'B-H4'); await hunt.open(chat);
await lab.script(['She nods.']); await lab.generate({ chatId: chat }); const sent = (await lab.lastRequest()).body.messages.map(textOf).find(item => item.startsWith('Reply 1'))!, bad = /<World_Update>/.test(sent);
await lab.deleteChat(chat);
console.log(`Upstream's filter leaves ${JSON.stringify(strip(text, []))}; sent: ${JSON.stringify(sent)}`);
lab.close(); process.exit(bad ? 1 : 0);
