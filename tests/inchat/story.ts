// A made-up story, five replies long, that carries what the in-chat windows show.
import { scopeKey } from '#up/host-state.js';
import { freshChatState } from '#up/ui/workspace-state.js';
import type { ChatContext, StMessage, StoreEntry } from '../../src/shared/contract.ts';

export const hidden = (blocks: Record<string, string[]>): string => `<!--\n${Object.entries(blocks).map(([tag, lines]) => `<${tag}>\n${lines.join('\n')}\n</${tag}>`).join('\n')}\n-->`;
let count = 0;
const minute = (n: number) => new Date(Date.parse('2026-12-03T18:00:00Z') + n * 60000).toISOString();
export function message(user: boolean, mes: string, more: Partial<StMessage> = {}): StMessage {
  const n = ++count, at = minute(n);
  return { lumiId: `m${n}`, is_user: user, is_system: false, name: user ? 'Ari' : 'Mira', mes, send_date: at, gen_started: at, gen_finished: at, swipe_id: 0, ...(user ? {} : { original_avatar: 'char-mira' }), extra: {}, ...more };
}
export const reply = (text: string, blocks: Record<string, string[]>, more: Partial<StMessage> = {}) => message(false, `${text}\n\n${hidden(blocks)}`, more);

export const GREETING = '*The Copper Kettle stands where the north road meets the river, its windows gold in the rain.*\n\n<font color="#c8b5f1">"You came after all,"</font> Mira says from the doorway. <font color="#5fa8ff">"Told you he would,"</font> Tomas calls from inside.';
export function story(): StMessage[] {
  count = 0;
  return [
    message(false, GREETING),
    message(true, 'I shake the rain off my cloak and follow her in. "Of course I came. Where is your brother?"'),
    reply('*The common room is loud and warm.* Mira steers you to the table by the hearth, where Tomas is already pouring. She waits until the serving girl has gone.\n\n<font color="#c8b5f1">"Nobody has seen Bram since the caravan left Harrow,"</font> she says. <font color="#c8b5f1">"Eleven wagons, Ari. You cannot lose eleven wagons on one road."</font>\n\nTomas turns his cup in his hands. <font color="#5fa8ff">"You can if somebody was waiting for them."</font>', {
      World_State: ['Date: 3 October, Year 1204', 'Season: Autumn', 'Clock: 19:15', 'Loc: common room, ground floor, The Copper Kettle, Harrow', 'Wx: Rain against the shutters', 'Atmosphere: Warm, with something unsaid under it', 'Scene phase: Setup', 'Arc: Beginning',
        'Ari.Outfit: Rain-dark travelling cloak over a leather jerkin', 'Ari.Position: At the hearth table, back to the wall', 'Ari.Condition: Tired and soaked through', 'Ari.Hands: A cup of spiced wine',
        'Mira.Outfit: Green wool dress, sleeves rolled up', 'Mira.Position: Across from Ari, leaning in', 'Mira.Mood: Worried', 'Mira.Agenda: Talk Ari into looking for her brother Bram before the rain washes the wagon tracks out', 'Mira.Opinion: The one person who still keeps his word',
        'Tomas.Outfit: Patched coat', 'Tomas.Mood: Too cheerful', 'Tomas.Agenda: Steer the talk away from the caravan', 'Tomas.Hands: A half-full cup', 'Tomas.Opinion: Good company, asks too much',
        'Thread+: Who knew the caravan’s route?', 'Thread+: Two strangers in the stable yard'],
      Inventory_Update: ['Item+: healing salve x2 (in the pack) | Why: Mira made them for the road', 'Item+: iron lantern (in the pack)', 'Item+: short sword (at the belt)', 'Item+: rope, twenty paces (in the pack)', 'Item+: letter from Warden Hale (inside pocket)', 'Wealth: 34 silver, 6 copper'],
      Quests_Update: ['Accepted: The missing caravan | Type: Quest | From: Mira | Goal: Find the wagon tracks 0/1; Search the river ford 0/1; Learn who sold the route 0/1 | Reward: 20 silver'],
      Bonds_Update: ['Mira.Known: Affection 38, Trust 52 (old friends)', 'Tomas.Known: Affection 12, Trust 31 (from the road)', 'Mira.Trust: +2 (you came through the rain)'],
      Notebook_Update: ['Truth+: T1 Tomas sold the caravan’s route to the bandits.', 'Hidden from: Ari, Mira'],
      NPC_Inner_Chatter: ['Mira: He really came. Now I have to tell him the rest, and I do not know how.', 'Tomas: Keep smiling. Keep pouring. He will be gone by morning.'],
      Colors_Update: ['Mira = #c8b5f1', 'Tomas = #5fa8ff'],
    }),
    message(true, 'I take the lantern and go down to the ford to look for tracks.'),
    reply('*The river has come up over the stones.* Your lantern finds the tracks where the bank is soft: wide wheels, heavily laden, turned off the road by someone who knew where the ground would hold.\n\nThen the reeds move. The blade is meant for your throat and finds your forearm instead.\n\n<font color="#e0a35a">"I will not lose to you twice,"</font> says Dorian, and the dark takes him again.', {
      World_Update: ['Clock: 21:40', 'Loc: river ford, north road, outside Harrow', 'Wx: Heavy rain, wind from the north', 'Atmosphere: Cold and close', 'Scene phase: Climax', 'Ari.Condition: Bleeding, shaken', 'Ari.Hands: The iron lantern', 'Dorian.Outfit: Black oilskin, hood up', 'Dorian.Mood: Bitter', 'Dorian.Opinion: The man who took his place in the guard', 'Left: Dorian', 'Offscreen: Mira = waiting at the inn door', 'Left: Tomas', 'Thread+: Dorian is working for somebody'],
      Body_Update: ['Left forearm: injured | bleeding | a deep cut from a short blade', 'Right knee: light | | bruised on the stones', 'Blood: 4700/5000', 'Stamina: 60/100'],
      Abilities_Update: ['Learned: Ember Ward | Type: Spell | Does: Wraps the caster in a shell of warm air that turns rain, frost and thrown stones. | Drawbacks: Leaves a burning thirst for an hour. | Known to: Mira'],
      Quests_Update: ['Progress: The missing caravan | Goal: Find the wagon tracks 1/1 | Why: they turn off the road at the ford', 'Offered: Hale’s letter | From: Warden Hale | Goal: Bring it to the gatehouse 0/1 | Reward: 5 silver'],
      Bonds_Update: ['Dorian.Trust: -2 (he drew a blade on you)'],
      NPC_Inner_Chatter: ['Dorian: One step to the left and it would have been over.'],
    }),
    message(true, 'I tie off the arm and get back to the inn before I fall over.'),
    reply('Mira has the door open before you reach it. She looks at the arm, and then at you, and says nothing at all until the water is hot.\n\n<font color="#c8b5f1">"Sit,"</font> she says. <font color="#c8b5f1">"Tell me while I sew."</font>', {
      World_Update: ['Clock: 23:05', 'Loc: upstairs room, first floor, The Copper Kettle, Harrow', 'Wx: Rain, easing', 'Atmosphere: Quiet and lamplit', 'Scene phase: Aftermath', 'Ari.Position: On the edge of the bed, arm on the table', 'Ari.Condition: Bandaged, light-headed', 'Ari.Hands: Empty', 'Mira.Position: Kneeling beside the table', 'Mira.Mood: Frightened, hiding it badly', 'Mira.Hands: Needle and thread', 'Mira.Agenda: Get the wound closed before he sleeps', 'Mira.Opinion: Reckless, and she is glad he is alive'],
      Inventory_Update: ['Item-: healing salve x1 | Why: used on the arm', 'Item+: scrap of black oilskin (inside pocket) | Why: torn from Dorian’s hood', 'Wealth: 29 silver | Why: paid for the room'],
      Body_Update: ['Left forearm: injured | bandaged, treated | stitched and salved', 'Stamina: 45/100'],
      Bonds_Update: ['Mira.Affection: +3 (you came back to her first)', 'Mira.Trust: +1 (you told her about Dorian)'],
      NPC_Inner_Chatter: ['Mira: If the blade had been a hand higher. <b>Stop it.</b> Sew.'],
    }),
  ];
}

export const chat: ChatContext = {
  chatId: 'chat-1', account: 'user-1', personaId: 'persona-ari', userName: 'Ari', characterId: 'char-mira',
  characters: [{ id: 'char-mira', name: 'Mira' }], groupId: null, branchedFrom: null, presetName: 'Radiance Within Holo Alpha 1', presetActive: true,
};

/** The chat's saved workspace: a new one, with Character thoughts added to its blocks. */
export function saved(chatId = 'chat-1', values: Record<string, unknown> = {}): StoreEntry[] {
  const state = freshChatState();
  Object.assign(state.values, { 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'] }, values);
  const key = scopeKey({ chatId, characterId: 0, characters: [{ avatar: 'char-mira' }], groupId: null }, chat.account, chat.personaId);
  return [{ key, value: JSON.stringify(state), rev: 1 }];
}
