// Sizes of the engine version that is sent, for the token popover. Dev mode sets them once loaded.
let sizes = null;
export function setEngineSizes(next) { sizes = next ? Object.freeze({ ...next }) : null; }
export function getEngineSizes() { return sizes; }
