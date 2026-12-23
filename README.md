# Poplaxy

Movie and series player for Android TV, Linux and the web, compatible with Stremio addons.

It comes without any content: what you can watch depends on the addons you install. Poplaxy is not affiliated with Stremio, IMDb, Rotten Tomatoes or Metacritic.

## Getting started

[Bun](https://bun.com) 1.5 or later is required.

```sh
bun install
bun run dev             # web version, on http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `bun run dev` | Web version with live reload |
| `bun run web` | The same, built, on http://localhost:4173 |
| `bun run build` | `dist/`, for a static host |
| `bun run linux` | Builds, installs and starts the Linux app |
| `bun run linux:package` | `release/Poplaxy.flatpak` |
| `bun run android` | APK in `android/app/build/outputs/apk/release/` |
| `bun run check` | Types, Svelte files included (needs Node) |
| `bun test`, `bun lint`, `bun fmt` | Tests, linter, formatter |

### Linux

```sh
flatpak install flathub org.gnome.Sdk//51 org.freedesktop.Sdk.Extension.rust-stable//26.08 org.flatpak.Builder
bun run linux
flatpak run app.poplaxy.Poplaxy --tv   # full screen, sized for a couch
```

### Android TV

```sh
export JAVA_HOME=~/.local/share/jdk ANDROID_HOME=~/Android/Sdk
bun run android
adb connect TV_ADDRESS && adb install -r android/app/build/outputs/apk/release/app-release.apk
```

## Project structure

```
src/
  App.svelte, main.ts, app.css    entry point and theme
  assets/                         logo.svg (full), mark.svg (galaxy alone), icon.svg
  pages/                          one component per screen
  lib/                            imported as $lib
    platform.ts                   what each platform can do, the only place that knows about them
    components/                   shared components
    state/                        app state: settings, addons, catalog, navigation, playback
    player/                       player contract, browser engine, sources, timeline
    utils/                        addon protocol, remote control, search, progress, sounds
    i18n/                         texts of the interface
    types.ts
linux/                            Rust, GTK4, WebKitGTK and libmpv, shipped as a Flatpak
android/                          Kotlin, WebView and Media3
public/libre/                     small addon with free movies, to try playback
```

## How it works

- **One interface, three engines.** Svelte, Tailwind and daisyUI draw the same interface everywhere. `src/pages/Player.svelte` sends commands to the native engine (`linux/src/mpv.rs` or `Player.kt`), or to `src/lib/player/web.ts` in a browser. The video plays below the transparent interface.
- **Web formats.** A browser only plays HLS and common MP4 files: no MKV, AC3 or DTS. The web version is meant for development and as a demo; the apps play everything.
- **Remote control.** Navigation uses `@bbc/tv-lrud-spatial`.
- **Intros and credits.** Chapters of the file, otherwise [TheIntroDB](https://theintrodb.org), which receives the title being watched.
- **Ratings.** IMDb from the catalog addon, Rotten Tomatoes and Metacritic from [Wikidata](https://query.wikidata.org), which receives the title whose page is open.
- **MDBList.** With a key given in Settings, Integrations, the ratings of a title, its saga, similar titles and more lists come from [MDBList](https://mdblist.com), and Wikidata is no longer asked for ratings.
- **TMDB.** Once a key is given in Settings, Integrations, the page of a title asks [TMDB](https://www.themoviedb.org) for its actors, its texts and the other movies of its saga, and an actor opens the titles they played in. Its catalogs and genres, in the language of the app, then replace those of Cinemeta, which still gives the episodes, the IMDb ratings and the search. Poplaxy uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
- **Anime.** The Anime tab, the state of a title, its characters and its watch order come from [AniList](https://anilist.co), without a key. [ARM](https://arm.haglund.dev) turns its ids into those of IMDb and Kitsu. Both receive the anime whose page is open, never the other titles. With the Anime Kitsu addon, specials and OVAs can be opened too.
- **Streaming platforms.** [WatchHub](https://watchhub.strem.io), the addon of Stremio, receives the title whose page is open and gives its pages on Netflix, Prime Video and others. For the anime without an IMDb id, the links come from AniList. They open in the browser, or in the app of the platform on Android TV.
- **Settings from a phone (Android TV).** Settings, Phone shows a QR code. The TV then serves the interface on the local network (`PhoneServer.kt`), over http and protected by the code, until the app is closed.
- **Profiles.** There is always one, and one for guests, of which nothing is kept. Each person has their own progress, lists, languages, menu and catalogs, under keys that end with `@id`; the first one keeps those used without profiles (`src/lib/utils/profiles.ts`).
- **Languages.** The interface follows the language of the device, unless another one is chosen in the settings. The English text is the key; translations live in `src/lib/i18n/`.
- **Icons.** `linux/icon.png` and the images in `android/app/src/main/res/drawable-nodpi/` are exports of the SVG files in `src/assets/`.
- **Subtitle preview.** The two pictures come from [Sintel](https://durian.blender.org), © Blender Foundation, CC BY 3.0.

The commands between the interface and the three players are described in [docs/player-contract.md](docs/player-contract.md).

## Keys

Arrows, Enter, Escape to go back, F11 for full screen. During playback: Space to pause, M to mute, C for subtitles, F for full screen, wheel or + and - for the volume, left and right for 10 s (a setting), or 3 s with Shift.
