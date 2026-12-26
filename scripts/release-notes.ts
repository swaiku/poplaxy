import { readNotes } from '../src/lib/utils/notes'

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** The notes of a version, from CHANGELOG.md to the `<release>` that software centers show. */
export function releaseEntry(changelog: string, version: string, date: string): string {
  const section = changelog.split(/^## /m).find((s) => s.startsWith(`v${version} `)) ?? ''
  const groups = readNotes(section.slice(section.indexOf('\n') + 1)).flatMap(({ title, lines }) => {
    const items = lines.filter((line) => line.item)
    return [
      ...(title ? [`<p>${escape(title)}</p>`] : []),
      ...lines.filter((line) => !line.item).map((line) => `<p>${escape(line.text)}</p>`),
      ...(items.length ? ['<ul>', ...items.map((line) => `  <li>${escape(line.text)}</li>`), '</ul>'] : []),
    ]
  })
  const url = `<url type="details">https://github.com/swaiku/poplaxy/releases/tag/v${version}</url>`
  const notes = groups.length ? ['  <description>', ...groups.map((line) => `    ${line}`), '  </description>'] : []
  return [`<release version="${version}" date="${date}">`, ...notes, `  ${url}`, '</release>'].map((line) => `    ${line}`).join('\n')
}
