import { expect, test } from 'bun:test'
import { releaseEntry } from './release-notes'

const CHANGELOG = `# Changelog

## v0.2.0 (2026-02-01)

### ✨ Features

- Sort <all> the lists & rows (#12) ([abc1234](https://example.org/commit/abc1234))

### 📝 Documentation

- Explain the build ([abc1235](https://example.org/commit/abc1235))

## v0.1.0 (2026-01-01)

### 🐛 Fixes

- Open the settings ([abc1236](https://example.org/commit/abc1236))
`

test('keeps what people notice in that version only, without links and escaped', () => {
  expect(releaseEntry(CHANGELOG, '0.2.0', '2026-02-01')).toBe(`    <release version="0.2.0" date="2026-02-01">
      <description>
        <p>Features</p>
        <ul>
          <li>Sort &lt;all&gt; the lists &amp; rows</li>
        </ul>
      </description>
      <url type="details">https://github.com/swaiku/poplaxy/releases/tag/v0.2.0</url>
    </release>`)
})

test('a version with nothing to show has no empty description', () => {
  expect(releaseEntry(CHANGELOG, '0.3.0', '2026-03-01')).not.toContain('<description>')
})
