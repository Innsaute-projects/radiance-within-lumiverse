// SHARD=2/3 runs the second third of a browser file's checks, so that scripts/check.sh can run the thirds side by side.
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number) as [number, number];
if (!(part >= 1 && part <= parts)) throw new Error(`SHARD=${process.env.SHARD} is not <part>/<parts>`);
let turn = 0;
/** Call once for each check, in order. */
export const mine = (): boolean => turn++ % parts === part - 1;
