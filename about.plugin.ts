// Gives the interface its version and what it is made of (`virtual:about`), read from the files that install them, so
// that the About screen is never out of date. Also ships the license texts of Poplaxy, of the page and of the Android app.
import { readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

export interface Component {
  name: string
  version: string
  license: string
  url: string
}

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const { version, dependencies } = JSON.parse(read('./package.json')) as { version: string; dependencies: Record<string, string> }

const web = Object.keys(dependencies).map((name): Component => {
  const { version, license } = JSON.parse(read(`./node_modules/${name}/package.json`))
  return { name, version, license, url: `https://www.npmjs.com/package/${name}` }
})

function licenseText(name: string) {
  const file = readdirSync(new URL(`./node_modules/${name}/`, import.meta.url)).find((f) => /^licen[sc]e/i.test(f))
  if (!file) throw new Error(`${name} has no license file`)
  return read(`./node_modules/${name}/${file}`).trim()
}

const APACHE = '@bbc/tv-lrud-spatial' // the Gradle libraries come without the text of their license, this package has it

/** The Linux packages add those of their own libraries (linux/). */
function licenses() {
  const all = android()
  const libraries = all.filter(({ license }) => license === 'Apache-2.0')
  const shared = all.filter(({ license }) => license === 'GPL-3.0') // the text of Poplaxy's own license
  const other = all.find((x) => !libraries.includes(x) && !shared.includes(x))
  if (other) throw new Error(`about.plugin.ts: the license text of ${other.name} is missing`)
  const list = (from: Component[]) => from.map(({ name, version }) => `${name} ${version}`).join('\n')
  return [
    `Poplaxy ${version} (GPL-3.0-or-later)\n\n${read('./LICENSE').trim()}`,
    ...web.map(({ name, version, license }) => `${name} ${version} (${license})\n\n${licenseText(name)}`),
    `Android app (Apache-2.0)\n\n${list(libraries)}\nand what they need: AndroidX, Guava, Kotlin, JSpecify\n\n${licenseText(APACHE)}`,
    `Android app (GPL-3.0, the text is at the top of this file)\n\n${list(shared)}\nwith FFmpeg inside: https://ffmpeg.org`,
  ].join(`\n\n${'-'.repeat(80)}\n\n`)
}

/** Neither Cargo.lock nor Gradle gives the licenses: a new native dependency has to be added here, or the build fails. */
const NATIVE: Record<string, [license: string, url: string]> = {
  gtk4: ['MIT', 'https://gtk-rs.org'],
  webkit6: ['MIT', 'https://gitlab.gnome.org/World/Rust/webkit6-rs'],
  'gdk4-wayland-sys': ['MIT', 'https://gtk-rs.org'],
  'libmpv2-sys': ['LGPL-2.1', 'https://github.com/kohsine/libmpv-rs'],
  libc: ['MIT OR Apache-2.0', 'https://github.com/rust-lang/libc'],
  serde_json: ['MIT OR Apache-2.0', 'https://github.com/serde-rs/json'],
  mpv: ['GPL-2.0-or-later', 'https://mpv.io'],
  libass: ['ISC', 'https://github.com/libass/libass'],
  libplacebo: ['LGPL-2.1-or-later', 'https://code.videolan.org/videolan/libplacebo'],
  uchardet: ['MPL-1.1 OR GPL-2.0-or-later OR LGPL-2.1-or-later', 'https://www.freedesktop.org/wiki/Software/uchardet'],
  'org.gnome.Platform': ['LGPL-2.1-or-later and others', 'https://www.gnome.org'],
  'androidx.core:core': ['Apache-2.0', 'https://developer.android.com/jetpack/androidx/releases/core'],
  'androidx.webkit:webkit': ['Apache-2.0', 'https://developer.android.com/jetpack/androidx/releases/webkit'],
  'androidx.media3:media3-exoplayer': ['Apache-2.0', 'https://github.com/androidx/media'],
  'androidx.media3:media3-exoplayer-hls': ['Apache-2.0', 'https://github.com/androidx/media'],
  'androidx.media3:media3-exoplayer-dash': ['Apache-2.0', 'https://github.com/androidx/media'],
  'androidx.media3:media3-ui': ['Apache-2.0', 'https://github.com/androidx/media'],
  'org.jellyfin.media3:media3-ffmpeg-decoder': ['GPL-3.0', 'https://github.com/jellyfin/jellyfin-androidx-media'],
}

function native(name: string, version?: string): Component {
  if (!NATIVE[name] || !version) throw new Error(`about.plugin.ts: no license or version for ${name}`)
  const [license, url] = NATIVE[name]
  return { name, version, license, url }
}

function linux() {
  const recipe = read('./linux/ch.jrmy.poplaxy.yml')
  const lock = read('./linux/Cargo.lock')
  const crates = read('./linux/Cargo.toml').split('[dependencies]\n')[1].split('\n\n')[0].trim().split('\n')
  const modules = recipe.split('\n  - name: ').slice(1, -1) // the last one is Poplaxy
  return [
    ...modules.map((m) =>
      native(
        m.split('\n')[0],
        m
          .match(/tag: v?([\d.]+)|-([\d.]+)\.tar/)
          ?.slice(1)
          .find(Boolean),
      ),
    ),
    native('org.gnome.Platform', recipe.match(/runtime-version: '(\d+)'/)?.[1]),
    ...crates.map((line) => {
      const name = line.match(/package = "([^"]+)"/)?.[1] ?? line.split(' ')[0]
      return native(name, lock.match(new RegExp(`name = "${name}"\nversion = "([^"]+)"`))?.[1])
    }),
  ]
}

const android = () =>
  [...read('./android/app/build.gradle.kts').matchAll(/implementation\("([^"]+):([^":]+)"\)/g)].map(([, name, version]) =>
    native(name, version),
  )

const ID = 'virtual:about'

export function about(): Plugin {
  return {
    name: 'poplaxy-about',
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load: (id) => (id === `\0${ID}` ? `export default ${JSON.stringify({ version, web, linux: linux(), android: android() })}` : undefined),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: licenses() })
    },
  }
}
