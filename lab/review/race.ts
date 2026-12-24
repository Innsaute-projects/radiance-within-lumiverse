import { connectLab } from '/home/claude/radiance-within-lumiverse/lab/api.ts';
const lab = await connectLab(); const chat = await lab.newChat('Review race'); let lost = 0, doubled = 0; const N = 24, where: string[] = [];
for (let i = 0; i < N; i++) {
  await lab.script([`Reply ${i} stands here.\n\n<!--\n<World_Update>\nClock: 10:${10 + i}\n</World_Update>\n-->`]);
  const from = lab.events.length; const turn = await lab.send('Go.', { chatId: chat, wait: false });
  const ended = await lab.waitForEvent('GENERATION_ENDED', from, p => p.generationId === turn.generationId);
  const id = ended.payload.messageId, delay = i * 0.7; await Bun.sleep(delay);
  const t = Date.now(); const put = await lab.edit(id, `EDITED BY HAND ${i}`, chat); const took = Date.now() - t;
  await lab.settle(400); const now = await lab.message(id, chat);
  if (now.content !== `EDITED BY HAND ${i}`) { lost++; where.push(`${delay.toFixed(1)}ms(+${took})`); }
}
console.log({ tries: N, editsLost: lost, atDelays: where }); await lab.settle(200); process.exit(0);
