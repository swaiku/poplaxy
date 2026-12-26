import assert from 'node:assert/strict'
import test from 'node:test'
import { readNotes } from './notes'

test('notes: what was written, without the links nor what only concerns developers', () => {
  const markdown = `
A **big** one, see [the guide](https://example.org/guide).

### ✨ Features

- Sort the \`lists\` (#12) ([abc1234](https://example.org/commit/abc1234))
* Reorder the rows

### 🔧 Under the hood

- Split a file ([abc1235](https://example.org/commit/abc1235))
`
  assert.deepEqual(readNotes(markdown.replaceAll('\n', '\r\n')), [
    { title: '', lines: [{ text: 'A big one, see the guide.', item: false }] },
    {
      title: 'Features',
      lines: [
        { text: 'Sort the lists', item: true },
        { text: 'Reorder the rows', item: true },
      ],
    },
  ])
})

test('notes: nothing to show', () => {
  assert.deepEqual(readNotes(''), [])
  assert.deepEqual(readNotes('### ✨ Features\n'), [])
})
