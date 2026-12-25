// Stands in for src/frontend/inchat/dock-room.ts and dialogue.ts, which look at Lumiverse's own chat page.
import type { ChatPage } from '../../src/workspace/messages';

declare global { interface Window { labRoom?: ChatPage['room']; labDialogue?: ChatPage['dialogue'] } }
export const dockRoom = (): ChatPage['room'] => window.labRoom ?? 'panel';
export const inspectDialogue = (): ChatPage['dialogue'] => window.labDialogue ?? [];
