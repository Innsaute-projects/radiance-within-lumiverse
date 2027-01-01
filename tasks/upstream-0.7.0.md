# From 0.6.25 to 0.7.0 (b2abeb1 to 406c1b9)

Written by scripts/upstream.sh. Account for every part below; the steps are in docs/UPDATING.md.

## 1. Rewritten by hand: every changed line
```diff
diff --git a/index.js b/index.js
index 50ccc38..087891f 100644
--- a/index.js
+++ b/index.js
@@ -18,6 +18,7 @@ import { attachBonds } from './native-bonds.js';
 import { attachAbilities } from './native-abilities.js';
 import { attachReputation } from './native-reputation.js';
 import { textAsKept, textToKeep } from './ui/reputation-model.js';
+import { attachRooms } from './native-rooms.js';
 import { attachSeeds } from './native-seeds.js';
 import { attachBody } from './native-body.js';
 import { attachQuests } from './native-quests.js';
@@ -40,7 +41,7 @@ import { createLiveAssembly } from './live-assembly.js';
 const instanceKey = Symbol.for('radiance-within.host.instance.v1');
 // What the workspace asks of the open chat.
 const CHAT_READERS = ['readStoryUpdates', 'requestStoryUpdate', 'queuePublicContext', 'publicContextStatus', 'currentSpeaker', 'inspectDialogue',
-  'readNotebook', 'readWorldState', 'readWorldChanges', 'readBonds', 'readAbilities', 'readReputation', 'readRivals', 'readFamily', 'readRelations', 'readSeeds',
+  'readNotebook', 'readWorldState', 'readWorldChanges', 'readBonds', 'readAbilities', 'readReputation', 'readRivals', 'readFamily', 'readRelations', 'readSeeds', 'readRooms',
   'readBody', 'readQuests', 'readColors', 'readBlocks', 'readWriting', 'readActiveLore'];
 const editorUrl = new URL('./ui/index.html?host=1', import.meta.url);
 
@@ -83,6 +84,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
   let abilities = null;
   let fame = null;
   let seeds = null;
+  let rooms = null;
   let body = null;
   let quests = null;
   let palette = null;
@@ -387,7 +389,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
   }
   // After a chat's workspace was saved.
   function didSave() {
-    summaryRule?.refresh(); dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();
+    summaryRule?.refresh(); dialogue?.refresh(); sounds?.refresh(); language?.refresh(); notebook?.refresh(); worldState?.refresh(); bonds?.refresh(); abilities?.refresh(); fame?.refresh(); rivals?.refresh(); family?.refresh(); relations?.refresh(); quests?.refresh(); seeds?.refresh(); rooms?.refresh(); writing?.refresh(); buttons?.refresh?.(); characterState?.refresh();
   }
   function addFrame(scope, page = null) {
     freshTexts = new Map();
@@ -424,6 +426,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readFamily: () => family?.read(),
       readRelations: () => relations?.read(),
       readSeeds: () => seeds?.read(),
+      readRooms: () => rooms?.read(),
       readBody: () => body?.read(),
       readQuests: () => quests?.read(),
       readColors: () => palette?.read(),
@@ -531,6 +534,8 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     abilities = attachAbilities(nativeServices);
     fame = attachReputation(nativeServices);
     seeds = attachSeeds(nativeServices);
+    // The rooms of the Building Layout: replies describe the one they enter, and are shown the one they are in.
+    rooms = attachRooms(nativeServices);
     body = attachBody(nativeServices);
     quests = attachQuests(nativeServices);
     palette = attachDialoguePrompt(nativeServices);
@@ -579,7 +584,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
       readBody: () => body?.view() ?? null,
       readQuests: () => quests?.view() ?? null,
       readAbilities: () => abilities?.view() ?? null,
-      readLayout: () => ({worldState: worldState?.read(), colors: palette?.read()}),
+      readLayout: () => ({worldState: worldState?.read(), rooms: rooms?.read(), colors: palette?.read()}),
       readColors: () => palette?.speakers() ?? null,
       readPeople: () => characterState?.panel() ?? null,
       presetName: () => selectedPresetName(getContext()),
@@ -618,6 +623,7 @@ export function mountHost({hostWindow, document, getContext, identityLoader = lo
     abilities?.dispose();
     fame?.dispose();
     seeds?.dispose();
+    rooms?.dispose();
     body?.dispose();
     quests?.dispose();
     palette?.dispose();
```
## 2. New files: does the port need them?
- native-rooms.js
- ui/building-art-more.js
- ui/building-decor.js
- ui/building-facing.js
- ui/building-grounds-art.js
- ui/building-grounds.js
- ui/building-keep.js
- ui/building-mass.js
- ui/building-pieces.js
- ui/building-pins.js
- ui/building-plans.js
- ui/building-rooms.js
- ui/building-seats.js
- ui/building-shapes.js
- ui/building-site.js
- ui/building-ways.js
- ui/rooms-model.js
- ui/rooms-track.js
## 3. Files that are gone
## 4. New lines that name SillyTavern, or the browser as the place of saves
```
```
## 4b. Every other new sentence a player may see: files, settings or places that Lumiverse does not have?
```
ui/building-decor.js:   bedroom: { walls: ['Painting', 'Tapestry', 'Small painting', 'Mirror'], lights: 'Wall lamp', corners: ['Potted plant', 'Coat rack', 'Tall fern'], tops: ['Vase of flowers', 'Books', 'Water jug', 'Letters'], floor: ['Dresser', 'Bookcase', 'Chest', 'Dresser'], rug: 'Rug' },
ui/building-decor.js:   living: { walls: ['Landscape painting', 'Portrait', 'Mirror', 'Tapestry'], lights: 'Wall lamp', corners: ['Potted plant', 'Tall fern', 'Bust'], tops: ['Vase of flowers', 'Books', 'Tea set', 'Candles'], floor: ['Bookcase', 'Sideboard', 'Grandfather clock', 'Display case'], rug: 'Rug' },
ui/building-decor.js:   study: { walls: ['Portrait', 'Wall map', 'Painting'], lights: 'Wall lamp', corners: ['Potted plant', 'Globe', 'Bust'], tops: ['Papers', 'Books', 'Bottles'], floor: ['Bookcase', 'Filing cabinet', 'Display case', 'Grandfather clock'], rug: 'Rug' },
ui/building-decor.js:   library: { walls: ['Portrait', 'Wall map', 'Tapestry'], lights: 'Wall lamp', corners: ['Potted plant', 'Globe', 'Bust'], tops: ['Books', 'Scrolls', 'Candles'], floor: ['Bookcase', 'Bookcase', 'Display case', 'Bench'], rug: 'Rug' },
ui/building-decor.js:   kitchen: { walls: ['Pot rack', 'Spice rack', 'Hanging herbs'], lights: 'Wall lamp', corners: ['Potted herbs', 'Barrel'], tops: ['Bread', 'Bottles', 'Fruit bowl', 'Plates'], floor: ['Pantry shelf', 'Barrel+Sacks', 'Crate+Basket', 'Butcher\'s block'] },
ui/building-decor.js:   dining: { walls: ['Landscape painting', 'Portrait', 'Mirror', 'Tapestry'], lights: 'Wall lamp', corners: ['Potted plant', 'Tall fern', 'Bust'], tops: ['Candles', 'Vase of flowers', 'Fruit bowl', 'Bottles'], floor: ['Sideboard', 'Display case', 'Grandfather clock', 'Wine rack'], rug: 'Rug' },
ui/building-decor.js:   bath: { walls: ['Mirror', 'Towel hooks'], lights: 'Wall lamp', corners: ['Potted plant', 'Laundry basket'], tops: ['Towels', 'Bottles'], floor: ['Linen cabinet', 'Bench'], rug: 'Bath mat' },
ui/building-decor.js:   entrance: { walls: ['Mirror', 'Portrait', 'Tapestry', 'Landscape painting'], lights: 'Wall lamp', corners: ['Potted plant', 'Coat rack', 'Suit of armor'], tops: ['Vase of flowers', 'Letters', 'Candles'], floor: ['Console table', 'Bench', 'Console table'], rug: 'Rug' },
ui/building-decor.js:   hallway: { walls: ['Painting', 'Portrait', 'Tapestry', 'Mirror', 'Landscape painting'], lights: 'Wall lamp', corners: ['Potted plant', 'Tall fern', 'Bust'], tops: ['Vase of flowers', 'Candles', 'Vase'], floor: ['Console table', 'Bench', 'Bust', 'Potted plant'], rug: 'Runner' },
ui/building-decor.js:   tavern: { walls: ['Notice board', 'Mounted antlers', 'Painting', 'Trophy'], lights: 'Wall lamp', corners: ['Coat rack', 'Barrel', 'Potted plant'], tops: ['Mugs', 'Candles', 'Bread', 'Bottles'], floor: ['Barrel+Barrel', 'Wine rack', 'Bench', 'Crate+Sacks'] },
ui/building-decor.js:   throne: { walls: ['Banner', 'Tapestry', 'Banner'], lights: 'Wall torch', corners: ['Brazier', 'Suit of armor'], tops: ['Candles', 'Vase of flowers'], floor: ['Suit of armor', 'Statue', 'Bench', 'Statue'], rug: 'Carpet' },
ui/building-decor.js:   ballroom: { walls: ['Mirror', 'Tapestry', 'Portrait', 'Mirror'], lights: 'Wall lamp', corners: ['Tall fern', 'Statue'], tops: ['Vase of flowers', 'Goblets', 'Candles'], floor: ['Side table', 'Statue', 'Bench', 'Console table'], rug: 'Carpet' },
ui/building-decor.js:   chapel: { walls: ['Tapestry', 'Icon painting', 'Banner'], lights: 'Wall torch', corners: ['Statue', 'Potted plant'], tops: ['Holy book', 'Candles', 'Vase of flowers'], floor: ['Statue', 'Candle stand'], rug: 'Carpet' },
ui/building-decor.js:   infirmary: { walls: ['Notice board', 'Mirror', 'Medicine shelf'], lights: 'Wall lamp', corners: ['Potted herbs', 'Laundry basket'], tops: ['Bottles', 'Towels', 'Papers', 'Water jug'], floor: ['Medicine cabinet', 'Linen cabinet', 'Bench'] },
ui/building-decor.js:   training: { walls: ['Banner', 'Mounted trophy', 'Notice board'], lights: 'Wall torch', corners: ['Training dummy', 'Suit of armor'], tops: ['Towels', 'Water jug'], floor: ['Weapon rack', 'Bench', 'Chest', 'Barrel+Barrel'] },
ui/building-decor.js:   music: { walls: ['Portrait', 'Tapestry', 'Mirror'], lights: 'Wall lamp', corners: ['Potted plant', 'Bust'], tops: ['Sheet music', 'Vase of flowers', 'Candles'], floor: ['Music shelf', 'Settee', 'Sideboard'], rug: 'Rug' },
ui/building-decor.js:   nursery: { walls: ['Small painting', 'Tapestry', 'Small painting'], lights: 'Wall lamp', corners: ['Potted plant', 'Toy basket'], tops: ['Books', 'Flowers'], floor: ['Dresser', 'Bookcase', 'Toy chest'], rug: 'Rug' },
ui/building-decor.js:   garden: { walls: ['Hanging herbs', 'Wall shelf'], lights: 'Wall lamp', corners: ['Tall fern', 'Potted palm'], tops: ['Flowers', 'Tea set'], floor: ['Potted palm+Flower pots', 'Bench', 'Potted plant', 'Statue', 'Shrub+Shrub'] },
ui/building-decor.js:   storage: { walls: ['Tool rack', 'Wall hooks'], lights: 'Wall lamp', corners: ['Barrel', 'Sacks'], tops: ['Jars', 'Bottles'], floor: ['Crate+Crate', 'Shelves', 'Barrel+Barrel', 'Sacks+Crate', 'Chest'] },
ui/building-decor.js:   class: { walls: ['Wall map', 'Notice board', 'Framed certificate'], lights: 'Wall lamp', corners: ['Potted plant', 'Globe'], tops: ['Books', 'Papers'], floor: ['Bookcase', 'Lockers'] },
ui/building-decor.js:   smithy: { walls: ['Tool rack', 'Wall hooks'], lights: 'Wall torch', corners: ['Barrel', 'Firewood'], tops: ['Daggers', 'Jug'], floor: ['Weapon rack', 'Crate+Barrel', 'Chest', 'Sacks+Crate'] },
ui/building-decor.js:   shop: { walls: ['Notice board', 'Wall shelf', 'Painting'], lights: 'Wall lamp', corners: ['Potted plant', 'Barrel'], tops: ['Jars', 'Bottles', 'Ledger', 'Vase'], floor: ['Goods shelf', 'Display case', 'Barrel+Crate', 'Goods shelf'] },
ui/building-decor.js:   rough: { walls: ['Wall hooks'], lights: 'Wall torch', corners: ['Barrel', 'Bucket'], tops: ['Candles', 'Jug'], floor: ['Crate+Barrel', 'Sacks'] },
ui/building-decor.js:   room: { walls: ['Painting', 'Mirror', 'Tapestry'], lights: 'Wall lamp', corners: ['Potted plant', 'Tall fern'], tops: ['Vase of flowers', 'Books', 'Candles'], floor: ['Bookcase', 'Cabinet', 'Chest'], rug: 'Rug' },
ui/building-decor.js: const NOW = new Map(Object.entries({ 'Tapestry': 'Poster', 'Wall torch': 'Wall lamp', 'Candles': 'Table lamp', 'Inkwell and quill': 'Laptop', 'Trophy': 'Framed certificate', 'Mounted antlers': 'Poster', 'Suit of armor': 'Tall fern', 'Portrait': 'Framed photograph', 'Hanging herbs': 'Poster', 'Banner
ui/building-decor.js:     if (near(seat, ['table', 'nightstand', 'desk', 'lamp'], seat.type === 'sofa' ? .6 : 1.6) && seat.type !== 'sofa' || added.filter(item => item.name === 'Side table').length > 1) continue;
ui/building-decor.js:     for (const [x, y] of spots) { const table = put('Side table', x, y, 0, { w: 1.1, d: 1.1 }); if (table) { put('Table lamp', x + .13, y + .13, 0, { w: .84, d: .84, mate: table }); break; } }
ui/building-decor.js:     const flat = host.width >= host.height, size = Math.max(host.width, host.height), shares = host.type === 'table' && size >= 7 ? [.5, .2, .8] : [.5], first = next(style.tops, seed % style.tops.length), second = shares.length > 1 ? now(first === 'Candles' ? 'Vase of flowers' : 'Candles') : '';
ui/building-diagram.js:   return `<g class="bd-room-control ${current ? 'is-current' : ''} ${selected ? 'is-selected' : ''}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${esc(room.unexplored ? 'Unexplored room' : room.name)}${current ? '. Your current room' : '. Not your current room'}${count ? `. ${c
ui/building-diagram.js:   return { clip: `<clipPath id="${prefix}-mass"><path d="${d}" clip-rule="evenodd"/></clipPath>`, art: `<g class="bd-mass" stroke-linejoin="round"><path d="${d}" transform="translate(16 ${FACE + 18})" fill="#05080A" fill-opacity=".4" fill-rule="evenodd"/><path d="${d}" transform="translate(0 ${FACE}
ui/building-diagram.js:   const a = editing ? `role="button" tabindex="0" aria-label="${esc(`Edit ${name} in ${room.name}. Drag, or use the arrow keys, to move. Alt with the arrow keys resizes; R turns it.`)}" data-action="layout:furniture-edit" data-draggable="true" ${attrs(location, room.id, item.id)}` : `aria-hidden="tr
ui/building-diagram.js:     return `<g class="bd-pin" role="img" aria-label="${esc(`Useful now: ${said}`)}"><title>${esc(said)}</title><ellipse cx="${num(x + 1.4)}" cy="${num(y + .6)}" rx="3" ry="1.3" fill="#000" fill-opacity=".45"/>${needle} stroke="#17110C" stroke-width="2.6" stroke-opacity=".55"/>${needle} stroke="#EDF2
ui/building-diagram.js:   const title = `${opening.type === 'window' ? 'Window' : SECRET.test(opening.note ?? '') ? 'Secret door' : 'Door'} · ${room.name} · ${opening.note || `${opening.wall} wall`}`;
ui/building-diagram.js:   const defs = `<defs>${outside?.defs ?? ''}${roof?.clip ?? ''}${grounds ? `<pattern id="${prefix}-roof" width="36" height="28" patternUnits="userSpaceOnUse">${ROOFING[grounds.roof] ?? ROOFING.slate}</pattern><radialGradient id="${prefix}-rim" cx=".5" cy=".5" r=".71"><stop offset=".74" stop-color="#
ui/building-diagram.js:   return `<div class="bd-building-diagram ${editing ? 'is-editing' : ''}${close ? ' is-room' : ''}${grounds ? ' is-grounds' : ''}"><div class="bd-scroll-region" role="region" tabindex="0" aria-label="Scrollable floor plan of ${esc(location.name)}${esc(floorText)}"><div class="bd-canvas-size" style="
ui/building-furnish.js:     p.wall('cabinet', 1.8, 1.1, 'right', .7, 'Linen cabinet');
ui/building-furnish.js:     if (tub) p.put('rug', 1.4, 2.2, tub.local.u < p.LW / 2 ? tub.local.u + tub.local.a + .15 : tub.local.u - 1.55, tub.local.v + tub.local.b / 2 - 1.1, 0, 'Bath mat');
ui/building-furnish.js:     p.wall('barrel', 1.4, 1.4, 'far', .9, 'Quenching barrel');
ui/building-furnish.js:     p.wall('crate', 1.6, 1.4, 'left', .85, 'Iron bars crate');
ui/building-furnish.js:     p.wall('counter', Math.min(6, p.LW * .5), 1.4, 'left', .4, 'Sales counter');
ui/building-furnish.js:     for (const share of [.25, .75]) p.wall('cabinet', 3.4, 1.1, 'far', share, 'Goods shelf');
ui/building-furnish.js:     p.center('table', 3, 1.8, .55, .55, 0, 'Display table');
ui/building-grounds-art.js:           flat.push(`<g clip-path="url(#${id(`rock${flat.length}`)})">${art}</g>`); clips.push(`<clipPath id="${id(`rock${flat.length - 1}`)}">${R(x, y, w, h, '#fff')}</clipPath>`); break;
ui/building-grounds-art.js:   const make = shapes(prefix, g.season), defs = [...clips, speckle(id('ground'), look, g.ground), ...(used.has('cobbles') || g.ground === 'stone' ? [cobbles(id('cobbles'), '#5F5C56', '#7B7770', '#726E67')] : []), ...(used.has('glow') ? [`<radialGradient id="${id('glow')}"><stop offset="0" stop-color
ui/building-grounds.js:   const street = (back = 'Back lane') => { if (village && !city) { item('Village road', 'front, 7 m'); return; } item(modern ? 'Street' : 'Main street', 'front, 5 m'); item(back, back === 'Alley' ? 'back, 7 m' : 'back, 15 m'); item(modern ? 'Street lights' : 'Street lamps', 'along the street', { cou
ui/building-grounds.js:   const woods = () => item(high ? 'Pine forest' : 'Forest', 'back, left and right, 24 m');
ui/building-grounds.js:     item('Curtain wall', 'all around, 28 m'); item('Gatehouse', 'front, 28 m'); item('Paved courtyard', 'front'); item('Towers', 'at the corners of the wall', { count: 4 });
ui/building-grounds.js:     item('Stables'); item('Smithy', '', { size: [7, 5] }); item('Barracks', 'right', { size: [6, 12] }); item('Castle chapel', '', { size: [6, 9] }); item('Training yard', '', { size: [11, 9] }); item('Well', 'front'); item('Kitchen garden', 'back', { size: [12, 7] }); item('Hay bales', '', { count:
ui/building-grounds.js:     item(city ? 'Estate wall' : 'Iron fence', 'all around, 28 m'); item('Iron gate', 'front, 28 m'); item(city ? 'Street' : 'Country road', 'front, 33 m'); item('Gravel drive', 'front, from the gate to the door'); item('Fountain', 'in the drive');
ui/building-grounds.js:     item(some(2) ? 'Coach house' : 'Stables'); item('Carriage'); item('Kitchen garden', '', { size: [9, 6] }); item('Greenhouse', '', { size: [6, 4] }); item('Rose garden', 'back', { size: [14, 8] }); item('Pond', '', { size: [10, 7] }); item('Gazebo'); item('Benches', 'beside the rose garden', { co
ui/building-grounds.js:     if (city) { street(); item(modern ? 'Parking lot' : 'Stable'); } else { item('Main road', 'front, 9 m'); item(modern ? 'Parking lot' : 'Stable'); item('Kitchen garden', '', { size: [7, 5] }); }
ui/building-grounds.js:     item(modern ? 'Neon sign' : 'Hanging sign', 'front, beside the door'); item(modern ? 'Bins' : 'Barrels', 'back, against the wall', { count: 3 });
ui/building-grounds.js:     if (modern) item('Cars', 'in the parking lot', { count: 3 }); else { if (!city) { item('Wagon'); item('Hitching post', 'front, 3 m'); item('Benches', 'flanking the front door', { count: 2 }); } item('Hay bales', '', { count: 2 }); item('Well'); item('Woodpile', 'back, against the wall'); }
ui/building-grounds.js:     item('School wall', 'all around, 28 m'); item('School gate', 'front, 28 m'); item(city || modern ? 'Street' : 'Road', 'front, 33 m'); item('Avenue', 'front, from the gate to the door'); item(modern ? 'Sports field' : 'Training yard', 'back', { size: [24, 13] }); item(modern ? 'Gymnasium building
ui/building-grounds.js:     item('Low stone wall', 'all around, 24 m'); item('Lychgate', 'front, 24 m'); item(city ? 'Street' : village ? 'Village road' : 'Road', 'front, 29 m'); item('Stone path', 'front, from the gate to the door'); item('Graveyard', '', { size: [11, 15] }); item('Yew trees', 'along the path', { count: 4
ui/building-grounds.js:     item('High wall', 'all around, 25 m'); item('Iron gate', 'front, 25 m'); item('Watchtowers', 'at the corners of the wall', { count: 4 }); item('Road', 'front, 30 m'); item('Exercise yard', '', { size: [12, 16] }); item('Guard house', '', { size: [7, 9] }); item('Storage shed');
ui/building-grounds.js:   } else if (kind === 'tower') { item('Winding path', 'front, from the door'); item('Tool shed'); item('Vegetable patch', '', { size: [6, 4] }); item('Woodpile', 'against the wall'); item('Well'); if (!coast) item('Rocks', 'back', { size: [14, 7] }); if (!coast && !high && !city) woods(); }
ui/building-grounds.js:   else if (kind === 'dock') { item('Street', 'front, 11 m'); if (!coast) item('Back lane', 'back, 15 m'); item('Loading yard', 'front', { size: [16, 9] }); item('Crates', 'in the loading yard', { count: 4 }); item('Barrels', 'in the loading yard', { count: 3 }); item(modern ? 'Truck' : 'Cart'); if (
ui/building-grounds.js:   else if (kind === 'farm') { item('Dirt road', 'front, 13 m'); item(site.barn ? 'Farmhouse' : 'Barn'); item('Tool shed'); item('Hay bales', '', { count: 4 }); item('Cart'); item('Well'); item('Vegetable garden', '', { size: [8, 6] }); item('Wheat field', 'back', { size: [30, 14] }); item('Paddock',
ui/building-grounds.js:   else if (kind === 'hall') { street(city ? 'Alley' : 'Back lane'); item('Benches', 'front, against the wall', { count: 2 }); item(modern ? 'Bins' : 'Crates', 'back, against the wall', { count: 3 }); if (modern) item('Cars', 'along the street', { count: 3 }); else { item('Notice board', 'front, besi
ui/building-grounds.js:   else if (kind === 'cabin') { item('Forest', 'all around, 13 m'); item('Trail', 'front, from the door'); item('Woodpile', 'against the wall'); item('Chopping block'); item('Well'); item('Vegetable patch', '', { size: [6, 4] }); item('Smokehouse', '', { size: [3.4, 3] }); }
ui/building-grounds.js:     if (city) street(); else item(village ? 'Village road' : modern ? 'Street' : 'Country road', 'front, 11 m');
ui/building-grounds.js:     item(modern ? 'Front walk' : 'Garden path', 'front, from the door to the road'); if (!city) item(modern ? 'Fence' : 'Garden fence', 'front, 9 m');
ui/building-grounds.js:     if (city) { item(modern ? 'Terrace' : 'Paved yard', 'back', { size: [6, 3.5] }); item('Vegetable garden', 'back', { size: [6, 4] }); item('Shed', 'back'); item('Tree', 'back'); }
ui/building-grounds.js:     else { item('Vegetable garden', '', { size: [8, 5] }); item(modern ? 'Garage' : 'Shed'); item('Apple tree', 'back', { count: 2 }); }
ui/building-grounds.js:     if (modern) { item('Mailbox', 'front, beside the gate'); if (!city) { item('Car', 'beside the garage'); item('Terrace', 'back', { size: [6, 3.5] }); } } else { item('Well'); item('Woodpile', 'against the wall'); item('Bench', 'front, against the wall'); if (village && !city) { item('Chicken coop
ui/building-keep.js: export const STARTED = 'Started from the rooms the story visited.';
ui/building-keep.js:   const gone = new Set(room.gone ?? []), mine = location.furniture.filter(item => item.roomId === room.id), rest = location.furniture.filter(item => item.roomId !== room.id), kept = [], // Shelves that go on around the room are several pieces of one name.
ui/building-layout.js:     <footer class="bl-plan-caption"><span>${roomCount(location)} · ${meters(location.width)} × ${meters(location.height)} m</span><span>${icon('save')}Saved layout</span></footer></section><aside class="bl-inspector" aria-label="People and selected room">${renderPeople(location, scene)}${renderRoo
ui/building-layout.js:   return `<div class="bl-zoom" role="group" aria-label="Floor plan zoom">${button(icon('minus'), 'zoom-out', `${data(location)} aria-label="Zoom out" ${zoom <= ZOOM_OUT_FLOOR ? 'disabled' : ''}`, 'bl-square-button')}${button(Math.round(zoom * 100) + '%', 'zoom-reset', `${data(location)} aria-label="
ui/building-layout.js: const replyLabel = index => index < 0 ? 'an earlier chat' : Number.isSafeInteger(index) ? `reply ${index + 1}` : 'the World State';
ui/building-layout.js: const viewToggle = (location, shown) => `<div class="bl-view" role="group" aria-label="What the plan shows">${[['room', 'This room'], ['whole', 'Whole building']].map(([view, label]) => button(label, `view-${view}`, `${data(location)} aria-pressed="${view === shown}"`, 'bl-view-option')).join('')}</
ui/building-layout.js:   const said = ['story', 'state'].filter(name => record?.[name]).map(name => `<p class="bl-room-${name}"><span>${name === 'story' ? 'Its story' : 'Now'}</span>${esc(record[name])}</p>`).join('');
ui/building-layout.js:   return `<section class="bl-inspector-section bl-room-about"><header class="bl-section-heading"><div><span class="bl-eyebrow">About this room</span><h2>${esc(room.name)}</h2></div></header>${said}<p class="bl-room-size">${esc(size)}</p>${things}${record ? '' : `<p class="bl-section-help">The story 
ui/building-layout.js:   const said = ['story', 'state'].filter(name => record?.[name]).map(name => `<p class="bl-room-${name}"><span>${name === 'story' ? 'Its story' : 'Now'}</span>${esc(record[name])}</p>`).join(''), list = names.map(name => `<li>${esc(name)}</li>`).join(''), size = `About 25 m around ${building.name}`;
ui/building-layout.js:   return `<section class="bl-inspector-section bl-room-about"><header class="bl-section-heading"><div><span class="bl-eyebrow">Outside</span><h2>${esc(building.name)}</h2></div></header>${said}<p class="bl-room-size">${esc(size)}</p><ul class="bl-room-things">${list}</ul>${ground.told ? '' : '<p cla
ui/building-layout.js:   const plain = bare || flat || guessed ? `<div class="bl-track-callout">${icon('info')}<span>${bare ? 'This saved plan has no hallways, doors or furniture yet.' : guessed ? 'This saved plan has a floor the story never mentioned. Redrawn, it goes without it.' : 'This saved plan has one floor, but th
ui/building-layout.js:   const title = open ? `${esc(outdoorName(view.story.place))} <span>· You are here</span>` : here && currentLevel !== null && level !== currentLevel ? `${levelName(level)} <span>· You are ${currentLevel < 0 ? 'in the basement' : `on the ${levelName(currentLevel).toLowerCase()}`}</span>` : here ? (
ui/building-layout.js:   const eyebrow = open ? (ground.told ? 'As the story tells it' : 'Sketch from the story') : plan.saved ? 'Your saved floor plan' : 'Sketch from the story';
ui/building-layout.js:   const kindNote = open ? `${icon('info')}${ground.told ? 'The ground around the building, as the replies describe it.' : 'A guess from the kind of place, until a reply describes it.'}` : plan.saved ? `${icon('save')}Saved layout` : `${icon('info')}A sketch: rooms appear as the story visits them. Th
ui/building-layout.js:   return `<div class="bl-workbench"><section class="bl-plan-panel" aria-label="Floor plan of ${esc(location.name)}"><header class="bl-plan-toolbar"><div><span class="bl-eyebrow">${eyebrow}</span><h2>${title}</h2></div><div class="bl-plan-actions">${toggle}${zoomControls(location, kind)}</div></heade
ui/building-layout.js:     heading = `<span class="bl-eyebrow">Where the story is now</span><strong>${bdi(outdoorName(place))} · ${bdi(place.beside.name)}</strong>${source}`;
ui/building-layout.js:   if (place.status !== 'inside' && !open) return note(place.status === 'outside' ? (place.near ? `Outside ${place.near}` : 'Outdoors') : place.status === 'none' ? 'No location yet' : place.room || place.text || 'Somewhere else', place.status === 'none' ? 'A floor plan appears once a reply says which
ui/building-layout.js:   const about = selected ? `<p class="bl-panel-picked"><strong>${esc(selected.unexplored ? 'Not explored yet.' : selected.name + '.')}</strong> ${selected.unexplored ? 'It appears once the story goes in.' : ''}</p>` : '';
ui/building-layout.js:   const html = `<div class="bl-panel"><section class="bl-panel-plan" aria-label="Floor plan of ${esc(location.name)}"><header><div><h3>${esc(where)}</h3><p>${[open || place.room ? bdi(building.name) : '', esc(floor)].filter(Boolean).join(' · ')}</p></div><div class="bl-panel-tools">${plan.toggle}${
ui/building-layout.js:   api.modal({ title: 'Saved locations', body: `<p class="bl-modal-intro">Return to the same floor plan, or take your locations into a new chat.</p><div class="bl-location-list" data-layout-library>${locations.map(location => `<article class="bl-location-card"><span class="bl-location-card-icon">${ic
ui/building-layout.js:   api.modal({ title: location ? 'Edit building' : 'Enter a new building', body: `<div class="bl-editor" data-layout-form="location" data-guard-changes ${stamp(location)}>${field('Building name', input('name', location?.name || '', 'maxlength="80" required placeholder="e.g. Willow House"'))}${field('
ui/building-layout.js:   api.modal({ title: room ? `Edit ${room.name}` : 'Add a room', body: `<div class="bl-editor" data-layout-form="room" data-guard-changes ${stamp(location)} data-id="${esc(source.id)}">${field('Room name', input('name', source.name, 'maxlength="80" required placeholder="e.g. Living room"'))}<div clas
ui/building-layout.js:   api.modal({ title: item ? 'Edit furnishing' : 'Add furniture', body: `<div class="bl-editor" data-layout-form="furniture" data-guard-changes ${stamp(location)} data-id="${esc(source.id)}"><div class="form-grid">${field('Furniture type', select('type', TYPE_CHOICES, source.type))}${field('Room', se
ui/building-layout.js:   api.modal({ title: item ? 'Edit door or window' : 'Add a door or window', body: `<div class="bl-editor" data-layout-form="opening" data-guard-changes ${stamp(location)} data-id="${esc(source.id)}"><div class="form-grid">${field('Opening', select('type', [{ id: 'door', label: 'Door' }, { id: 'windo
ui/building-layout.js:     sketch.description = `${STARTED} Edit it to match the building.`;
ui/building-model.js:       if (!scale) throw new TypeError(`${item.name} does not fit into ${room.name} as it is shaped. Make it smaller, or move it to another room first.`);
ui/building-model.js:       else throw new TypeError(`A door of ${room.name} has no wall left with this shape. Move it to another wall first.`);
ui/building-people.js:     const chain = at => order.map((_, n) => { const row = Math.floor(n / 5), inRow = Math.min(5, order.length - row * 5); const u = (n % 5 - (inRow - 1) / 2) * CHAIN, v = (row - (rows - 1) / 2) * CHAIN; return upright ? { x: at.x + v, y: at.y + u } : { x: at.x + u, y: at.y + v }; });
ui/building-pieces.js:   piece('fourposter', 'Four-poster bed', 4.2, 4.6, 'wall', { tall: true }), piece('bunkbed', 'Bunk bed', 2.2, 4.2, 'wall', { tall: true }), piece('crib', 'Cradle', 1.4, 2.2, 'wall'),
ui/building-pieces.js:   piece('bedroll', 'Bedroll', 1.6, 3.8, 'floor'), piece('hammock', 'Hammock', 1.8, 5, 'floor'), piece('stool', 'Stool', .8, .8), piece('chaise', 'Chaise longue', 1.7, 3.8, 'floor'),
ui/building-pieces.js:   piece('vanity', 'Dressing table', 2.4, 1.2, 'wall'), piece('workbench', 'Workbench', 4, 1.6, 'wall'), piece('lectern', 'Lectern', 1.2, 1), piece('altar', 'Altar', 4, 1.6, 'wall'),
ui/building-pieces.js:   piece('cauldron', 'Cauldron', 1.6, 1.6), piece('alchemy', 'Alchemy set', 2, 1, 'top'), piece('computer', 'Computer', 1.4, .9, 'top'),
ui/building-pieces.js:   piece('chest', 'Chest', 2, 1.1, 'wall'), piece('dresser', 'Dresser', 2.6, 1.1, 'wall'), piece('displaycase', 'Display case', 2.4, 1.1, 'wall'), piece('weaponrack', 'Weapon rack', 3, .8, 'wall', { tall: true }),
ui/building-pieces.js:   piece('armorstand', 'Armor stand', 1.3, 1.1, 'wall', { tall: true }), piece('coatrack', 'Coat rack', 1.1, 1.1, 'wall', { tall: true }), piece('winerack', 'Wine rack', 2.8, 1, 'wall', { tall: true }),
ui/building-pieces.js:   piece('sacks', 'Sacks', 1.8, 1.4, 'wall'), piece('basket', 'Basket', 1, 1), piece('luggage', 'Luggage', 1.4, .9), piece('fridge', 'Fridge', 1.4, 1.4, 'wall', { tall: true }), piece('washer', 'Washing machine', 1.3, 1.3, 'wall'),
ui/building-pieces.js:   piece('lamp', 'Lamp', .9, .9, 'top'), piece('candles', 'Candles', .8, .8, 'top'), piece('brazier', 'Brazier', 1.4, 1.4), piece('mirror', 'Mirror', 1.4, .5, 'hang'), piece('screen', 'Folding screen', 3.2, .8),
ui/building-pieces.js:   piece('curtain', 'Curtain', 2.6, .5, 'hang'), piece('statue', 'Statue', 1.4, 1.4), piece('painting', 'Painting', 1.8, .4, 'hang'), piece('banner', 'Banner', 1.4, .4, 'hang'), piece('wallshelf', 'Wall shelf or hooks', 2.2, .6, 'hang'), piece('vase', 'Vase', .8, .8, 'top'),
ui/building-pieces.js:   piece('clock', 'Clock', 1.1, .8, 'wall', { tall: true }), piece('globe', 'Globe', 1.1, 1.1), piece('trophy', 'Trophy', 1.2, .8, 'hang'), piece('sconce', 'Wall lamp', .8, .7, 'hang'), piece('television', 'Television', 2.6, .5, 'wall'), piece('harp', 'Harp', 1.8, 1.2),
ui/building-pieces.js:   piece('pillar', 'Pillar', 1.2, 1.2), piece('fountain', 'Fountain', 3.6, 3.6), piece('pool', 'Pool', 7, 4.6), piece('bars', 'Iron bars', 5, .5), piece('ladder', 'Ladder', 1.2, .7, 'wall', { tall: true }), piece('toilet', 'Toilet', 1.1, 1.5, 'wall'),
ui/building-pieces.js:   piece('cage', 'Cage', 1.8, 1.8), piece('dummy', 'Training dummy', 1.2, 1.2),
ui/building-pieces.js:   piece('weapon', 'Weapon', 2, .5, 'top'), piece('arms', 'Weapon on the wall', 2.2, .4, 'hang'), piece('blackboard', 'Blackboard', 5, .4, 'hang'), piece('whiteboard', 'Whiteboard', 4, .4, 'hang'), piece('noticeboard', 'Notice board', 2.6, .4, 'hang'), piece('gun', 'Gun', .9, .6, 'top'), piece('rifle
ui/building-plans.js: const HALLS = { turn: ['Hallway', 'Around the corner'], branch: ['Hallway', 'Side hallway'], bend: ['Hallway', 'Around the corner', 'Far hallway'], wings: ['Hallway', 'Left hallway', 'Right hallway'], ring: ['Hallway', 'Left hallway', 'Right hallway', 'Back hallway'], hub: [] };
ui/building-plans.js:   if (spine) halls.push({ x: 0, y: halls[0].y, width: HALL, height: halls.at(-1).y + halls.at(-1).height - halls[0].y, name: 'Main hall' });
ui/building-rooms.js:       if (main) { const { wall, share } = along('near', Math.min(.8, Math.max(.2, spot.share ?? .5))), offset = fit(wall, width, share, main, behind); if (offset !== null) Object.assign(main, { offset, width }); if (door.note) main.note = SECRET.test(main.note ?? '') && !SECRET.test(door.note) ? `Se
ui/building-shapes.js: export const SHAPE_LABELS = Object.freeze([{ id: 'rectangle', label: 'Rectangle' }, { id: 'l', label: 'L-shaped' }, { id: 'u', label: 'U-shaped' }, { id: 't', label: 'T-shaped' }, { id: 'z', label: 'Zigzag' }, { id: 'cross', label: 'Cross-shaped' }, { id: 'triangle', label: 'Triangle' }, { id: 'alco
ui/building-site.js:     plant('court', rect, { under: true, name: groundTold(record.floor) === 'stone' ? 'Paved yard' : 'Yard' });
ui/building-track.js:     doors.push({ id: `door_${one.id}`, roomId: one.id, ...doorTo(one, wall, meetings(one, [spot.hall], wall), SECRET_DOOR), note: SECRET.test(told?.note ?? '') ? told.note.slice(0, 120) : 'Secret door' });
ui/building-track.js: const PLAIN_HALL = new RegExp(`^(?:${[...HALL_NAMES, 'Main hall', 'Stairs'].join('|')})(?: \\d+)?$`, 'iu');
ui/building-track.js:   if (link && room.kind !== 'hall' && next.openings.length < BUILDING_LIMITS.openings) addDoor(next, room, link.meet, host && spot.hall === host ? 'Secret door' : '');
ui/rooms-model.js:     record.story ? `Story: ${record.story}` : '', record.state ? `State: ${record.state}` : '', items.length ? `Items: ${shown.map(brief).join('; ')}${items.length > shown.length ? `; ${items.length - shown.length} smaller things` : ''}` : '', here && items.some(item => item.use) ? `Useful now: ${it
ui/rooms-model.js:   if (together.length) lines.push(`Close together now, drawn as (oo): ${together.map(group => group.names.join(' + ') + (group.on ? ` (${group.on})` : '')).join('; ')}.`);
ui/rooms-model.js:   const changed = 'a thing brought in, moved, broken, taken away or left behind, a new detail, a new state. Nothing changed: no Room_Update.';
ui/rooms-model.js:   const walls = '- Walls as seen from the main door: it is in the near wall, the far wall is opposite, then left and right. Meters, width x depth. "brought by NAME" leaves with them, "left by NAME" stays.';
ui/rooms-model.js:   const reason = '- Reason before you write. A room without a record: what it is for and who uses it, then wall by wall what stands and hangs there in sizes that fit, a clear way of 1 m from the door to everything, nothing overlapping or adrift in the middle.';
ui/rooms-model.js:   const people = '- Everyone, each reply: reason where they are and let their Position say it: a real spot of the room they could walk to, a seat of their own while one is free, space around them, and whom or what they face; never in furniture or walls, never crowded unless the story has them close,
ui/rooms-model.js:   const useful = '- Useful: at most 4 things the player can see here and could use in this very scene (a key, a weapon, a letter, a clue), never furniture or decoration; the plan pins them. List them all again when that changes, or "Useful: nothing".';
ui/rooms-model.js:   const things = '12 to 20 items: furniture first, then what hangs on walls, stands in corners and lies about (paintings, plants, lamps, rugs, small things) as suits the place, bare only where the story has it so. No people.';
ui/rooms-model.js:   const head = `[ROOMS: the player sees a floor plan drawn from your <Room_Update>.${here ? ' Keep the story true to the room above.' : ''}${others.length ? ` On record already: ${others.join(', ')}.` : ''}`, frame = 'In the hidden comment all updates share, after the story, in English, with only th
ui/rooms-model.js:   const around = outside ? [`- ${outside} has no outside on record: add it once, now, as "Room: ${OUTSIDE}, ${outside}", the 25 m of ground around it. Take what the story, the character card and the lore say of it, then reason the rest out like a site plan for its place, time and people, a purpose f
ui/rooms-model.js:     ...(told ? [`- Report only what changed, things by their name above: ${changed}`] : []),
ui/rooms-model.js:     `- ${told ? 'If' : 'When'} the scene ${told ? 'moves to' : 'enters'} a room without a record, describe that one whole, once: first gather all the story, the character card and the lore say of it, then invent with care only what they leave open. A size and arrangement of its own, ${things}${told 
ui/rooms-model.js:     ...(outside ? [] : [`- Outdoors is no room: a yard, garden or street at a building goes in as "Room: ${OUTSIDE}, BUILDING", the ground all around by side and distance ("Road | front, 12 m", "Stable | left, 10 m | 10 x 6 m"), no size or doors.`]),
ui/rooms-model.js:     ...around, reason, people, useful, walls, secret, frame, '<Room_Update>', 'Room: room, building', 'State: how it is now', item, ...rest, pinned, 'For a room without a record also:', ...size, '</Room_Update>]');
ui/rooms-model.js:     `- ${where} has no record yet: describe it in this reply, or the room the scene ends in. A room without a record is described whole, once, when the scene is in it. First go through all the story, the character card and the lore say of it; invent with care only what they leave open, to fit that k
ui/systems.js:   { id: 'layout', title: 'Building Layout', key: 'layout.enabled', symbol: 'home', without: 'No floor plan is drawn, and replies are no longer asked to describe the rooms. Your saved buildings are kept, and are back when you switch it on.' },
```
## 5. What the workspace asks of its host (host-state.js, ui/main.js)
```diff
diff --git a/host-state.js b/host-state.js
index e2ec6b9..07b9b92 100644
--- a/host-state.js
+++ b/host-state.js
@@ -39,7 +39,7 @@ function validateState(value) {
 export function openWorkspace({key, storage, rawStorage = storage, isCurrent, hasChat = true, sharing, setSharing, dock, setDock, summaries, setSummaries, nextChat, continueChat, parseForFrame = JSON.parse, readPresetName, readPresetMode, readReleaseStatus,
   readStoryUpdates, requestStoryUpdate,
   lookupFamilyCards,
-  currentSpeaker, inspectDialogue, didSave, queuePublicContext, publicContextStatus, readNotebook, readWorldState, readWorldChanges, readBonds, readAbilities, readReputation, readRivals, readFamily, readRelations, readSeeds, readBody, readQuests, readColors, readBlocks, readWriting, useRelease, presetEdited, readActiveLore, dev, freshState, closeWorkspace}) {
+  currentSpeaker, inspectDialogue, didSave, queuePublicContext, publicContextStatus, readNotebook, readWorldState, readWorldChanges, readBonds, readAbilities, readReputation, readRivals, readFamily, readRelations, readSeeds, readRooms, readBody, readQuests, readColors, readBlocks, readWriting, useRelease, presetEdited, readActiveLore, dev, freshState, closeWorkspace}) {
   let previous;
   let read = false;
   let damaged = false;
@@ -144,6 +144,10 @@ export function openWorkspace({key, storage, rawStorage = storage, isCurrent, ha
       assertCurrent();
       return parseForFrame(JSON.stringify(readRelations?.() ?? null));
     },
+    readRooms() {
+      assertCurrent();
+      return parseForFrame(JSON.stringify(readRooms?.() ?? null));
+    },
     readSeeds() {
       assertCurrent();
       return parseForFrame(JSON.stringify(readSeeds?.() ?? null));
```
## 6. Presets
## 7. All other changed files: by file
```
 CHANGELOG.md               |  29 ++++
 chat-branch.js             |   2 +-
 host-state.js              |   6 +-
 index.js                   |  12 +-
 manifest.json              |   2 +-
 native-language.js         |   5 +-
 native-rooms.js            |  92 ++++++++++++
 ui/building-art-more.js    | 359 +++++++++++++++++++++++++++++++++++++++++++++
 ui/building-art.js         |  41 +++++-
 ui/building-decor.js       | 197 +++++++++++++++++++++++++
 ui/building-diagram.css    |   4 +
 ui/building-diagram.js     | 280 ++++++++++++++++++++++++++++-------
 ui/building-facing.js      |  94 ++++++++++++
 ui/building-floors.js      | 106 +++++++++++---
 ui/building-furnish.js     | 263 +++++++++++++++++++++++++--------
 ui/building-grounds-art.js | 267 ++++++++++++++++++++++++++++++++++
 ui/building-grounds.js     | 286 ++++++++++++++++++++++++++++++++++++
 ui/building-keep.js        | 105 ++++++++++++++
 ui/building-layout.css     |  20 +++
 ui/building-layout.js      | 285 +++++++++++++++++++++++++-----------
 ui/building-mass.js        | 102 +++++++++++++
 ui/building-model.js       | 129 ++++++++++++----
 ui/building-people.js      | 277 ++++++++++++++++++++++++++++-------
 ui/building-pieces.js      | 115 +++++++++++++++
 ui/building-pins.js        |  28 ++++
 ui/building-plans.js       | 232 +++++++++++++++++++++++++++++
 ui/building-rooms.js       | 468 ++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/building-seats.js       |  52 +++++++
 ui/building-shapes.js      | 156 ++++++++++++++++++++
 ui/building-site.js        | 678 +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/building-track.js       | 485 ++++++++++++++++++++++++++++++++++++++++++-------------------
 ui/building-ways.js        |  67 +++++++++
 ui/main.js                 |   1 +
 ui/reply-blocks.js         |  10 +-
 ui/rooms-model.js          | 439 +++++++++++++++++++++++++++++++++++++++++++++++++++++++
 ui/rooms-track.js          |  72 +++++++++
 ui/system-switch.js        |   2 +
 ui/systems.js              |   2 +-
 ui/workspace-state.js      |   6 +-
 ui/world-model.js          |   9 +-
 ui/world-panels.js         |   4 +-
 41 files changed, 5301 insertions(+), 488 deletions(-)
```

# What became of each part

## Part 1: `index.js`, line by line
- `import { attachRooms }`: *ported to `src/core/core.ts`*.
- `'readRooms'` in `CHAT_READERS`: *ported to `src/workspace/bridge.ts`* (`CHAT_READERS`).
- `let rooms = null;`: *ported to `src/core/core.ts`* (`const rooms`, in `services.rooms`, Contracts version 9).
- `rooms?.refresh()` in `didSave`: *ported to `src/core/core.ts`* (`refresh()`, which the bridge's `didSave` and the backend call).
- `readRooms: () => rooms?.read()` in `addFrame`: *ported to `src/workspace/bridge.ts`*.
- The comment and `rooms = attachRooms(nativeServices)`, after Planted Seeds: *ported to `src/core/core.ts`*, at the same place.
- `readLayout` gives `rooms`: *ported to `src/frontend/inchat/readers.ts`* (`layout`). It goes through upstream's `heldReads` with the rest, so with "Open in the Background" the rooms too are held while a reply is written.
- `rooms?.dispose()`: *ported to `src/core/core.ts`* (`dispose()` goes over all `services`).

No other file written by hand is changed in the original. But one of the port's counterparts was too narrow for the new `building-layout.js`: after a click in the World State window's Building Layout tab, `src/frontend/inchat/world-panel.ts` gave the focus back only to floors and rooms. The new view and zoom buttons lost it. It now does as upstream's `host-buttons.js`: the button of the same action.

## Part 2: new files
- `native-rooms.js`: imported by `index.js` and `native-language.js`. It and what it imports ask of their host: `getContext().chat` and `.name1`, `currentScope`, `storage`, `isReleaseSelected`, and through `native-story-slot.js` the events and `setExtensionPrompt`. The port's compat context answers all of them; no `importWorldInfo`, cards or extension settings are asked for.
- `ui/rooms-model.js`, `ui/rooms-track.js`, and the `ui/building-*.js` files (`art-more`, `decor`, `facing`, `grounds-art`, `grounds`, `keep`, `mass`, `pieces`, `pins`, `plans`, `rooms`, `seats`, `shapes`, `site`, `ways`): *come along by the imports*. None reads the page, the browser's storage or the host, and none loads a picture. The pictures are SVG written in the code. `ui/building-diagram.js` measures its signs for SillyTavern's font, taking the widest of the usual ones, which holds here too.

## Parts 3 and 4
Nothing: no file is gone, and no new line names SillyTavern or the browser as the place of saves.

## Part 4b: new sentences
*Taken as they are*, all of them: names of furniture and of things on the grounds, labels and hints of the plan and its editor, the words for a model in `ui/rooms-model.js`, and the switch's `without` line in `ui/systems.js`. None speaks of a file, setting or place that Lumiverse does not have.

## Part 5: what the workspace asks of its host
- `readRooms` (a parameter of `openWorkspace`, `host.readRooms`, and `get rooms()` in `ui/main.js`): *answered in `src/workspace/bridge.ts`*; without a chat it is null, as the other readers. No old member got a new argument.

## Part 6: presets
Nothing.

## Part 7: by file
- `CHANGELOG.md`: the original's; the orchestrator writes the port's.
- `chat-branch.js`: the rooms on record go into a branch and a new chat; runs in the core as it is.
- `host-state.js`: `readRooms`; see part 5.
- `index.js`: see part 1.
- `manifest.json`: the original's version number.
- `native-language.js`: the Building Layout now writes words of its own, so it counts for the story language; runs as it is.
- `native-rooms.js`: see part 2.
- `ui/building-art.js`, `ui/building-art-more.js`: drawings of furniture; run as they are.
- `ui/building-diagram.css`, `ui/building-layout.css`: both are in the shadow roots already (`inchat/styles.ts`) and in the workspace page.
- `ui/building-diagram.js`, `ui/building-facing.js`, `ui/building-mass.js`, `ui/building-pieces.js`, `ui/building-pins.js`, `ui/building-seats.js`, `ui/building-shapes.js`, `ui/building-ways.js`: how the plan is drawn; run as they are.
- `ui/building-decor.js`, `ui/building-floors.js`, `ui/building-furnish.js`, `ui/building-grounds.js`, `ui/building-grounds-art.js`, `ui/building-plans.js`, `ui/building-rooms.js`, `ui/building-site.js`, `ui/building-track.js`: what stands in a building and around it; run as they are.
- `ui/building-keep.js`, `ui/building-model.js`: saved plans and their checks; run as they are.
- `ui/building-people.js`: where people stand, also for the instruction; runs as it is.
- `ui/building-layout.js`: the page and the window's tab (with `takeInRooms`); runs as it is, with the focus repair of part 1.
- `ui/main.js`: `rooms` from the host; see part 5.
- `ui/reply-blocks.js`: `<Room_Update>` is a hidden block, `Current_Room` its misnaming. The history filter, the lorebook scan, the memory script (`memory-script.ts` builds its pattern from these lists) and the veil (`veil.ts` likewise) take it from there. `Current_Room` counts as hidden inside a comment only, as the other records' names do: outside one the reader sees it, and the original leaves it in the history too.
- `ui/rooms-model.js`, `ui/rooms-track.js`: see part 2.
- `ui/system-switch.js`: `takeInStory` takes the rooms in, which is how "Continue in a new chat" gets them; runs in the frame.
- `ui/systems.js`, `ui/workspace-state.js`, `ui/world-model.js`, `ui/world-panels.js`: the switch's words, the two new saved fields, place names, and what the plan is told of the sky and of who is away; run as they are.

## Contracts
Pinned from the original (no approval line): the saved fields `buildingLayout.rooms` and `buildingLayout.absorbed`, and in the prompts the `[ROOMS: …]` instruction. Only additions.

## Tests
New: `tests/engine/rooms.test.ts`; in `tests/inchat/browser.ts` the room in the window and the dock. Extended: `tests/engine/next-chat.test.ts` (the rooms go along), `tests/workspace/bridge.test.ts` and `story.ts` (`readRooms`, so the side-by-side comparison has rooms to draw). Changed: `tests/workspace/build.test.ts` allows a page of 3.2 MB instead of 2.9; the original's new drawings add about 0.3 MB.
