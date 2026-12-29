// The model "echo" of the lab's fake server (lab/fake-model.ts): repeats the user's last message word for word, so that a hidden
// block written by hand comes back as a story reply. Words such as !wound3 in it bring a ready block along (lab/try/README.md).
type Blocks = Record<string, string[]>;
const counts = new Map<string, number>();
const turn = (name: string) => { const n = counts.get(name) ?? 0; counts.set(name, n + 1); return n; };
const pick = <T,>(name: string, all: T[]): T => all[turn(name) % all.length]!;
const PARTS = ['Left forearm', 'Right thigh', 'Thorax', 'Head', 'Right forearm', 'Left calf', 'Stomach'];
// The others are healed in the same reply: an old, graver wound would otherwise speak instead of the new one.
const wound = (name: string, all: string[]) => { const line = pick(name, all), part = line.split(':')[0]!; return { Body_Update: ['Blood: 5000/5000', ...PARTS.filter(one => one !== part).map(one => `${one}: healthy | | healed`), line] }; };
const PEOPLE = ['Nia', 'Corin', 'Sefa', 'Oswin', 'Yara', 'Pell', 'Ilse', 'Doran'];
const TOWNS = ['Harrow townsfolk', 'Fenwick villagers', 'Oakmere townsfolk', 'Stonebridge villagers', 'Millbrook townsfolk', 'Greywater villagers'];
const QUESTS = ['Wolf hunt', 'The missing caravan', 'Hale’s letter', 'A debt in silver', 'The drowned bell', 'Bram’s ring'];
const quest = () => pick('quest', QUESTS) + (Math.floor((counts.get('quest')! - 1) / QUESTS.length) ? ` ${Math.floor((counts.get('quest')! - 1) / QUESTS.length) + 1}` : '');
const take = (title: string) => `Accepted: ${title} | Type: Quest | From: Holt | Goal: See it through 0/1 | Reward: 20 silver`;

