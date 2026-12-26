import assert from 'node:assert/strict'
import test from 'node:test'
import { addStations, countryOf, hueOf, initials, neighbour, songOf, stationsUrl, type RawStation } from './radio'

const raw = (stationuuid: string, more: Partial<RawStation> = {}): RawStation => ({
  ...{ stationuuid, name: `Radio ${stationuuid}`, url: `https://radio.example/${stationuuid}`, countrycode: 'CH' },
  ...more,
})

test('radio: only what can be played is kept, whatever the directory holds', () => {
  const found = addStations(
    [],
    [
      raw('a', {
        url_resolved: 'http://radio.example/direct',
        favicon: 'javascript:alert(1)',
        tags: 'jazz,,soul,funk,blues',
        codec: 'MP3',
        bitrate: 128,
      }),
      raw('b', { url: 'file:///etc/passwd' }),
      raw('c', { name: '  ' }),
      raw('d', { url: 'intent://x', url_resolved: '' }),
    ],
  )
  assert.deepEqual(found, [
    {
      ...{ id: 'a', name: 'Radio a', url: 'http://radio.example/direct', logo: undefined, site: undefined, country: 'CH' },
      ...{ tags: ['jazz', 'soul', 'funk'], quality: 'MP3 128 kbit/s' },
    },
  ])
})

test('radio: the same one is listed once, also from one page to the next', () => {
  const first = addStations(
    [],
    [raw('a', { name: 'Radio Été' }), raw('b', { name: 'radio ete (AAC 192) ' }), raw('c', { name: 'Radio Été', countrycode: 'FR' })],
  )
  assert.deepEqual(
    first.map((s) => s.id),
    ['a', 'c'],
  )
  assert.deepEqual(
    addStations(first, [raw('a'), raw('d')]).map((s) => s.id),
    ['a', 'c', 'd'],
  )
})

test('radio: a logo comes from another listing, or from the website', () => {
  const [station] = addStations(
    [],
    [
      raw('a', { name: 'One', homepage: 'http://one.example/live?x' }),
      raw('b', { name: 'One (MP3)', favicon: 'http://one.example/logo.png' }),
    ],
  )
  assert.deepEqual([station.id, station.logo, station.site], ['a', 'https://one.example/logo.png', 'https://one.example'])
  assert.equal(addStations([], [raw('a', { homepage: 'https://' })])[0].site, undefined)
})

test('radio: without a logo, its initials on a color of its own', () => {
  assert.deepEqual(['Radio Swiss Jazz', '1.FM - Blues', 'été', '***'].map(initials), ['RS', '1F', 'É', ''])
  assert.equal(hueOf('Radio'), hueOf('Radio'))
  assert.notEqual(hueOf('Radio A'), hueOf('Radio B'))
})

test('radio: the song, not the name of the station again', () => {
  assert.equal(songOf(' Artist - Song ', 'Radio One'), 'Artist - Song')
  assert.deepEqual(
    ['', ' - ', 'RADIO ONE', 'Radio One - www.one.example'].map((text) => songOf(text, 'Radio One')),
    ['', '', '', ''],
  )
})

test('radio: a search is written safely in the address', () => {
  const asked = new URL(stationsUrl({ name: 'a&limit=9#', country: 'CH' }, 2, true)).searchParams
  assert.equal(asked.get('name'), 'a&limit=9#')
  assert.deepEqual([asked.get('limit'), asked.get('offset'), asked.get('is_https'), asked.has('tag')], ['48', '96', 'true', false])
  assert.equal(new URL(stationsUrl({}, 0, false)).searchParams.has('is_https'), false)
})

test('radio: the country comes from the system', () => {
  assert.deepEqual(['fr-CH', 'fr', 'en-US'].map(countryOf), ['CH', 'FR', 'US'])
})

test('radio: the list goes round', () => {
  const list = addStations([], [raw('a'), raw('b'), raw('c')])
  assert.equal(neighbour(list, 'c', 1).id, 'a')
  assert.equal(neighbour(list, 'a', -1).id, 'c')
})
