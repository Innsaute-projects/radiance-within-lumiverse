// Stands in for src/frontend/workspace-window.ts: it only notes which page was asked for.
export function openWorkspace(_ctx: unknown, _client: unknown, page?: string) { window.rwLab.opened.push(page ?? null); return { close() {} }; }
export const workspaceShows = () => window.rwLab.workspaceOpen;
