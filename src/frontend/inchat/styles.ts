// Everything this extension draws in a chat stands in a shadow root, so its styles never reach Lumiverse and
// Lumiverse's never reach it. The upstream stylesheets come in upstream's order and as they are, but for the patch in
// scripts/patches.ts and the addresses of their pictures (below).
import type { SpindleFrontendAssetsAPI } from 'lumiverse-spindle-types';
import host from '#up/host.css' with { type: 'text' };
import worldState from '#up/ui/world-state.css' with { type: 'text' };
import bonds from '#up/ui/bonds.css' with { type: 'text' };
import questState from '#up/ui/quest-state.css' with { type: 'text' };
import bodyDiagram from '#up/ui/body-diagram.css' with { type: 'text' };
import bodyState from '#up/ui/body-state.css' with { type: 'text' };
import buildingDiagram from '#up/ui/building-diagram.css' with { type: 'text' };
import buildingLayout from '#up/ui/building-layout.css' with { type: 'text' };
import livePanels from '#up/ui/live-panels.css' with { type: 'text' };
import worldLive from '#up/ui/world-live.css' with { type: 'text' };
import hostDock from '#up/host-dock.css' with { type: 'text' };
import characterState from '#up/host-character-state.css' with { type: 'text' };
import bodyNotice from './body-notice.css' with { type: 'text' };
import own from './inchat.css' with { type: 'text' };
import buttons from './buttons.css' with { type: 'text' };
import drawer from './drawer.css' with { type: 'text' };
import { PICTURE } from '../../shared/pictures.ts';

const PANELS = [host, worldState, bonds, questState, bodyDiagram, bodyState, buildingDiagram, buildingLayout, livePanels, worldLive, hostDock, characterState];
const TEXTS = {
  panels: [...PANELS, own],
  layer: [host, buttons],
  buttons: [buttons],
  bar: [host, worldState, bonds, livePanels, worldLive, characterState, bodyNotice, own],
  drawer: [drawer],
} as const;

// One parsed sheet for each text, shared by every root: a long chat has many bars.
const parsed = new Map<string, CSSStyleSheet>();
function sheetOf(text: string): CSSStyleSheet {
  let sheet = parsed.get(text);
  if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(text); parsed.set(text, sheet); }
  return sheet;
}

/**
 * An open shadow root on `element` with one set of styles. `assets`: where Lumiverse serves the pictures, for a set that shows
 * them; the page has no such address of its own. Each is fetched once something shows it, as in upstream.
 */
export function styledRoot(element: HTMLElement, kind: keyof typeof TEXTS, assets?: SpindleFrontendAssetsAPI): ShadowRoot {
  const texts = TEXTS[kind].map(text => assets ? text.replace(PICTURE, (_, name) => `url('${assets.url(name)}')`) : text);
  const root = element.attachShadow({ mode: 'open' });
  try {
    root.adoptedStyleSheets = texts.map(sheetOf);
  } catch {
    // A browser without constructed stylesheets.
    const style = document.createElement('style');
    style.textContent = texts.join('\n');
    root.append(style);
  }
  return root;
}
