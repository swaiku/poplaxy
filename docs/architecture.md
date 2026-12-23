# Architecture

```
   Svelte interface (src/)            one build, dist/, shipped in every app
        │  commands: load, seek…  ▲
        ▼                         │  state: position, tracks…
   ┌──────────────┬───────────────┴───┬────────────────────┐
   │ Linux        │ Android TV        │ Browser            │
   │ Rust, GTK 4  │ Kotlin, WebView   │                    │
   │ mpv          │ Media3            │ <video> and hls.js │
   └──────────────┴───────────────────┴────────────────────┘
```

The page is transparent, and the native app draws the video below it. Both sides only exchange the messages of the [player contract](player-contract.md).

## Folders

```
src/
  App.svelte, main.ts, app.css    entry point and theme
  assets/                         logo.svg (full), mark.svg (galaxy alone), icon.svg
  pages/                          one component per screen
  lib/                            imported as $lib
    platform.ts                   what each platform can do, the only place that knows about them
    components/                   shared components
    state/                        app state, services, navigation, playback
    player/                       player contract, browser engine, sources, tracks, timeline
    utils/                        addon protocol, remote control, search, progress, sounds
    i18n/                         texts of the interface
linux/                            Rust shell: window (main.rs), page (web.rs), player.rs and mpv.rs
android/                          Kotlin shell: MainActivity, NativePlayer, PhoneServer
public/libre/                     small addon with free movies, to try playback
about.plugin.ts                   version and components of the About screen, read at build time
scripts/                          release and commit checks
```

## How it works

- **Navigation.** `state/navigation.ts` keeps a stack of screens. Those below stay mounted: going back is instant and finds its place again. The remote uses `@bbc/tv-lrud-spatial`, with the rules of the app in `utils/remote.ts`.
- **Addons.** `utils/protocol.ts` speaks the [protocol of Stremio](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md). `state/defaults.ts` lists those of a new installation; third-party links are off.
- **Sources.** `player/streams.ts` reads the languages and the quality of each source from its text, and sorts them by the preferences of the user.
- **Web formats.** A browser only plays HLS and common MP4 files: no MKV, AC3 or DTS. The web version is meant for development and as a demo.
- **Intros and credits.** Chapters of the file, otherwise TheIntroDB.
- **Ratings.** IMDb from the catalog addon, Rotten Tomatoes and Metacritic from Wikidata. With an MDBList key, all of them come from there.
- **TMDB.** With a key, it adds the actors, the texts and the saga of a title, and its catalogs replace those of Cinemeta, which still gives the episodes, the IMDb ratings and the search.
- **Anime.** AniList gives the tab, the state, the characters and the watch order. ARM turns its ids into those of IMDb and Kitsu.
- **Streaming platforms.** WatchHub gives the pages of a title; for an anime without an IMDb id, AniList does.
- **Settings from a phone.** The TV serves the interface on the local network (`PhoneServer.kt`), protected by the code of the QR. `state/tv.ts` sends the commands, `state/addons.svelte.ts` runs them.
- **Profiles.** Each person has their own data, under keys that end with `@id`; the first one keeps the plain keys (`utils/profiles.ts`). Nothing is kept for a guest.
- **Icons.** `linux/icon.png` and the images in `android/app/src/main/res/drawable-nodpi/` are exports of the SVG files in `src/assets/`.

What each service receives is listed in [PRIVACY.md](../PRIVACY.md): update it when a request is added.
