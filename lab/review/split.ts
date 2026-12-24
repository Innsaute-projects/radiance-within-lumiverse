import { splitReply, joinReply } from '/home/claude/radiance-within-lumiverse/src/core/vault';
const cases: Record<string,[string,string[]?]> = {
 cyoaBareEnd: ['Story goes.\n\n<CYOA>\n1. Leave\n2. Stay\n</CYOA>'],
 cyoaBlocks: ['Story goes.\n\n<Blocks>\n<CYOA>\n1. Leave\n2. Stay\n</CYOA>\n</Blocks>'],
 cyoaMid: ['Story goes.\n\n<CYOA>\n1. Leave\n2. Stay\n</CYOA>\n\nMore story.'],
 questLogBlocks: ['Story goes.\n\n<Blocks>\n<Quest_Log>\n1. Leave\n</Quest_Log>\n</Blocks>'],
 worldStateBare: ['Story goes.\n\n<World_State>\nLoc: Hall\n</World_State>'],
 charSheetBare: ['Story goes.\n\n<Character_Sheet>\nHP 3\n</Character_Sheet>'],
 chatterBare: ['Story goes.\n\n<NPC_Inner_Chatter>\nMira: late\n</NPC_Inner_Chatter>'],
 fenced: ['Look:\n```html\n<!--\n<World_Update>\nLoc: Hall\n</World_Update>\n-->\n```'],
 customGardenEnd: ['Story goes.\n\n<Garden>\nivy\n</Garden>', ['Garden']],
 customInBlocks: ['Story goes.\n\n<Blocks>\n<Garden>\nivy\n</Garden>\n</Blocks>', ['Garden']],
};
for (const [n,[m,t]] of Object.entries(cases)) { const s = splitReply(m,t); console.log(n, '=>', JSON.stringify(s?.text ?? null)); }
