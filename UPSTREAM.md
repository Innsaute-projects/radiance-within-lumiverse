# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `3134794fbe63120840e62ae4ebc8df6b08f87c71` (version 0.4.2, 2026-12-24).

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `bun run check` and `bun run test:upstream`, and look at any patch that stopped matching.
