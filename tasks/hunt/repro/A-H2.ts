// A-H2: a requested update is not dropped by what drops it in the original, and by hiding a message, which does not. scripts/bun.sh tasks/hunt/repro/A-H2.ts
process.argv.push('--strict');
const { Twin, difference } = await import('../../../lab/hunt/twin');
const act = (what: string, more = {}) => ({ do: what, n: 1, text: '', says: '', key: '', look: false, ...more }) as any;
/** Plays the same on both sides and gives what the last request differed in. */
async function play(acts: any[], setup = {}): Promise<string[]> {
  const twin = new Twin(false); let lines: string[] = [];
  await twin.open(act('setup', { says: 'Ari', ...setup }));
  for (const one of acts) { const got: any = await twin.act(one); if (got === 'skip') throw new Error(`${one.do} did not fit`); if (got) lines = difference(got.theirs, got.ours); }
  twin.close(); return lines;
}
const ask = act('request'), then = act('say', { says: 'I look at my arm.', text: 'Nothing.' }), turn = act('say', { says: 'I wait.', text: 'She nods.' });
const cases: Record<string, any[]> = {
  'nothing in between': [turn, ask, then],
  'another chat opened, and back': [turn, act('newChat'), act('open', { n: 0 }), ask, act('open', { n: 1 }), act('open', { n: 0 }), then],
  'the shown version of the last reply deleted': [turn, act('swipe', { text: 'No.' }), ask, act('dropSwipe'), then],
  'a message hidden': [turn, ask, act('hide', { n: 1 }), then],
};
let wrong = 0;
for (const [name, acts] of Object.entries(cases)) { const lines = await play(acts), who = lines.some(line => line.startsWith('- original')) ? 'only the original still asks' : 'only the port still asks'; if (lines.length) wrong++; console.log(`${name}: ${lines.length ? who : 'the same'}`); }
process.exit(wrong ? 1 : 0);
