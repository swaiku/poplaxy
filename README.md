![Poplaxy: find a movie, watch it where it is](docs/images/banner.webp)

<p align="center">
  <strong>A fast, modern movie and series player for Android, Android TV, Linux and the web</strong>
</p>

<p align="center">
  <a href="https://github.com/swaiku/poplaxy/releases/latest"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/github/release/swaiku/poplaxy.svg?variant=outline&amp;mode=dark"><img alt="Latest version" src="https://shieldcn.dev/github/release/swaiku/poplaxy.svg?variant=outline&amp;mode=light"></picture></a>
  <a href="https://github.com/swaiku/poplaxy/actions/workflows/ci.yml"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/github/ci/swaiku/poplaxy.svg?variant=outline&amp;workflow=ci.yml&amp;branch=main&amp;mode=dark"><img alt="CI" src="https://shieldcn.dev/github/ci/swaiku/poplaxy.svg?variant=outline&amp;workflow=ci.yml&amp;branch=main&amp;mode=light"></picture></a>
  <a href="LICENSE"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/license-GPL--3.0--or--later.svg?variant=outline&amp;logo=gnu&amp;mode=dark"><img alt="License: GPL-3.0-or-later" src="https://shieldcn.dev/badge/license-GPL--3.0--or--later.svg?variant=outline&amp;logo=gnu&amp;mode=light"></picture></a>
  <a href="https://gitmoji.dev"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/commits-gitmoji.svg?variant=outline&amp;logo=git&amp;logoColor=f05032&amp;mode=dark"><img alt="Commits: gitmoji" src="https://shieldcn.dev/badge/commits-gitmoji.svg?variant=outline&amp;logo=git&amp;logoColor=f05032&amp;mode=light"></picture></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="PRIVACY.md">Privacy</a>
</p>

---

Search a title, then open it on the streaming platform that has it, or play it right in the app. Poplaxy is made for a remote and a couch first, and feels at home on a phone, a tablet and a desktop.

> [!IMPORTANT]
> Poplaxy comes without any content, and does not host, provide or index any. What can be played depends on the addons you install yourself: only use sources you have the right to watch. The optional radio stations are listed by Radio Browser, not by Poplaxy, and played straight from the servers of each station.

## Why Poplaxy

I wanted an Android TV app that is quick, looks modern, and makes it easy to find a movie, whether it then plays on a streaming platform or in the app itself.

