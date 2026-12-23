<script lang="ts">
  import { t } from '$lib/i18n'
  import type { TimelinePart } from '$lib/types'
  import { clock } from '$lib/utils/time'
  import Choice from './Choice.svelte'
  import { namedParts, partAt } from './Controls.svelte'
  import Panel from './Panel.svelte'

  interface Props {
    parts: TimelinePart[]
    pos: number
    partName: (part?: TimelinePart) => string
    onchoose: (from: number) => void
  }
  let { parts, pos, partName, onchoose }: Props = $props()
</script>

<Panel label={t('Chapters')}>
  {#each namedParts(parts, partName) as c (c.from)}<Choice
      label={partName(c)}
      checked={partName(c) === partName(partAt(parts, pos)) && c.from <= pos}
      more={clock(c.from)}
      onclick={() => onchoose(c.from)}
    />{/each}
</Panel>
