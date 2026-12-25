// What this browser remembers about the in-chat windows: places, sizes and what was left open.
// Upstream's own key and names, so nothing here is part of the saved workspace.
export interface Remembered {
  left?: number; top?: number; width?: number; height?: number;
  /** The window was made large. */
  big?: boolean;
  /** Folds of the World State tab, by id. */
  folds?: Record<string, boolean>;
  /** Character State: everyone's bonds, in the bars and in the window's tab, and whether the newest bar is shown open. */
  bondsAll?: boolean; stateOpen?: boolean;
}
export interface BrowserMemory { get(): Remembered; patch(patch: Remembered): void }

const KEY = 'radiance-within:hud-window';

export function browserMemory(storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage): BrowserMemory {
  // Kept for this visit when the browser refuses to store anything.
  let kept: Remembered = {};
  const get = (): Remembered => {
    try {
      const value = JSON.parse(storage().getItem(KEY) ?? 'null');
      if (value && typeof value === 'object' && !Array.isArray(value)) return { ...kept, ...value };
    } catch { /* Unreadable or refused: as remembered in this visit. */ }
    return kept;
  };
  return {
    get,
    patch(patch) {
      kept = { ...get(), ...patch };
      try { storage().setItem(KEY, JSON.stringify(kept)); } catch { /* Kept for this visit only. */ }
    },
  };
}
