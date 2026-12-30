// A-H3: a message that was queued (sent without a reply) counts as not there yet when the reply is asked for later. scripts/bun.sh tasks/hunt/repro/A-H3.ts
process.argv.push('--do', 'say,queue,again');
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
const lines = await play([act('say', { says: 'I wait.', text: 'She nods.\n\n<!--\n<Seeds_Update>\nPlanted: S1 | promise | the ferry leaves at dawn | When: within 2 days | Changes it: a storm | Known: no\n</Seeds_Update>\n-->' }), act('queue', { says: 'And now?' }), act('again', { text: 'He shrugs.' })]);
console.log(lines.length ? lines.join(' | ') : 'the same');
process.exit(lines.length ? 1 : 0);
