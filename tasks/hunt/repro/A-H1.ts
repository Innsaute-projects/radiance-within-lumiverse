// A-H1: in a group the instruction is written with the player's new message already counted. scripts/bun.sh tasks/hunt/repro/A-H1.ts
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
const acts = [act('say', { says: 'I wait.', text: 'She nods.\n\n<!--\n<Seeds_Update>\nPlanted: S1 | promise | the ferry leaves at dawn | When: within 2 days | Changes it: a storm | Known: no\n</Seeds_Update>\n-->' }), act('say', { says: 'And now?', text: 'He shrugs.' })];
const single = await play(acts), group = await play(acts, { key: 'group' });
console.log(single.length ? `One character differs too: ${single}` : `One character: the same. Group: ${group.length ? group.join(' | ') : 'the same'}`);
process.exit(group.length ? 1 : 0);
