# Changelog

Every release of Poplaxy, made from its commits. The emojis are those of [gitmoji](https://gitmoji.dev).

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

