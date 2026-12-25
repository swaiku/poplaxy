// What people notice in the app. The rest of the changelog stays on GitHub.
const SHOWN = ['Breaking changes', 'Security', 'Features', 'Fixes', 'Performance', 'Interface']

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** The notes of a version, from CHANGELOG.md to the `<release>` that software centers show. */
export function releaseEntry(changelog: string, version: string, date: string): string {
  const section = changelog.split(/^## /m).find((s) => s.startsWith(`v${version} `)) ?? ''
  const groups = section
    .split(/^### /m)
    .slice(1)
    .flatMap((group) => {
      const [heading, ...lines] = group.split('\n')
      const title = SHOWN.find((name) => heading.trim().endsWith(name))
      const items = lines
        .filter((line) => line.startsWith('- '))
        // Without the link to the commit, nor the number of the pull request.
        .map((line) =>
          line
            .slice(2)
            .replace(/ \(\[\w+\]\(\S+\)\)$/, '')
            .replace(/ \(#\d+\)$/, ''),
        )
      if (!title || !items.length) return []
      return [`<p>${title}</p>`, '<ul>', ...items.map((item) => `  <li>${escape(item)}</li>`), '</ul>']
    })
  const url = `<url type="details">https://github.com/swaiku/poplaxy/releases/tag/v${version}</url>`
  const notes = groups.length ? ['  <description>', ...groups.map((line) => `    ${line}`), '  </description>'] : []
  return [`<release version="${version}" date="${date}">`, ...notes, `  ${url}`, '</release>'].map((line) => `    ${line}`).join('\n')
}
