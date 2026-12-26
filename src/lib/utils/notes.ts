// Release notes, from the Markdown of CHANGELOG.md, also used on GitHub, to what the app and the software centers show.

/** For those who work on the app: they stay on GitHub. */
const HIDDEN = ['Dependencies and packages', 'Documentation', 'Under the hood']

export interface Notes {
  /** Without its emoji; empty for what comes before the first heading. */
  title: string
  lines: { text: string; item: boolean }[]
}

// Without the link to the commit, the number of the pull request, nor the Markdown.
const plain = (text: string) =>
  text
    .replace(/ \(\[\w+\]\(\S+\)\)$/, '')
    .replace(/ \(#\d+\)$/, '')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*|`/g, '')

/** The notes of one version, without its own heading. */
export const readNotes = (markdown: string): Notes[] =>
  markdown
    .split(/^### /m)
    .map((group, i) => {
      const [heading, ...rest] = group.split('\n')
      return {
        title: i ? heading.replace(/^[^\p{L}\d]+/u, '').trim() : '',
        lines: (i ? rest : [heading, ...rest])
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => ({ text: plain(line.replace(/^[-*] /, '')), item: /^[-*] /.test(line) })),
      }
    })
    .filter(({ title, lines }) => lines.length && !HIDDEN.includes(title))
