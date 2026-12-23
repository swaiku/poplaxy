import assert from 'node:assert/strict'
import test from 'node:test'
import type { SubtitleMode, Track } from '$lib/types'
import { DEFAULT_STYLE, matches, PRESETS, subtitleToShow, toCss } from './subtitles'

const sub = (id: number, lang: string, title = '', forced = false): Track => ({
  ...{ id, type: 'sub', lang, title, forced },
  ...{ selected: false, external: '' },
})
const show = (
  mode: SubtitleMode,
  spoken: string,
  tracks: Track[],
  externals: { url: string; lang: string }[] = [],
  languages = ['fr', 'en'],
) => {
  const found = subtitleToShow(tracks, externals, { mode, languages, spoken, codeOf: (l) => l })
  return found && ('id' in found ? found.id : found.url)
}

test('subtitles: only when the audio is foreign', () => {
  const tracks = [sub(1, 'en'), sub(2, 'fr')]
  assert.equal(show('foreign', 'ja', tracks), 2)
  assert.equal(show('foreign', 'en', tracks), 2)
  assert.equal(show('foreign', 'fr', tracks), null)
  assert.equal(show('foreign', '', tracks), 2) // unknown audio: better too many subtitles than none
  assert.equal(show('foreign', 'en', [sub(1, 'en')]), null) // no English subtitles on English audio
  assert.equal(show('always', 'fr', tracks), 2)
  assert.equal(show('never', 'ja', tracks), null)
})

test('subtitles: language first, then the file before the addons', () => {
  assert.equal(show('always', '', [sub(1, 'en')], [{ url: 'fr', lang: 'fr' }]), 'fr')
  assert.equal(show('always', '', [sub(1, 'en')], [{ url: 'en', lang: 'en' }]), 1)
  assert.equal(show('always', '', [sub(1, 'de')]), null)
  assert.equal(show('always', '', [sub(1, 'fr')], [], []), null)
})

test('subtitles: forced tracks only go with the matching audio', () => {
  const tracks = [sub(1, 'fr', 'Français (forcé)'), sub(2, 'fr'), sub(3, 'en', '', true)]
  assert.equal(show('foreign', 'ja', tracks), 2)
  assert.equal(show('foreign', 'fr', tracks), 1)
  assert.equal(show('always', '', [tracks[0]], [{ url: 'fr', lang: 'fr' }]), 'fr')
})

test('subtitles: style in CSS', () => {
  assert.ok(matches(DEFAULT_STYLE, PRESETS.classic))
  assert.match(toCss({ ...DEFAULT_STYLE, ...PRESETS.boxed }), /#000000 75%.*text-shadow: none/)
  assert.equal(toCss(DEFAULT_STYLE).split('#000000').length - 1, 9) // background and 8 directions
})
