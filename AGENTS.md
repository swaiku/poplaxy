# Poplaxy

Movie and series player: one Svelte interface, laid transparent over a native player on Linux and Android (TV, phone, tablet). Read [docs/architecture.md](docs/architecture.md) before a change that touches several parts, and [docs/player-contract.md](docs/player-contract.md) before touching playback.

## Commands

```sh
bun install
bun run dev                                  # http://localhost:5173
bun fmt && bun lint && bun run check && bun test # before saying that something is done
bun test src/lib/player/streams.test.ts      # one file
bun run build                                # also checks the About data (about.plugin.ts)
bun run android                              # needs JAVA_HOME and ANDROID_HOME
bun run linux                                # Flatpak: builds, installs, opens a window
```

Cargo needs GTK 4, WebKitGTK 6 and libmpv. Without them, `linux/Cargo.toml` only builds in the Flatpak or in an Arch container, like in `.github/workflows/ci.yml`.

## Where things go

| Path | What it holds |
| --- | --- |
| `src/pages/` | One component per screen: puts the parts together, holds the state of that screen |
| `src/lib/components/` | Shared components; those of a single screen in `home/`, `detail/`, `player/`, `radio/`, `settings/` |
| `src/lib/state/` | State of the app and the services it asks |
| `src/lib/player/` | Player contract, browser engine, choice of sources and tracks |
| `src/lib/utils/` | Functions that know nothing of the state |
| `src/lib/platform.ts` | The only file that knows the platforms |
| `linux/src/`, `android/app/src/` | Native shells |

## Rules

- **Pure functions first.** Decisions (sorting, parsing, choosing) go in `.ts` files that take values and return values, with a `.test.ts` next to them. Components and `.svelte.ts` files only hold state and effects.
- **Svelte 5 runes only.** `$derived` before `$effect`. No stores, no `on:event`, no slots.
- **Ask for a capability, not a platform**: `platform.slow`, never "is it Android?". Only `platform.ts` touches `window.android` and `window.linux`.
- **Name the numbers** that are not obvious, with their unit, at the top of the file: `const NOTICE_SHOWN = 1200`. Tables of data stay as they are.
- **Every text goes through `t()`**, in English, with its translation in `src/lib/i18n/fr.ts`. Nothing else warns about a missing one.
- **Comments say why**, in one line, when the code cannot. `shortcut:` marks a known limit and when to lift it.
- **No new dependency** for a few lines. A native one needs its license in `about.plugin.ts`.
- **One version**, in `package.json`. Never change it by hand: see [docs/releasing.md](docs/releasing.md).

## Easy to break

- **The remote.** Whatever is interactive must be reachable with the arrows, and visible when focused. Give buttons a stable `id`: the focus comes back to it. A dialog has `data-modal`, the first button of a screen `data-first`.
- **TV chips are slow.** No blur, no animation per card, no work on every frame. Try with `platform.slow`.
- **Addons are not trusted.** Keep the checks on addresses, ids and intents, in the interface and in both shells. No `{@html}` with anything that was downloaded.
- **Saved data.** Prefs live in `localStorage` on people's devices. A change of shape needs a migration, or progress and lists are lost.
- **Three engines.** A player command has to be handled in `web.ts`, `linux/src/player.rs` and `NativePlayer.kt`. Nothing checks the native ones.

## Content

Never name, link to or add an addon, site or playlist that gives access to works without permission: not in the code, the tests, the docs, nor a commit. Tests use made-up titles, screenshots use the free Blender movies. New third-party sources are off by default.

## Proof

Do not say that something works because it should. Prove it the way the table of [CONTRIBUTING.md](CONTRIBUTING.md#using-ai) asks for that kind of change, and end with what was checked, how, and **what was not**. Never weaken or delete a test to make it pass. Look up an API rather than guess it.

## Git

Branch from `main` as `feat/…` or `fix/…`. Messages start with a gitmoji and say what changes for the user, in English: `✨ Reorder the profiles`. The changelog is made from them ([CONTRIBUTING.md](CONTRIBUTING.md#commit-messages)). Never push with `--mirror` or `--all`.
