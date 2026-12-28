/**
 * A picture that a stylesheet of the chat page shows, by the address upstream gives its own. The build puts those of
 * src/frontend/inchat/body-notice.css, which are in pictures/ beside it, into dist/assets (scripts/build.ts),
 * and src/frontend/inchat/styles.ts writes Lumiverse's address for them.
 */
export const PICTURE = /url\('ui\/assets\/([\w-]+\.webp)'\)/g;
