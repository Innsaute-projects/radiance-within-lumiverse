# Upstream snapshot

`upstream/` is a verbatim copy of [RadianceWithin](https://github.com/stalinjozef346-cmyk/RadianceWithin)
at commit `130a4a867e8e2694bcfc9c8c809d84f451caf3ea` (version 0.6.19, 2026-12-27), without its `.gitattributes` and `.gitignore`.

Never edit a file in there. Where the port needs different behaviour it either supplies a different host object
(`src/compat`), replaces the module with one of its own, or patches the text at build time (`scripts/patches.ts`),
where each patch must match exactly once or the build fails. To update: replace the folder with a newer copy,
change the commit above, run `scripts/check.sh`, and look at any patch that stopped matching.
