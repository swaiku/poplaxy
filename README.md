# Séance

Lecteur Android TV et Linux compatible avec les extensions Stremio.

- Interface : Svelte, Tailwind et daisyUI (`src/`), commune aux deux plateformes. Le thème est dans `src/app.css`.
- Navigation à la télécommande : `@bbc/tv-lrud-spatial`.
- Linux : Rust, GTK4, WebKitGTK et libmpv (`linux/`), livré en Flatpak. mpv dessine dans la même fenêtre, sous l'interface transparente.
- Verre : CSS sur l'interface, et `linux/src/glass.rs` (OpenGL) sur la vidéo, que le CSS ne peut pas flouter.
- Lecteur : une seule interface (`src/pages/Player.svelte`), qui envoie des commandes au moteur natif (`linux/src/mpv.rs` ou `Player.kt`).
- Intros et génériques : chapitres du fichier, sinon [TheIntroDB](https://theintrodb.org). Sous-titres : fichier et extension OpenSubtitles.
- Android TV : WebView et Media3 pour la vidéo (`android/`).

## Commandes

```sh
npm install
flatpak install flathub org.gnome.Sdk//51 org.freedesktop.Sdk.Extension.rust-stable//26.08 org.flatpak.Builder
npm run linux           # construit, installe et lance l'app
npm run linux:package   # release/Seance.flatpak
flatpak run app.seance.Seance --tv   # plein écran
npm test

export JAVA_HOME=~/.local/share/jdk ANDROID_HOME=~/Android/Sdk
npm run android         # APK dans android/app/build/outputs/apk/release/
adb connect IP_DE_LA_TV && adb install -r android/app/build/outputs/apk/release/app-release.apk
~/Android/Sdk/emulator/emulator -avd seance_tv   # Android TV virtuel
```

Touches : flèches, Entrée, Échap pour revenir, F11 plein écran. En lecture : Espace pause, M muet, C sous-titres, F plein écran, molette pour le volume, flèches gauche et droite pour 10 s.
