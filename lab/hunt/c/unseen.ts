// A message of the player added without asking for a reply, and the reply asked for later. SillyTavern's trackers have seen that
// message by then; ChatSession.write hides it. Does the instruction differ?   scripts/bun.sh lab/hunt/c/unseen.ts
import { start, hide, told, expected, firstDifference, change, until } from '../c-kit.ts';
const { lab, chatId, page } = await start('Unseen');
let differ = 0, tries = 0;
const words = ['I look at Tomas and then at Ilse.', 'I say to Juno: "Wait."', 'Kai the Bold bows.', 'I accept the wolf hunt from Holt.', '*A day later* I wake up at 09:00.'];
for (let n = 0; n < 10; n++) {
  await lab.script([`She nods.${hide({ World_Update: `Loc: The mill, Harrow\nClock: Day ${n + 1}, 0${n % 9 + 1}:15\nPresent: Mira, Tomas\nMira.Mood: mood ${n}`, Quests_Update: 'Offered: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3', Bonds_Update: `Mira.Affection: +1 (reason ${n})`, Rivals_Update: 'Julius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time." | Wants: to prove himself' })}`]);
  await lab.send(words[n % 5]!, { chatId });
  const user = await lab.addUserMessage(words[(n + 2) % 5]!, chatId), hidden = await expected(lab, page, chatId, { unseen: user.id }), seen = await expected(lab, page, chatId, {});
  tries++; const difference = firstDifference(seen, hidden); if (difference) { differ++; if (differ < 4) console.log(difference); }
  if (n % 3 === 0) await lab.deleteMessage(user.id, chatId);
}
await lab.addUserMessage('I wait.', chatId); await Bun.sleep(1500); await lab.script(['Still.']); await lab.generate({ chatId });
console.log(`seen or not seen makes a difference in ${differ} of ${tries} instructions; the real prompt was the one ${firstDifference(told(await lab.lastRequest()), await expected(lab, page, chatId, { messages: (await lab.messages(chatId)).slice(0, -1) })) ? 'without' : 'with (or the two are the same)'} the message`);
page.close(); lab.close(); process.exit();
