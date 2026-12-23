// The changelog is sorted by the gitmoji that starts each commit (.github/cliff.toml).
const message = await Bun.file(process.argv[2]).text()
const GENERATED = /^(Merge|Revert|fixup!|squash!) /
const GITMOJI = /^\p{Extended_Pictographic}\S* \S/u

if (!GENERATED.test(message) && !GITMOJI.test(message)) {
  console.error('Start the message with a gitmoji and a space, like "✨ Add profiles". See https://gitmoji.dev and CONTRIBUTING.md.')
  process.exit(1)
}