[Stremio](https://www.stremio.com) is a wonderful project, and its open addon protocol is what makes Poplaxy possible. I missed some finesse and visual polish in it, so I built the alternative I wanted to use every evening.

## Screenshots

![Home page, with a featured movie and a row of posters](docs/images/home.webp)

| | |
| --- | --- |
| ![Page of a title](docs/images/detail.webp) | ![Player](docs/images/player.webp) |
| ![On a phone: home page, page of a title, and the TVs to play on](docs/images/phone.webp) | ![A movie on the TV, controlled from the phone](docs/images/cast.webp) |

<sub>Pictures from the open movies <a href="https://peach.blender.org">Big Buck Bunny</a>, <a href="https://mango.blender.org">Tears of Steel</a>, <a href="https://orange.blender.org">Elephants Dream</a> and <a href="https://durian.blender.org">Sintel</a>, © Blender Foundation, Creative Commons Attribution.</sub>

## Features

- **Made for the remote.** Everything can be reached with four arrows and OK, at a steady pace on a TV chip.
- **Made for touch too.** On an Android phone or tablet, the menu is under your thumb, and gestures control the player.
- **Straight to your platforms.** Open a title in Netflix, Prime Video, Crunchyroll and others, in their own app on Android.
- **Compatible with Stremio addons.** Catalogs, sources and subtitles, each one switched on or off in a press.
- **A real player.** mpv on Linux and Media3 on Android, with FFmpeg for the sound a device cannot decode: MKV, 4K and surround sound, where the device allows it.
- **Audio and subtitles that follow you.** Set your languages once, in order. Subtitles have their own size, color and position.
- **Skips and next episodes.** Intros, recaps and credits, then the next episode counts down.
- **Profiles.** Each person has their own progress, lists, languages, menu and posters, and guests leave no trace.
- **The same on every device, if you want.** Connect a [Simkl](https://simkl.com) account to find your progress, what you have seen, your list and your ratings on your TV, your phone and your computer.
- **Anime.** Its own tab, with the watch order and the date of the next episode.
- **Set up from a phone.** Scan a code on the TV, and type on a real keyboard. Save everything to a file from there too.
- **No account, no ads, no tracking.** What you watch stays on your device, unless you connect Simkl. [See what is sent to whom](PRIVACY.md).
- **Radio, if you want.** Live stations from all over the world, by country, language and genre, with your favorites one press away, and the song being played when the station gives it. Keep listening while you look for a movie, set a sleep timer, and let the screen go dark. On a phone, it goes on with the screen off. They come from the open directory [Radio Browser](https://www.radio-browser.info). Off by default: turn it on in the welcome guide, or in Settings, Menu and catalogs.
- **On your Discord profile, if you want.** On Linux, your contacts see what you are watching, or that you cannot choose. Off by default.
- **From your phone to your TV.** With Poplaxy on both, pick the TV from the cast button: it plays the same formats as from its own screen, and your phone keeps the controls and your progress. It opens Poplaxy on an Android TV by itself. Turn it on once on the TV, in Settings, Phone.
- **In a small window.** On a phone or a tablet, what you watch or listen to goes on over the other apps.
- **Part of your desktop.** On Linux, the media keys, the panel and the lock screen control playback.
- **English and French.**

## Search once, press Play

Nobody wants to type and compare long lists with a remote. Poplaxy does the sorting.

**Search.** Every addon is asked at the same time, as you type. Their answers are merged into one list: the exact title comes first, even without its accents or its article, duplicates disappear, and fan-made entries sink to the bottom.

**Best source.** The sources are looked for as soon as the page of a title opens. Poplaxy reads what each one says about itself, sorts them, and "Play" starts the best one:

```mermaid
flowchart LR
  A["Sources of<br>your addons"] --> B["Read the languages,<br>subtitles, quality"]
  B --> C["Sort by your<br>preferences"]
  C --> D(["Play"])
  D -. "next episode,<br>same source" .-> D
```

| | |
| --- | --- |
| **Language** | Yours first, in your order, dubbed or subtitled as you like |
| **Quality** | The best your screen can show, or the maximum you choose |
| **Addon** | Those you trust most first |

You decide which of the three matters most. The file of the right episode goes before a whole season, and a series keeps the same source from one episode to the next when it can. The full list is one press away. [The details](docs/architecture.md#choosing-a-source).

## Install

Everything is on the [releases page](https://github.com/swaiku/poplaxy/releases/latest).

| Platform | File | How |
| --- | --- | --- |
| **Android TV** 7 or later | `Poplaxy-android-tv.apk` | [From the TV or a phone](#on-android-tv), or `adb install -r Poplaxy-android-tv.apk` |
| **Android phones and tablets**, 7 or later | `Poplaxy-android-tv.apk`, the same app | Download it on the device, then open it |
| **Linux**, Flatpak | `Poplaxy-x86_64.flatpak` | `flatpak install Poplaxy-x86_64.flatpak` |
| **Linux**, AppImage | `Poplaxy-x86_64.AppImage` | `chmod +x`, then open it |
| **Linux**, Homebrew | The AppImage | `brew install --cask swaiku/tap/poplaxy` |
| **Linux**, Nix | Built on your computer | `nix run github:swaiku/poplaxy`, the version in development |

On Linux, the Flatpak updates from the app, with your other apps, or with `flatpak update`. The one from Homebrew updates with `brew upgrade`. An AppImage you downloaded updates from the app too, as long as its folder can be written to. Up to version 0.6.0, it updates with [Gear Lever](https://flathub.org/apps/it.mijorus.gearlever) or [AppImageUpdate](https://github.com/AppImageCommunity/AppImageUpdate). A Flatpak of version 0.3.0 has to be replaced by hand once: `flatpak uninstall ch.jrmy.poplaxy`, which keeps your data, then install the new one.

On a computer plugged into a TV, start it with `--tv`: full screen, and sized for a couch.

The files come with their SHA-256 sums, and a proof that they were built from this repository: `gh attestation verify FILE --repo swaiku/poplaxy`.

### On Android TV

There are two easy ways. The first time, the TV asks you to allow the app you use to install others.

- **With the TV alone**: install [Downloader](https://play.google.com/store/apps/details?id=com.esaba.downloader) on it, and enter the code **`3970215`**. It always gives the latest version, from `https://github.com/swaiku/poplaxy/releases/latest/download/Poplaxy-android-tv.apk`.

- **With a phone or a computer**, on the same network: install [LocalSend](https://localsend.org), which is open source, on both. Download [the APK](https://github.com/swaiku/poplaxy/releases/latest/download/Poplaxy-android-tv.apk), send it to the TV, and open it there.

To update, press **Update** when the app offers it, on the home page or in Settings, About. The first time, the TV asks you to allow Poplaxy to install apps. Doing the same as above again works too. Either way, your settings and lists are kept.

### Keyboard

| Key | Action |
| --- | --- |
| Arrows, <kbd>Enter</kbd>, <kbd>Esc</kbd> | Move, open, go back |
| <kbd>Space</kbd> · <kbd>M</kbd> · <kbd>C</kbd> · <kbd>F</kbd> | Pause · mute · subtitles · full screen |
| <kbd>←</kbd> <kbd>→</kbd> | 10 s back or forward, 3 s with <kbd>Shift</kbd> |
| <kbd>+</kbd> <kbd>-</kbd>, wheel | Volume |

## Built with

**Interface**

<p>
  <a href="https://svelte.dev"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Svelte.svg?variant=outline&amp;logo=svelte&amp;logoColor=ff3e00&amp;mode=dark"><img alt="Svelte" src="https://shieldcn.dev/badge/-Svelte.svg?variant=outline&amp;logo=svelte&amp;logoColor=ff3e00&amp;mode=light"></picture></a>
  <a href="https://www.typescriptlang.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-TypeScript.svg?variant=outline&amp;logo=typescript&amp;logoColor=3178c6&amp;mode=dark"><img alt="TypeScript" src="https://shieldcn.dev/badge/-TypeScript.svg?variant=outline&amp;logo=typescript&amp;logoColor=3178c6&amp;mode=light"></picture></a>
  <a href="https://tailwindcss.com"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Tailwind_CSS.svg?variant=outline&amp;logo=tailwindcss&amp;logoColor=06b6d4&amp;mode=dark"><img alt="Tailwind CSS" src="https://shieldcn.dev/badge/-Tailwind_CSS.svg?variant=outline&amp;logo=tailwindcss&amp;logoColor=06b6d4&amp;mode=light"></picture></a>
  <a href="https://daisyui.com"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-daisyUI.svg?variant=outline&amp;logo=daisyui&amp;logoColor=1ad1a5&amp;mode=dark"><img alt="daisyUI" src="https://shieldcn.dev/badge/-daisyUI.svg?variant=outline&amp;logo=daisyui&amp;logoColor=1ad1a5&amp;mode=light"></picture></a>
  <a href="https://vite.dev"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Vite.svg?variant=outline&amp;logo=vite&amp;logoColor=9135ff&amp;mode=dark"><img alt="Vite" src="https://shieldcn.dev/badge/-Vite.svg?variant=outline&amp;logo=vite&amp;logoColor=9135ff&amp;mode=light"></picture></a>
</p>

**Android**

<p>
  <a href="https://kotlinlang.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Kotlin.svg?variant=outline&amp;logo=kotlin&amp;logoColor=7f52ff&amp;mode=dark"><img alt="Kotlin" src="https://shieldcn.dev/badge/-Kotlin.svg?variant=outline&amp;logo=kotlin&amp;logoColor=7f52ff&amp;mode=light"></picture></a>
  <a href="https://github.com/androidx/media"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Media3.svg?variant=outline&amp;logo=android&amp;logoColor=34a853&amp;mode=dark"><img alt="Media3" src="https://shieldcn.dev/badge/-Media3.svg?variant=outline&amp;logo=android&amp;logoColor=34a853&amp;mode=light"></picture></a>
</p>

**Linux**

<p>
  <a href="https://www.rust-lang.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Rust.svg?variant=outline&amp;logo=rust&amp;mode=dark"><img alt="Rust" src="https://shieldcn.dev/badge/-Rust.svg?variant=outline&amp;logo=rust&amp;mode=light"></picture></a>
  <a href="https://gtk.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-GTK.svg?variant=outline&amp;logo=gtk&amp;logoColor=7fe719&amp;mode=dark"><img alt="GTK" src="https://shieldcn.dev/badge/-GTK.svg?variant=outline&amp;logo=gtk&amp;logoColor=7fe719&amp;mode=light"></picture></a>
  <a href="https://webkitgtk.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-WebKitGTK.svg?variant=outline&amp;logo=false&amp;mode=dark"><img alt="WebKitGTK" src="https://shieldcn.dev/badge/-WebKitGTK.svg?variant=outline&amp;logo=false&amp;mode=light"></picture></a>
  <a href="https://mpv.io"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-mpv.svg?variant=outline&amp;logo=mpv&amp;logoColor=a03fa0&amp;mode=dark"><img alt="mpv" src="https://shieldcn.dev/badge/-mpv.svg?variant=outline&amp;logo=mpv&amp;logoColor=a03fa0&amp;mode=light"></picture></a>
  <a href="https://flatpak.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Flatpak.svg?variant=outline&amp;logo=flatpak&amp;logoColor=4a90d9&amp;mode=dark"><img alt="Flatpak" src="https://shieldcn.dev/badge/-Flatpak.svg?variant=outline&amp;logo=flatpak&amp;logoColor=4a90d9&amp;mode=light"></picture></a>
  <a href="https://appimage.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-AppImage.svg?variant=outline&amp;logo=appimage&amp;logoColor=739fb9&amp;mode=dark"><img alt="AppImage" src="https://shieldcn.dev/badge/-AppImage.svg?variant=outline&amp;logo=appimage&amp;logoColor=739fb9&amp;mode=light"></picture></a>
</p>

**Tools**

<p>
  <a href="https://bun.com"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Bun.svg?variant=outline&amp;logo=bun&amp;mode=dark"><img alt="Bun" src="https://shieldcn.dev/badge/-Bun.svg?variant=outline&amp;logo=bun&amp;mode=light"></picture></a>
  <a href="https://lefthook.dev"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-Lefthook.svg?variant=outline&amp;logo=lefthook&amp;logoColor=ff1e1e&amp;mode=dark"><img alt="Lefthook" src="https://shieldcn.dev/badge/-Lefthook.svg?variant=outline&amp;logo=lefthook&amp;logoColor=ff1e1e&amp;mode=light"></picture></a>
  <a href="https://git-cliff.org"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-git--cliff.svg?variant=outline&amp;logo=false&amp;mode=dark"><img alt="git-cliff" src="https://shieldcn.dev/badge/-git--cliff.svg?variant=outline&amp;logo=false&amp;mode=light"></picture></a>
  <a href="https://github.com/features/actions"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/-GitHub_Actions.svg?variant=outline&amp;logo=githubactions&amp;logoColor=2088ff&amp;mode=dark"><img alt="GitHub Actions" src="https://shieldcn.dev/badge/-GitHub_Actions.svg?variant=outline&amp;logo=githubactions&amp;logoColor=2088ff&amp;mode=light"></picture></a>
</p>

One interface is shared by every platform and laid, transparent, over a native player. [How it works](docs/architecture.md).

## Roadmap

No dates, and the order may change. Vote with 👍 on the [issues](https://github.com/swaiku/poplaxy/issues), or [suggest something](https://github.com/swaiku/poplaxy/issues/new/choose).

**More screens**

- [x] Android phones and tablets
- [ ] Windows
- [ ] Other TV systems: webOS, Tizen
- [ ] macOS, iOS and tvOS, if it turns out to be possible

**More to watch**

- [ ] Your own library, from Jellyfin or a local folder

**More comfort**

- [ ] Progress and lists synced with Trakt or AniList too
- [ ] Tell when a followed series has a new episode
- [x] Picture in picture on phones and tablets
- [x] Playing on a TV from a phone, with Poplaxy on both
- [ ] Casting to a Chromecast, or from Linux
- [ ] More languages

## Development

[Bun](https://bun.com) 1.5 or later is all the web version needs.

```sh
git clone https://github.com/swaiku/poplaxy.git
cd poplaxy
bun install
bun run dev # http://localhost:5173
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to build the native apps and send a change.

### Made with AI, and checked

Poplaxy is written with the help of AI, openly, and contributions can be too. The rule is the same for everyone: a change has to be read, tried, and proven as far as possible, with a test, a picture or numbers, depending on what it touches. What was not checked has to be said. [What is expected](CONTRIBUTING.md#using-ai). Coding agents start from [AGENTS.md](AGENTS.md).

## Thanks

To [Stremio](https://github.com/Stremio) for the addon protocol, and to [TMDB](https://www.themoviedb.org), [MDBList](https://mdblist.com), [AniList](https://anilist.co), [Kitsu](https://kitsu.app), [Wikidata](https://www.wikidata.org), [TheIntroDB](https://theintrodb.org) and [ARM](https://arm.haglund.dev) for their data. Settings, About lists every component with its version and license.

This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. Poplaxy is not affiliated with Stremio, IMDb, Rotten Tomatoes, Metacritic, Netflix or any other service named here. Their names and logos belong to their owners.

## License

[GPL-3.0-or-later](LICENSE) © 2026 Swaiku. You can use, study, share and change Poplaxy, as long as what you distribute stays under the same license, with its source code.
