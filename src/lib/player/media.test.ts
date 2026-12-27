import assert from 'node:assert/strict'
import test from 'node:test'
import { hueOf } from '$lib/utils/radio'
import { nowPlaying, radioPlaying } from './media'

const movie = { id: 'tt1', type: 'movie', name: 'Sintel', poster: 'https://a.b/my-key/tt1.jpg' }

test('media: the title, and a poster that is never the one of the addon', () => {
  const art = 'https://images.metahub.space/poster/small/tt1/img'
  const wide = 'https://images.metahub.space/background/medium/tt1/img'
  assert.deepEqual(nowPlaying(movie, 'S1 E2', true, false), { title: 'Sintel', line: 'S1 E2', art, wide, next: true })
  assert.equal(nowPlaying({ ...movie, id: 'kitsu:1' }, '', false, false).art, '')
})

test('media: nothing about what a guest watches', () => {
  assert.deepEqual(nowPlaying(movie, 'S1 E2', true, true), { title: 'Poplaxy', line: '', art: '', next: true })
})

test('media: a radio shows its song, then its name, and nothing for a guest', () => {
  const station = { id: 'a', name: 'Radio One', url: 'https://one.example', logo: 'https://one.example/logo.png', tags: [], quality: '' }
  const shown = { title: 'Artist - Song', line: 'Radio One', art: station.logo, hue: hueOf(station.name), next: true, live: 'playing' }
  assert.deepEqual(radioPlaying(station, 'Artist - Song', true, true, false), shown)
  assert.deepEqual(radioPlaying(station, '', false, false, false), { ...shown, title: 'Radio One', line: '', next: false, live: 'stopped' })
  assert.deepEqual(radioPlaying(station, 'Artist - Song', true, true, true), {
    ...{ title: 'Poplaxy', line: '', art: '', next: true, live: 'playing' },
  })
})
