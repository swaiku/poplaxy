# Privacy

Poplaxy has no account, no server of its own, no ads and no telemetry. Settings, keys, progress and lists are stored on your device, and the Android app is left out of the system backups.

To show and play something, the app contacts the services below. Like any website, each one sees your IP address, and its own privacy policy applies.

| Service | When | What it receives |
| --- | --- | --- |
| Cinemeta and its pictures (metahub.space) | On, can be turned off | Titles opened, searches. Once a day at most, the series watched up to their last episode, to find the next one |
| WatchHub | On, can be turned off | Title whose page is open |
| Anime Kitsu | On, goes with the Anime tab | Anime opened, searches, and those followed, as above |
| OpenSubtitles | **Off** until you turn it on. Contacted once for its name | Title played |
| Free movies (archive.org, mux.dev, unified-streaming.com) | **Off** until you turn it on | Movie played |
| Addons you install | Until you turn them off | Titles opened, searches, and the series followed, as above. The address of an addon may hold your personal settings |
| Wikidata | Page of a title, without an MDBList key | IMDb id of the title |
| AniList, ARM | Anime tab, page of an anime | Id of the anime, and its name when ARM does not know the id |
| TheIntroDB | On, can be turned off in Settings, Player. During playback | IMDb id, episode and duration |
| TMDB | Only with your key | Your key, titles opened, genres browsed |
| MDBList | Only with your key | Your key, titles opened |
| Simkl | **Off** until you connect an account, one per profile, never for a guest. At startup, when coming back to the app, after a change, and when a video starts or stops | The title being watched, titles and episodes seen, where you stopped, your list, your ratings and the titles you gave up on, those from before included. Gives back those of the account |
| wsrv.nl, simkl.in | The same | The poster of a title of your account that IMDb does not have |
| Radio Browser (radio-browser.info) | **Off** until you turn it on. Radio tab, and Explore | Country, language, genre, searches, including those for titles in Explore, and the station played |
| Radio stations and their websites | The same | Station played. The logos of those shown are downloaded from their own websites |
| Discord (Linux) | **Off** until you turn it on. While the app is open, never for a guest | That you are looking for a movie. During playback: title, episode, progress, and the address of the Cinemeta poster. On a radio: station, song, and the address of its logo. Handed to the Discord app of your computer, which shows them on your profile |
| GitHub | On, can be turned off in Settings, About. At startup, and when you press Update | Nothing, it only gives the number and the notes of the latest version, then the new version itself |
| Media controls of the desktop (Linux) | During playback. Only the name Poplaxy for a guest | Title, episode, progress, and the address of the Cinemeta poster, or the station, its song and its logo. The desktop downloads the picture. Stays on your computer, where the other apps of your session can read it, and the lock screen may show it |
| YouTube and streaming platforms | When you open a trailer or a title there | Handled by their own app or website |

**Settings from a phone (Android TV).** **Off** until you turn it on in Settings, Phone, each time the app is opened. It starts a small server on the TV, for the local network only, until you turn it off or close the app. It is protected by the code of the QR shown on screen, but it uses plain http: do this on a network you trust.

**Playing on a TV from a phone (Android).** **Off** until you turn it on in Settings, Phone of the TV. While Poplaxy is on its screen, the TV then tells its name to the local network, and each phone has to be accepted once on the TV. The phone sends its name, the title, and the addresses of the video and its subtitles, which may hold a personal key, as may the addresses of the addons that give the sources: the TV asks them itself. It keeps none of them. It uses plain http, without leaving your network: do this on one you trust. Turning it off forgets the phones. To open Poplaxy on an Android TV where it is closed, the phone pairs with it as a remote, with the code it shows: the TV keeps the name of the phone, and the key stays in the phone. Poplaxy only uses it to open itself.

**Backup.** The file made in Settings, Backup holds your keys, the addresses of your addons and what you watched. It only goes where you put it.

**Simkl.** The access to your account stays on the device, and is not in the backups. Disconnecting in Settings, Accounts removes it; what Simkl received stays on your account, where you can delete it.

**Remove everything.** Uninstall the app, with its data. For the AppImage, also delete `~/.local/share/poplaxy` and `~/.cache/poplaxy`.
