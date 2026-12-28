/**
 * A picture beside one of upstream's stylesheets for the chat page. The build puts these into dist/assets (scripts/build.ts),
 * and src/frontend/inchat/styles.ts writes Lumiverse's address for them where upstream has its own.
 */
export const PICTURE = /url\('ui\/assets\/([\w-]+\.webp)'\)/g;
