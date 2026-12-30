# Changelog

Every release of Poplaxy, made from its commits. The emojis are those of [gitmoji](https://gitmoji.dev).

## v0.7.1 (2026-12-30)

**Simkl.** Series left for more than 90 days were missing from "Continue watching". To bring them back, press "Sync now" in Settings, Accounts. A series you take out of "Continue watching" is now put on hold on Simkl.

### 🐛 Fixes

- Keep "Continue watching" the same here and on Simkl, and add a button to sync now (#56) ([695db81](https://github.com/swaiku/poplaxy/commit/695db819ed69436a4579f9bfa3c4ca23dae299e9))
- Stop repeating the mark of your list on the posters of that list (#56) ([695db81](https://github.com/swaiku/poplaxy/commit/695db819ed69436a4579f9bfa3c4ca23dae299e9))

## v0.7.0 (2026-12-30)

Your phone now plays on your TV, and Simkl keeps your progress the same on every device.

**From your phone to your TV.** With Poplaxy on both, press the cast button of an Android phone and pick the TV. It plays the video with its own player, so MKV, 4K and surround sound work as usual, while the phone keeps the controls, your progress and the next episode. Turn on "Play from a phone" once on the TV, in Settings, Phone. If Poplaxy is closed on an Android TV, the phone opens it, after a code asked the first time. The TV and the phone both need this version.

**Simkl.** Connect an account to find your progress, what you have seen, your list and your ratings on every device. Titles can now be rated from their page.

**Explore.** Pick several genres at once.

**Settings.** They are sorted by person and by device, and you choose more of what the posters show. On a 4K Android TV, Poplaxy now looks for 4K sources by itself.

### ✨ Features

- Rate titles, and find your progress on every device with Simkl (#49) ([3d433a2](https://github.com/swaiku/poplaxy/commit/3d433a2feaa5051c709201816e2d3c61fc29c7fd))
- Link the page of a title to Simkl, and stop showing it as being watched once it is over (#50) ([98e4c56](https://github.com/swaiku/poplaxy/commit/98e4c568db9e0c0964483b43198ff4533e07ad97))
- Pick several genres at once, and give every menu the same frosted or opaque background (#51) ([3ce23a9](https://github.com/swaiku/poplaxy/commit/3ce23a9d75fc2b4a9dc2fa74feb69e592b5e1761))
- Sort the settings by person and by device, and choose more of what posters show (#52) ([d28a26f](https://github.com/swaiku/poplaxy/commit/d28a26fe2567ad29af8e6a9c5f5bff70c36b65e1))
- Show the quality detected for the screen, and see a 4K Android TV as 4K (#53) ([c6cd0d7](https://github.com/swaiku/poplaxy/commit/c6cd0d72c5e4215c2e3a7ffbe1e3af60eb65b755))
- Play on a TV from a phone, with Poplaxy on both (#54) ([85bbe40](https://github.com/swaiku/poplaxy/commit/85bbe40c3906fc38eb2fc2ecd76254880bb74515))

## v0.6.1 (2026-12-30)

The AppImage opens on Ubuntu again, and can now update itself.

**Ubuntu.** The AppImage of version 0.6.0 closed at once on Ubuntu, which forbids the sandbox that protects the page. The app now goes without it there, and only there. If you want that protection on Ubuntu, take the Flatpak.

**Updates.** A button now installs the new version of the AppImage from the app, like on Android and with the Flatpak. Versions 0.6.0 and older do not have it: install this one the usual way, one last time. With Homebrew, keep using `brew upgrade`.

**Startup.** The AppImage opens faster.

### ✨ Features

- Update the AppImage from the app (#45) ([13fde0f](https://github.com/swaiku/poplaxy/commit/13fde0f2a1c2650c763921a70df9fa9a848a3e30))

### 🐛 Fixes

- Keep the pause button dark when the mouse is over it (#44) ([ce77f5f](https://github.com/swaiku/poplaxy/commit/ce77f5ffb7e61369cfbf116266f8c96ca85f0761))
- Open the AppImage on Ubuntu, where it closed at once (#46) ([85ca2dd](https://github.com/swaiku/poplaxy/commit/85ca2ddceae969c54ca3186ffba03a3da10cf65e))

### 🔧 Under the hood

- 👷 Build the packages faster in the CI (#43) ([a6d6fe1](https://github.com/swaiku/poplaxy/commit/a6d6fe1d483c3a0da89499efa334a02789f139c8))

## v0.6.0 (2026-12-29)

Series and anime are easier to follow, and every screen now has the same look.

**Series.** The episodes open where you left off, with their date, their length and the time left. Seasons say how far you are, and the long ones are cut into parts. With a TMDB key, the names and summaries of the episodes are in your language when a translation exists.

**Home.** A card that opens shows the rating, the year, the length and the genres, and how much is left of what you started.

**Anime.** The watch order and the characters are back. To find them, Poplaxy may send the name of the title to AniList.

**Playback.** On Android, resuming and jumping are faster in the videos that have no index, or whose index was hard to find.

**Interface.** Buttons, texts and dialogs are the same everywhere, and genres are translated. When no addon gives videos for a title, the main button offers to add one.

### ✨ Features

- Say more on the open cards, and open the episodes where you left off (#40) ([8a01541](https://github.com/swaiku/poplaxy/commit/8a01541a87251ff156a80cc36f341c5fde866569))

### 🐛 Fixes

- Bring back the watch order and characters of anime, and ask the services for much less (#41) ([c0600a3](https://github.com/swaiku/poplaxy/commit/c0600a35e777a419548d05fc29b24b7aa59b2a4b))

### ⚡️ Performance

- Resume and jump faster in the videos that have no index, on Android (#35) ([75ed618](https://github.com/swaiku/poplaxy/commit/75ed618412053c387d5ca9a0cd18e26a94b25d63))

### 💄 Interface

- Give every screen the same look (#39) ([e53d61b](https://github.com/swaiku/poplaxy/commit/e53d61b2000f95eefb0917e9705647fadc8dae2d))

### 🔧 Under the hood

- 🙈 Ignore the .direnv folder (#31) ([4dc6a2f](https://github.com/swaiku/poplaxy/commit/4dc6a2fedf30623f09f07d37658351f5e750a06c))
- 👷 Release from a single branch, and keep the notes written by hand ([49d0ded](https://github.com/swaiku/poplaxy/commit/49d0ded2075941287a43d78b84ce0f9fbb69d2bf))
- 🔧 Use Bun, git-cliff and commitlint instead of our own scripts (#37) ([5ece47b](https://github.com/swaiku/poplaxy/commit/5ece47b523db12d939606cbce18ea0d38795e06e))
- ♻️ Keep the unsafe code of the Linux app in one file, with a reason for each block (#38) ([f38a8e8](https://github.com/swaiku/poplaxy/commit/f38a8e88ef78948f1174a90d9a6ff240cb2e81bf))

## v0.5.1 (2026-12-28)

### 🐛 Fixes

- Resume and move through the videos that have no index, on Android (#32) ([bd7f2ec](https://github.com/swaiku/poplaxy/commit/bd7f2ece93c821ada21038bbb4727b0c0084a69b))

## v0.5.0 (2026-12-28)

Poplaxy now runs on Android phones and tablets, and can update itself.

**Phones and tablets.** It is the same app as on the TV, with a menu under your thumb. In the player, tap twice on a side to jump, slide on the left to set the brightness, and pinch to fill the screen. When you leave the app, what you watch goes on in a small window, and the radio keeps playing with the screen off.

**Updates.** On Android and with the Flatpak, a button now installs the new version from the app. Versions 0.4.1 and older do not have it: install this one the usual way, one last time.

**Series.** The page of a series says when its next episode comes out, and a series you are up to date with comes back in "Continue watching" that day. Series you had already finished are only followed once you mark them as watched again. With a TMDB key, missing pictures of episodes are filled in.

**Playback.** On Android, Poplaxy can now play the sound formats your device cannot decode, such as DTS and TrueHD.

### ✨ Features

- Fill in the missing pictures of the episodes with TMDB (#22) ([897754d](https://github.com/swaiku/poplaxy/commit/897754d48c48f9e42f4e0cc39547a66f018d589e))
- Show when the next episode comes out, and bring it back in "Continue watching" (#20) ([027391a](https://github.com/swaiku/poplaxy/commit/027391ad23a16e62e2428b4eaa4d5b2eaebb12e7))
- Use Poplaxy on phones and tablets (#24) ([c4364f7](https://github.com/swaiku/poplaxy/commit/c4364f7d188c1098acbf91b209e8344d04849d03))
- Build and run Poplaxy with Nix (#25) ([5ee80a2](https://github.com/swaiku/poplaxy/commit/5ee80a28d20b25654edfb5e06313bfe371a0e684))
- Update Poplaxy from the app, on Android and Flatpak (#28) ([1cd321a](https://github.com/swaiku/poplaxy/commit/1cd321a16268b21b0318ca1bb51f13366d9dc206))

### 🐛 Fixes

- Play a source in your language first, whichever service hosts it (#21) ([87771ee](https://github.com/swaiku/poplaxy/commit/87771ee3789519d41c9b9a3f4610f5031f0bdc81))
- Show an anime as one title with all its seasons (#23) ([7dbae33](https://github.com/swaiku/poplaxy/commit/7dbae3367d39263b8f7a0251e381c43d5779ce86))
- Scroll the About page with the remote, and only show what each app is made of (#27) ([d4f9f66](https://github.com/swaiku/poplaxy/commit/d4f9f6625b8c52a02339e80717f7c9a5b44b7086))

### 📝 Documentation

- Say that Poplaxy runs on every Android device, not only TVs (#26) ([d5a59c4](https://github.com/swaiku/poplaxy/commit/d5a59c4d94ac8f85df6a749fe3da685a2ddc45e8))

## v0.4.1 (2026-12-26)

Two fixes for Android TV.

**Fill the screen** now works on Vestel TVs whose video chip cannot crop, and keeps the HDR of most movies. The black bars that are part of the picture are cut too, and the size no longer changes during the movie. "Original" still shows everything.

**Backups** restored from a phone show up right away, without closing the app.

### 🐛 Fixes

- Fill the screen on Vestel TVs, and keep HDR while doing it (#16) ([d923af9](https://github.com/swaiku/poplaxy/commit/d923af9743abb64279736aea967b2d81bf630c1e))
- Show the restored data right away on Android TV (#17) ([d22369c](https://github.com/swaiku/poplaxy/commit/d22369c1b62675c18dd8b1943b32117de3657f0d))

## v0.4.0 (2026-12-26)

Poplaxy now has a radio, and fits better into the Linux desktop.

**Radio.** Listen to stations from all over the world, found by name, country, language or genre, and keep your favorites. The sound goes on while you browse, with a sleep timer and a screen saver. It is off by default: turn it on in Settings, Interface, Menu.

**Linux.** Control playback with the media keys, from the panel of your desktop or its lock screen. If you want, Discord can show what you are watching or listening to: this is off by default.

**Playback.** The button to skip the intro always shows when the file marks it. For the other files, Poplaxy asks TheIntroDB, which receives the title you are watching: this is now on unless you had already changed your settings, and can be turned off in Settings, Player. On Android TV, movies have black around them, and TVs that could not crop the picture can now fill the screen.

**Updates.** Poplaxy now tells you when a new version is out, and what it brings. If you installed the Flatpak of version 0.3.0, replace it by hand with this one, just once: the next versions will come with your other updates. On Linux, you can also install Poplaxy with Homebrew.

### ✨ Features

- Show what you are doing on Discord, on Linux (#4) ([7d48e85](https://github.com/swaiku/poplaxy/commit/7d48e850a3ee943f64818ffbbe497f487f18de2f))
- Fill the screen without distortion on TVs whose video chip cannot crop (#7) ([980a3e7](https://github.com/swaiku/poplaxy/commit/980a3e780d5a12c3c98c0dcecaf4be32426486ff))
- Show pictures, a French description and release notes in software centers (#8) ([e6a4b98](https://github.com/swaiku/poplaxy/commit/e6a4b985b183f0b78d5b6c61a4c682826c2558d6))
- Update the Linux apps easily, and tell when a new version is out (#9) ([cd27452](https://github.com/swaiku/poplaxy/commit/cd27452da57de627c5c62f926dfeaf54174c4726))
- Control playback from the Linux desktop, its lock screen and the media keys (#10) ([4669826](https://github.com/swaiku/poplaxy/commit/46698262dffe72e4c28e43f23604a2139b93588e))
- Listen to radio stations from all over the world, off by default (#11) ([32a3de2](https://github.com/swaiku/poplaxy/commit/32a3de2af21dc782d695e76eb0642fb56a87b693))
- Show what a new version brings, and open it from there (#12) ([da4394e](https://github.com/swaiku/poplaxy/commit/da4394eba57032451e67ae197ca825d0145be876))
- Keep the radio on while browsing, with a sleep timer and a screen saver (#13) ([f363cbd](https://github.com/swaiku/poplaxy/commit/f363cbd2cdcd689b9f49c33c83f44b9b00e27888))

### 🐛 Fixes

- Show black around the movie on Android TV, not the color of the app (#6) ([f96cdfb](https://github.com/swaiku/poplaxy/commit/f96cdfb9f0349404584dbc9084b21ed4c6fed31d))

### 💄 Interface

- Offer to skip the intro by default, and always when the file marks it (#5) ([6f3720f](https://github.com/swaiku/poplaxy/commit/6f3720f3ad062a676a90e8d201876f112b7656fb))

## v0.3.0 (2026-12-25)

### ✨ Features

- Play movies and series from Stremio addons, on Linux and Android TV ([e356a1f](https://github.com/swaiku/poplaxy/commit/e356a1fbb536159426f7d0f386973af1b8f7c604))
- Rework the interface and move the code base to TypeScript ([e414a5e](https://github.com/swaiku/poplaxy/commit/e414a5e6e117a69522f5877eb3e9aa3536fe2bac))
- Choose an episode before playing it, with calmer cards and an on-demand keyboard ([eec809f](https://github.com/swaiku/poplaxy/commit/eec809ff6ef3397a792231c0d01a121ea3d350a9))
- Add profiles, integrations, a welcome guide and native window behavior ([14de903](https://github.com/swaiku/poplaxy/commit/14de903090ddb1f03dc8c53c9caab009aea825e6))
- Choose what to watch in the welcome guide ([dc88c93](https://github.com/swaiku/poplaxy/commit/dc88c93697bf93b1624660ac14b9d4be42822221))
- Open titles on their streaming platforms ([b74dfd0](https://github.com/swaiku/poplaxy/commit/b74dfd0d11c05c415a8385abd568f0a1feda4381))
- Always keep a profile, and show where the settings go on in a phone ([b050daa](https://github.com/swaiku/poplaxy/commit/b050daa09466ee9685f4c6836872aed2ffbb11d3))
- Leave the third-party subtitles and trailers off until they are wanted ([75fa6b6](https://github.com/swaiku/poplaxy/commit/75fa6b6198461aef3574a604929e03315d95132b))
- Show the version, the services and the components in the settings ([800d7c0](https://github.com/swaiku/poplaxy/commit/800d7c0eb9b3936a04e22bf4ce7e4ae0f77f2527))
- Never offer recordings made in a cinema ([98c18c1](https://github.com/swaiku/poplaxy/commit/98c18c1b4e0503757ac33aac889df6c5909ffb39))
- Back up everything, show movies in cinemas, and play better on TV (#1) ([38c9303](https://github.com/swaiku/poplaxy/commit/38c93035ca378591d20058f234e342e7fb0ea46e))

### 🐛 Fixes

- Show the SVG images in the Linux app ([696ab54](https://github.com/swaiku/poplaxy/commit/696ab549565b78e188a7f7188b22aebe281a0823))
- Reach the whole welcome guide with a remote ([a7fbd9d](https://github.com/swaiku/poplaxy/commit/a7fbd9df0d11f4c02dfde22907c6b2bfaedd8baf))
- Open the settings at their top ([83012f9](https://github.com/swaiku/poplaxy/commit/83012f94f5035eace2318d40b0db4f84589ea00a))

### 💄 Interface

- Animate the logo when the app opens ([3cff7cc](https://github.com/swaiku/poplaxy/commit/3cff7ccf26a09926884efa12dab8bd93415d8923))
- Pick up the sliders of the settings with OK, and fade the pages on Linux ([b5fd4c1](https://github.com/swaiku/poplaxy/commit/b5fd4c18c907b15ebd247394304b4ef3e4ffae56))
- Say that addons are for videos you have the right to watch ([b7676c9](https://github.com/swaiku/poplaxy/commit/b7676c95e34a02b0d6ed468f5d34fa5b78f1d51a))

### 📦 Dependencies and packages

- Add an AppImage, and split the Linux app into modules ([5069bd4](https://github.com/swaiku/poplaxy/commit/5069bd4025cdc93db70798cd29088f21d16fd5d2))
- Sign the Android app with a key of its own ([dac68aa](https://github.com/swaiku/poplaxy/commit/dac68aa84ac0d37bf87936524f792910439d8056))
- Ship every license with the Android app, and review what comes by default ([04e56f7](https://github.com/swaiku/poplaxy/commit/04e56f75bee6742f063b3dbaee78af567b9962ab))

### 📝 Documentation

- Write the documentation, the issue forms and the guide for coding agents ([73b47dc](https://github.com/swaiku/poplaxy/commit/73b47dc7b8e6f8232b568a2dcd98edd7e24cc28c))
- Explain the search and the choice of the best source ([1177b7f](https://github.com/swaiku/poplaxy/commit/1177b7fc23dd5c1cae1bf919e8eb51fc04e763a5))
- Tell how AI is used, and what proof a change needs ([1ef95a1](https://github.com/swaiku/poplaxy/commit/1ef95a18a61caeabf38eeb12240eb858ab6d6f26))

### 🔧 Under the hood

- Gather the platform differences and split the large screens ([fbb6d62](https://github.com/swaiku/poplaxy/commit/fbb6d6225938cc4c1e2a6c42fbd012a412cde770))
- Rename the project to Poplaxy ([12b4535](https://github.com/swaiku/poplaxy/commit/12b4535407f199e9bc23660b66be4c2ac00831cc))
- Split the player and the page of a title, and name their constants ([43e4d6b](https://github.com/swaiku/poplaxy/commit/43e4d6b52cd0baf8cf4a39b43f62ecb46e496ae7))
- Check the code, build the packages and publish the releases ([8478249](https://github.com/swaiku/poplaxy/commit/847824930536e2ae471af642aa8a54b729b132a8))
- Start the checks of a release from its pull request ([b075a6d](https://github.com/swaiku/poplaxy/commit/b075a6db4a6c53e14c56d31be63f01537020ffaf))