const COMMANDS: Record<string, [string, () => Blocks]> = {
  start: ['sets the scene (done already in a chat that try.sh made)', () => ({
    World_State: ['Date: 3 October, Year 1204', 'Season: Autumn', 'Clock: 19:15', 'Loc: common room, ground floor, The Copper Kettle, Harrow', 'Wx: Rain against the shutters', 'Atmosphere: Warm, with something unsaid under it', 'Scene phase: Setup', 'Arc: Beginning', 'Kai.Outfit: Travelling cloak', 'Kai.Position: At the hearth table', 'Mira.Outfit: Green wool dress', 'Mira.Position: Across from Kai', 'Mira.Mood: Worried', 'Mira.Agenda: Get Kai to look for the atlas', 'Mira.Opinion: Late, but here at last', 'Thread+: Who took the atlas?'],
    Inventory_Update: ['Item+: iron lantern (in the pack)', 'Item+: healing salve x2 (in the pack)', 'Wealth: 34 silver, 6 copper'],
    Bonds_Update: ['Mira.Known: Affection 38, Trust 52, Standing 30 (old friends)'],
    Fame_Update: ['Known as: a courier | Type: occupation | Among: Arlam villagers'], NPC_Inner_Chatter: ['Mira: Kai really came. Now I have to tell him the rest.'],
  })],
  wound1: ['Body State, stage 1 (calm)', () => wound('wound1', ['Left forearm: injured | bleeding | a deep cut', 'Right thigh: injured | bleeding | a long gash'])],
  wound2: ['Body State, stage 2 (racing)', () => wound('wound2', ['Right thigh: severe | bleeding, fracture | the bone is broken', 'Left forearm: severe | bleeding, fracture | the bone is broken'])],
  wound3: ['Body State, stage 3 (dying)', () => wound('wound3', ['Thorax: critical | bleeding | run through', 'Head: critical | bleeding | a cracked skull'])],
  heal: ['heals every wound', () => ({ Body_Update: ['Blood: 5000/5000', ...PARTS.map(one => `${one}: healthy | | healed`)] })],
  rival: ['somebody asks to be your rival (Accept / Deny)', () => ({ Rivals_Update: [`${pick('rival', ['Julius Juukulius', 'Dorian Vale', 'Sable Wren', 'Ruk Ironjaw', 'Lady Ansa', 'Cato Finch'])}.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time I will be faster." | Wants: to prove himself`] })],
  infamy: ['people think worse of you (red)', () => ({ Fame_Update: [`Deed: Robbed the granary | Among: ${pick('infamy', TOWNS)} | Seen as: condemned | Weight: major | Source: the miller saw it`] })],
  fame: ['people think better of you (green)', () => ({ Fame_Update: [`Deed: Carried the elder out of the fire | Among: ${pick('fame', [...TOWNS].reverse())} | Seen as: admired | Weight: major | Source: the elder`] })],
  bounty: ['a price on your head (red, only hinted at)', () => ({ Fame_Update: [`Bounty: Wanted for ${pick('bounty', ['arson', 'theft', 'smuggling', 'poaching', 'forgery'])} | Among: City guard | Amount: 50 silver | Issuer: Captain Dorn | Side: lawful | Terms: Alive`] })],
  quest: ['a quest accepted', () => ({ Quests_Update: [take(quest())] })],
  questdone: ['a quest completed', () => { const title = quest(); return { Quests_Update: [take(title), `Completed: ${title} | Why: it is over`] }; }],
  questfail: ['a quest failed', () => { const title = quest(); return { Quests_Update: [take(title), `Failed: ${title} | Why: it came too late`] }; }],
  up: ['somebody\'s Standing rises to a new title', () => { const who = pick('person', PEOPLE); return { Bonds_Update: [`${who}.Known: Standing 23 (met on the road)`, `${who}.Standing: +3 (you kept your word)`] }; }],
  down: ['somebody\'s Standing falls to a new title', () => { const who = pick('person', PEOPLE); return { Bonds_Update: [`${who}.Known: Standing -23 (met on the road)`, `${who}.Standing: -3 (you broke your word)`] }; }],
  thoughts: ['the Character State bar: thoughts, and Bonds under them', () => ({ World_Update: ['Mira.Mood: Quietly pleased'], Bonds_Update: ['Mira.Affection: +2 (you listened)', 'Mira.Trust: +1 (you came back)'], NPC_Inner_Chatter: ['Mira: Back already. Say something. No, pour the tea first.'] })],
  world: ['World State window: time, place, weather, people', () => ({ World_Update: [`Clock: ${pick('clock', ['21:40', '22:15', '23:05', '23:50'])}`, `Loc: ${pick('place', ['river ford, north road, outside Harrow', 'upstairs room, first floor, The Copper Kettle, Harrow'])}`, `Wx: ${pick('weather', ['Heavy rain, wind from the north', 'Snow, thick and silent', 'Fog', 'Clear and cold'])}`, 'Mira.Mood: Frightened, hiding it badly', 'Mira.Position: By the door', 'Thread+: Two strangers in the stable yard'] })],
  items: ['Inventory: new item, one used up, money', () => ({ Inventory_Update: [`Item+: ${pick('item', ['short sword (at the belt)', 'brass key (in the pocket)', 'silver ring (on the finger)', 'rope, twenty paces (in the pack)'])}`, `Wealth: ${pick('wealth', ['29', '41', '12'])} silver`] })],
  ability: ['Abilities: a new spell', () => ({ Abilities_Update: [`Learned: ${pick('spell', ['Ember Ward', 'Still Water', 'Fox Step'])} | Type: Spell | Does: Wraps the caster in warm air. | Drawbacks: Leaves a burning thirst for an hour. | Known to: Mira`] })],
};
const ALL = ['rival', 'wound3', 'infamy', 'fame', 'quest', 'questdone', 'questfail', 'up', 'down', 'thoughts'];
const help = () => ['**Write one or more of these anywhere in your message:**', '', ...Object.entries(COMMANDS).map(([name, [says]]) => `- \`!${name}\` ${says}`), '- `!all` every notice at once, and the bar', '- `!help` this list', '', 'Anything else comes back as you wrote it.'].join('\n');

const textOf = (message: any): string => typeof message.content === 'string' ? message.content : (message.content ?? []).map((part: any) => part.text ?? '').join('');
function answer(said: string): string {
  if (/!help\b/i.test(said)) return help();
  let names = [...said.matchAll(/!(\w+)/g)].map(match => match[1]!.toLowerCase());
  names = names.flatMap(name => name === 'all' ? ALL : name in COMMANDS ? [name] : []);
  if (!names.length) return said;
  const blocks: Blocks = {};
  for (const name of new Set(names)) for (const [tag, lines] of Object.entries(COMMANDS[name]![1]())) (blocks[tag] ??= []).push(...lines);
  const hidden = `<!--\n${Object.entries(blocks).map(([tag, lines]) => `<${tag}>\n${lines.join('\n')}\n</${tag}>`).join('\n')}\n-->`;
  return `${said}\n\n${hidden}`;
}

/** What the model says to this request. */
export const echo = (messages: { role: string; content: unknown }[]): string => answer(textOf(messages.findLast(message => message.role === 'user') ?? {})) || '(nothing to repeat)';
