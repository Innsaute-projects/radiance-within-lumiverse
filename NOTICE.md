# Attribution and changes

## Radiance Within

This is a **modified port** of [Radiance Within](https://github.com/stalinjozef346-cmyk/RadianceWithin) by the Radiance
Within contributors, version 0.6.16 (commit `a1555ce7ec15b6f49783b7e2a9d588996413d4df`). An unchanged copy is in
`upstream/`, with its own notice (`upstream/NOTICE.md`) and license (`upstream/UPSTREAM_LICENSE`).

## Megumin Suite

Radiance Within is an independent overhaul of selected interface and feature organization from
[Megumin Suite](https://github.com/Arif-salah/Megumin-Suite) by KazumaONIISAN / Arif-salah. Its upstream reference is
commit `215d15b6c8bf5baf70f0f9bd3f18ce66b9cd175d`, manifest version 11.5.

## License

The material is shared under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): credit is required and
commercial use is not allowed. The bundled DM Sans and Manrope fonts are under the SIL Open Font License 1.1
(`upstream/ui/fonts/OFL.txt`).

**Neither the Radiance Within contributors nor the Megumin Suite author has endorsed this port.**

## What this port changes

- Runs as a Lumiverse (Spindle) extension with a backend and a frontend, instead of in one SillyTavern page.
- Replaces SillyTavern's chat, settings, storage, events and prompt slots with adapters for Lumiverse.
- Keeps tracked stories on the server instead of in the browser.
- Works out with code of its own which lorebook entries only hidden blocks would wake, because Lumiverse scans before an
  extension can clean the history.
- Converts the three shipped SillyTavern presets to Lumiverse presets. Their prompt texts are unchanged.
- Patches some upstream files when building (`scripts/patches.ts`).
- Leaves out Dev mode's imported engines, the Live frame, filling Megumin Suite presets, and moving stories over from
  SillyTavern.
