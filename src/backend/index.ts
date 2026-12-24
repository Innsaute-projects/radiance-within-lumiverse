// The backend's entry, bundled to dist/backend.js. Lumiverse puts `spindle` in place before it loads this.
import type { SpindleAPI } from 'lumiverse-spindle-types';
import { startBackend } from './backend';

declare const spindle: SpindleAPI;
// Lumiverse holds a chat's text back until the page's tag interceptors are in place, so hidden blocks never flash
// when a chat first loads. Hosts without this simply show the text at once.
try { spindle.frontendCapabilities?.declare('message_tag_interceptor'); } catch (error) { spindle.log.warn(`Could not declare message tags: ${error}`); }
startBackend(spindle);
