// Stands in for src/frontend/workspace-window.ts: it only notes which page was asked for.
export function openWorkspace(_ctx: unknown, _client: unknown, page?: string) { window.rwLab.opened.push(page ?? null); return { close() {} }; }
export const workspaceShows = () => window.rwLab.workspaceOpen;
// The name it had before, which scripts/check-scope.sh needs to open the baseline's page with these stand-ins.
export const workspaceOpen = workspaceShows;
