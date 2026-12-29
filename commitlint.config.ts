// The changelog is sorted by the gitmoji that starts each commit (.github/cliff.toml).
export default {
  parserPreset: {
    parserOpts: {
      headerPattern: /^(\p{Extended_Pictographic}\S*) (\S.*)$/u,
      headerCorrespondence: ['type', 'subject'],
    },
  },
  rules: { 'type-empty': [2, 'never'], 'subject-empty': [2, 'never'] },
  helpUrl: 'https://github.com/swaiku/poplaxy/blob/main/CONTRIBUTING.md#commit-messages',
}
