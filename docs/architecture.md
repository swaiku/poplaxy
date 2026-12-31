# Architecture

```
   Svelte interface (src/)            one build, dist/, shipped in every app
        │  commands: load, seek…  ▲
        ▼                         │  state: position, tracks…
   ┌──────────────┬───────────────┴───┬────────────────────┐
   │ Linux        │ Android           │ Browser            │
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
    components/                   shared components, those of one screen in a folder
    state/                        app state, services, navigation, playback
    player/                       player contract, browser engine, sources, tracks, timeline
    utils/                        addon protocol, remote control, search, progress, sounds
    i18n/                         texts of the interface
linux/                            Rust shell: window (main.rs), page (web.rs), player.rs and mpv.rs, discord.rs, mpris.rs, update.rs
android/                          Kotlin shell: MainActivity, NativePlayer, PhoneServer, CastReceiver, CastSender, TvRemote, Updater
public/libre/                     small addon with free movies, to try playback
about.plugin.ts                   version and components of the About screen, read at build time
```

## How it works

- **Navigation.** `state/navigation.ts` keeps a stack of screens. Those below stay mounted: going back is instant and finds its place again. The remote uses `@bbc/tv-lrud-spatial`, with the rules of the app in `utils/remote.ts`.
- **Phones and tablets.** The same APK as the TV: `MainActivity.kt` tells which device it is, and `platform.touch` the rest of the app. The menu goes to the bottom, posters do not open, nothing is selected ahead, and a video turns the screen on its side (`cinema`). The page stays between the system bars, the camera and the keyboard.
- **Narrow windows.** Under 860 px, a window takes the layout of a phone: `state/layout.svelte.ts` decides, and the `docked` variant styles it. What only makes sense under a finger stays behind `platform.touch`.
- **Addons.** `utils/protocol.ts` speaks the [protocol of Stremio](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md). `state/defaults.ts` lists those of a new installation; third-party links are off.
- **Next episodes.** A series watched up to its last episode stays in the progress, hidden (`waiting`). The home page asks for its episodes again when the next one comes out, and once a day otherwise, then shows it in "Continue watching".
- **Sources.** `player/streams.ts` reads the languages and the quality of each source from its text, and sorts them. See [below](#choosing-a-source).
- **Web formats.** A browser only plays HLS and common MP4 files: no MKV, AC3 or DTS. The web version is meant for development and as a demo.
- **Intros and credits.** Chapters of the file, otherwise TheIntroDB.
- **Ratings.** IMDb from the catalog addon, Rotten Tomatoes and Metacritic from Wikidata. With an MDBList key, all of them come from there.
- **TMDB.** With a key, it adds the actors, the texts and the saga of a title, the pictures of the episodes Cinemeta has none for, and its catalogs replace those of Cinemeta, which still gives the episodes, the IMDb ratings and the search.
- **Anime.** AniList gives the tab, the state, the characters and the watch order. ARM turns its ids into those of IMDb and Kitsu.
- **Streaming platforms.** WatchHub gives the pages of a title; for an anime without an IMDb id, AniList does.
- **Colors.** `app.css` holds the usual ones; the class `tinted` replaces them with a hue, never lighter, so that texts read as well. `state/tint.svelte.ts` sets it: the color picked in the settings, or, on the page of a title and what opens from it, the main hue of its picture (`utils/tint.ts`). A site that does not let its pictures be read leaves the color of the app.
- **Radio.** Off by default. Radio Browser gives the stations (`utils/radio.ts`, `state/radio.svelte.ts`), and `state/listening.svelte.ts` plays them with the same engines, but stops where a movie would pause: live has no position to go back to. It goes on from page to page (`components/radio/RadioPlayer.svelte`) until it is closed or a video starts, and the menu shows it (`NowPlaying.svelte`). A station that is cut is asked for again for a few minutes, less and less often. After a minute without touching anything, `Ambient.svelte` takes the whole screen: some smoke on the page of the radio, the pictures of the first titles of the home page elsewhere.
- **Discord.** On Linux, `player/presence.ts` writes the activity and `linux/src/discord.rs` hands it to the socket of the Discord app. Off by default.
- **Media controls.** On Linux, `linux/src/mpris.rs` publishes the video or the radio on D-Bus (MPRIS) for the panel, the lock screen and the media keys. It reads the state of mpv, and hands the buttons to the page (`player/desktop.svelte.ts`), which knows the next episode. On a phone or a tablet, `MediaControls.kt` does the same with a media session, from the state of Media3.
- **Small window.** On a phone or a tablet, leaving the app while something plays turns it into a small window (picture-in-picture): the page hides over a video, and shows `components/radio/Small.svelte` for a radio. Closing it pauses the video, or closes the radio. Only a radio goes on with the screen off. The player and the page stay in the activity: `PlaybackService` only tells the system that they are in use.
- **Settings from a phone.** Off until it is turned on in Settings, Phone, and again at each start. The TV then serves the interface on the local network (`PhoneServer.kt`), protected by the code of the QR, a new one each time. `state/tv.ts` sends the commands, `state/addons.svelte.ts` runs them.
- **Playing on a TV from a phone.** Off until it is turned on in Settings, Phone of the TV. While Poplaxy is on its screen, the TV announces itself on the network (mDNS) and listens (`CastReceiver.kt`). The phone finds it and sends it the commands of the [player contract](player-contract.md) (`CastSender.kt`), and gets the state back each second. The page of the phone stays in charge (`player/cast.svelte.ts`): progress, languages and next episodes are its own, and the TV keeps nothing. Only the lists of sources are asked by the TV (`askSources`), since some links only work from the address that asked for them. Where Poplaxy is closed, `TvRemote.kt` opens it with the protocol of the remote of the Google TV app, which Google does not document: the TV shows a code the first time. On the TV, `state/receiver.svelte.ts` asks once for each phone, `player/cast.ts` checks every command, and `pages/Cast.svelte` shows the video.
- **Profiles.** Each person has their own data, under keys that end with `@id`; the first one keeps the plain keys (`utils/profiles.ts`). Nothing is kept for a guest.
- **Updates.** `state/update.svelte.ts` asks GitHub for the latest version. The app installs it where `platform.selfUpdate` says so, and tells how it goes through `window.__update`. On Android, `Updater.kt` downloads the APK of the latest release and hands it to the system. In the Flatpak, `update.rs` asks the portal, then starts the new version. The portal refuses an update that needs more permissions than the installed version: when `finish-args` grows, the app says to use the app store or `flatpak update`. The AppImage downloads the one of the latest release with WebKit, checks its sum and takes the place of its own file (`appimage.rs`). With Homebrew or Nix, or in a folder that cannot be written to, only the address shows.
- **Backup.** `utils/backup.ts` writes and checks the file. The browser downloads it, and on Linux `web.rs` asks where to save it. A TV has no place for one: the phone that sets it up keeps it.
- **Icons.** `linux/icon.png` and the images in `android/app/src/main/res/drawable-nodpi/` are exports of the SVG files in `src/assets/`. Since Android 8, the icon is `drawable-anydpi-v26/icon.xml`, whose front is `mark.svg` as a vector; `drawable/mark.xml` is the same in one color.
- **Simkl.** Optional, one account per profile. `state/simkl.svelte.ts` asks what moved, then sends what changed here; `utils/simkl.ts` compares both sides with what they had the last time (`Known`), which tells an addition from a removal. Finished videos are sent as seen, the others as paused; a place that comes back is a share of the video (`percent`), since Simkl does not know its duration. It knows an anime by season: its episodes are kept under their IMDb and Kitsu ids.

What each service receives is listed in [PRIVACY.md](../PRIVACY.md): update it when a request is added.

## Searching

`search` in `state/catalog.ts` asks the addons, and `mergeResults` in `utils/search.ts` mixes their answers:

1. One title of each addon in turn, in the order of relevance of that addon.
2. A title already met is dropped, as is an anime that is also there under its IMDb id. Anime Kitsu has a title per season: `wholeSeries` turns each one into its whole series.
3. The titles equal to the search go first. Accents, case, and the English or French article are ignored.
4. `realFirst` puts the titles without a poster last, and leaves out those without a year either: they never came out.

## Choosing a source

Addons describe their sources in free text, each in its own way. `player/streams.ts` only holds pure functions, tested on such texts:

1. `isFilmed` leaves out the recordings made in a cinema, from the tags in their name, and `isPlayable` keeps the direct http and https links.
2. `voices` finds the languages of the audio and of the subtitles, from the flags, the codes and the usual tags. It tells what is written from what a flag alone suggests, since a flag may be about the subtitles.
3. `score` gives the quality. Above the maximum, a source goes to the end, except a 4K on a screen larger than 1080p, which stays before a 720p.
4. `rank` sorts by these keys, each one only used between equals:
   1. what is ready to play before what the hosting service still has to fetch, then the groups an addon made with a `[Label]`, in its own order. The initials of the service are not a group;
   2. language, quality and addon, in the order of the settings;
   3. the file of the episode before that of a whole season;
   4. the order of the addon.
5. `pick` takes the source used last time if it is still there, then one of the same group for the next episode, otherwise the first of the list.

What is remembered of a source never includes its address, which expires and may hold a personal key.
