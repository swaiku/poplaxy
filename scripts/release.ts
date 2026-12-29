// Writes the next version everywhere it is needed: `bun scripts/release.ts patch|minor|major`. Prints the new version.
// Run by the "Prepare release" workflow (docs/releasing.md).
import { $ } from 'bun'
import { releaseEntry } from './release-notes'

const PARTS = ['major', 'minor', 'patch']
const CLIFF = 'git-cliff@2.14.2'
const METAINFO = 'linux/ch.jrmy.poplaxy.metainfo.xml'

const part = PARTS.indexOf(process.argv[2])
if (part < 0) throw new Error(`Usage: bun scripts/release.ts ${PARTS.join('|')}`)

const manifest = await Bun.file('package.json').text()
const current: string = JSON.parse(manifest).version
const version = current
  .split('.')
  .map((n, i) => (i < part ? n : i === part ? Number(n) + 1 : 0))
  .join('.')
await Bun.write('package.json', manifest.replace(`"version": "${current}"`, `"version": "${version}"`))

// Only adds the new section: the others may have been edited by hand.
await $`bunx ${CLIFF} --config .github/cliff.toml --tag v${version} --unreleased --prepend CHANGELOG.md`.quiet()

// Software centers show the releases of this file.
const metainfo = await Bun.file(METAINFO).text()
const date = new Date().toISOString().slice(0, 10)
const entry = releaseEntry(await Bun.file('CHANGELOG.md').text(), version, date)
await Bun.write(
  METAINFO,
  metainfo.replace('<releases>', () => `<releases>\n${entry}`),
)

console.log(version)
