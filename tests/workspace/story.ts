// A short made-up story whose replies carry every kind of hidden update, as a snapshot for the workspace.
import type { ChatContext, Snapshot, StMessage, StoreEntry } from '../../src/shared/contract';

const reply = (day: number, text: string, blocks: Record<string, string[]>): StMessage => {
  const at = `2026-12-${String(day).padStart(2, '0')}T18:00:00.000Z`;
  const hidden = Object.entries(blocks).map(([tag, lines]) => `<${tag}>\n${lines.join('\n')}\n</${tag}>`).join('\n');
  return message(at, false, 'Mira', hidden ? `${text}\n\n<!--\n${hidden}\n-->` : text);
};
const said = (day: number, text: string) => message(`2026-12-${String(day).padStart(2, '0')}T17:00:00.000Z`, true, 'Ari', text);
let count = 0;
function message(at: string, user: boolean, name: string, mes: string): StMessage {
  return { lumiId: `m${++count}`, is_user: user, is_system: false, name, mes, send_date: at, gen_started: at, gen_finished: at, swipe_id: 0,
    ...(user ? {} : { original_avatar: 'char-mira' }), extra: {} };
}

export const messages: StMessage[] = [
  said(1, 'I push the door of the inn open and look for a table.'),
  reply(1, '*The Copper Kettle is loud tonight.* Mira waves you over. "You came after all," she says, and Tomas lifts his cup.', {
    World_Update: ['Loc: The Copper Kettle, Harrow (common room)', 'Clock: 19:15', 'Date: 3 October 1204', 'Weather: Rain', 'Mood: Warm, a little tense', 'Pace: Building',
      'Mira.Mood: relieved', 'Mira.Agenda: find her brother', 'Mira.Opinion: glad you came', 'Tomas.Mood: merry', 'Offscreen: Sela (minding the horses)', 'Thread+: Two men in the yard'],
    Bonds_Update: ['Mira.Trust: +2 (you kept your word)', 'Mira.Affection: +1 (you came through the rain)', 'Tomas.Trust: +1 (you paid for his drink)'],
    Inventory_Update: ['Item+: Healing salve x2 (in the pack) | Why: Mira\'s gift', 'Item+: Iron lantern (in the pack) | Why: bought', 'Item+: Short sword (at the belt)', 'Wealth: 34 silver | Why: guard pay'],
    Quests_Update: ['Accepted: The missing caravan | Type: Quest | From: Warden Hale | Goal: Find the wagon tracks 1/4 | Reward: 20 silver'],
    Notebook_Update: ['Truth+: T1 Tomas sold the caravan\'s route to the bandits.', 'Hidden from: Ari, Mira'],
    Seeds_Update: ['Planted: S1 | threat | the bandits come for Tomas | When: within 3 days'],
    NPC_Inner_Chatter: ['Mira: He really came. Now I have to tell him.', 'Tomas: Keep smiling.'],
    Room_Update: ['Room: common room, The Copper Kettle', 'Size: 8 x 6 m', 'Door: near wall, middle | leads to the street', 'Story: The ferrymen drink here', 'State: the fire is high',
      'Item: long table | center | 3 x 1 m', 'Item: fireplace | far wall, middle', 'Item: bench | left wall'],
    Colors_Update: ['Mira = #c8b5f1', 'Tomas = #5fa8ff'],
  }),
  said(2, 'I follow the tracks to the river and pull the girl out.'),
  reply(2, '*The water is ice.* You drag Petra onto the bank. A blade finds your arm as Dorian steps out of the reeds: "I will not lose to you."', {
    World_Update: ['Loc: The Copper Kettle, Harrow (upstairs room)', 'Clock: 23:40', 'Ari.Condition: Bandaged', 'Mira.Opinion: worried about you'],
    Body_Update: ['Left forearm: injured | bleeding | a deep cut', 'Right knee: light | | bruised', 'Blood: 4700/5000', 'Stamina: 60/100'],
    Abilities_Update: ['Learned: Ember Ward | Type: Spell | Does: a shell of warm air | Drawbacks: leaves you thirsty | Known to: Mira'],
    Fame_Update: ['Deed: Pulled Petra out of the river | Among: Harrow millers | Seen as: admired | Weight: notable | Source: Petra, who was there | About: He jumped in.'],
    Rivals_Update: ['Dorian.New: envious | Cause: competition | Tie: acquaintance | Said: "I will not lose to you." | Wants: to win'],
    Relations_Update: ['New: Mira & Tomas | Love interest, warm | He saves her the seat by the fire. | Ari knows: yes'],
    Family_Update: ['Bram | Cousin of Ari | Kind: story | Age: 51'],
    Room_Update: ['Room: upstairs room, The Copper Kettle', 'Size: 5 x 4 m', 'Door: near wall, left | leads to the stairs', 'Window: far wall, middle | over the yard', 'Story: The innkeeper’s daughter slept here', 'State: one candle burns',
      'Item: bed | far wall, left | 2 x 1.2 m', 'Item: chest | right wall', 'Item: letter | on the chest', 'Useful: letter | on the chest'],
    Quests_Update: ['Progress: The missing caravan | Goal: Find the wagon tracks 2/4 | Why: found them by the river'],
  }),
];

export const chat: ChatContext = {
  chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira',
  characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null,
  presetName: 'Radiance Within Holo Alpha 1', presetActive: true,
};
export const noChat: ChatContext = { ...chat, chatId: null, characterId: null, characters: [], presetName: null, presetActive: false };
export const scope = `radiance-within:host-manual:v1:${JSON.stringify(['user-1', 'character', 'char-mira', 'chat-1', 'persona-ari'])}`;

export function snapshot(change: Partial<Snapshot> = {}): Snapshot {
  return structuredClone({ seq: 1, context: chat, messages, store: [] as StoreEntry[], settings: {}, generating: false, ...change });
}
