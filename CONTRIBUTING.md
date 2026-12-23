# Contributing

Thank you for helping! Bugs and ideas go in the [issues](https://github.com/swaiku/poplaxy/issues/new/choose). For anything larger than a fix, open an issue before writing the code, so that we agree on it first.

By taking part, you accept the [code of conduct](CODE_OF_CONDUCT.md). Your contributions are published under the [license of the project](LICENSE), GPL-3.0-or-later.

## No pirated content

Poplaxy is a player. Issues, pull requests and discussions must not name, link to or ask for help with addons, sites or playlists that give access to works without permission. They are closed and edited. To show a bug, use the free movies of the app (Settings, Addons, Free movies). The same goes for screenshots.

## Getting started

| To work on | You need |
| --- | --- |
| The interface | [Bun](https://bun.com) 1.5 or later, and Node for the type checker |
| The Linux app | Flatpak, with the packages below |
| The Android TV app | JDK 21 and the Android SDK |
| The AppImage | Podman |

```sh
bun install # also installs the git hooks
bun run dev
```

| Command | What it does |
| --- | --- |
| `bun run dev` | Web version with live reload, on http://localhost:5173 |
| `bun run web` | The same, built, on http://localhost:4173 |
| `bun run check` | Types, Svelte files included |
| `bun test`, `bun lint`, `bun fmt` | Tests, linter, formatter |
| `bun run linux` | Builds, installs and starts the Linux app |
| `bun run linux:flatpak`, `bun run linux:appimage` | Packages, in `release/` |
| `bun run android` | APK, in `android/app/build/outputs/apk/release/` |

A browser only plays HLS and common MP4 files. Playback has to be tried in a native app.

### Linux

```sh
flatpak install flathub org.gnome.Sdk//51 org.freedesktop.Sdk.Extension.rust-stable//26.08 org.flatpak.Builder
bun run linux
```

### Android TV

```sh
export JAVA_HOME=/path/to/jdk ANDROID_HOME=/path/to/Android/Sdk
bun run android
adb connect TV_ADDRESS && adb install -r android/app/build/outputs/apk/release/app-release.apk
```

An APK you build is signed with your debug key: uninstall the published one first.

## Branches

| Branch | What it holds |
| --- | --- |
| `main` | What is released. Only changed by a release |
| `develop` | The next release. Pull requests go here |
| `feat/…`, `fix/…`, `docs/…` | Your work, started from `develop` |

Pull requests are squashed, so the title of the pull request becomes the commit, and a line of the changelog. Releases are described in [docs/releasing.md](docs/releasing.md).

## Commit messages

They start with a [gitmoji](https://gitmoji.dev), then say in English what changes for the user: `✨ Reorder the profiles`. A hook checks it. The gitmoji picks the section of the changelog:

| Gitmoji | Section |
| --- | --- |
| 💥 | Breaking changes |
| 🔒️ | Security |
| ✨ | Features |
| 🐛 🚑️ 🩹 | Fixes |
| ⚡️ | Performance |
| 💄 🎨 🚸 ♿️ 💬 🌐 🍱 | Interface |
| ⬆️ ➕ ➖ 📦️ | Dependencies and packages |
| 📝 | Documentation |
| ♻️ ✅ 🔧 👷 and the others | Under the hood |

## Code

The formatters decide on the style: Bun for the interface, rustfmt and ktlint for the native apps. The rest is in [AGENTS.md](AGENTS.md), for people as much as for agents, and [docs/architecture.md](docs/architecture.md).

Using an AI assistant is fine. You are the author of what you send: read it, try it, and be able to explain it.

### Translations

The English text is the key: `t('My list')`. To add a language, copy `src/lib/i18n/fr.ts`, then add it to `src/lib/i18n/index.ts` and `src/lib/components/settings/Language.svelte`. Android has a few texts of its own in `android/app/src/main/res/values-*/strings.xml`.
