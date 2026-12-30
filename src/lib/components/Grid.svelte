<script lang="ts">
  // Posters over several lines, with their names.
  import { t } from '$lib/i18n'
  import type { Meta } from '$lib/types'
  import { rankAt } from '$lib/utils/card'
  import { years } from '$lib/utils/protocol'
  import Poster from './Poster.svelte'

  interface Props {
    metas: Meta[]
    ranked?: boolean
    /** List of the user these titles come from. */
    within?: 'watchlist' | 'liked'
    onopen?: () => void
    class?: string
  }
  let { metas, ranked, within, onopen, class: extra = '' }: Props = $props()
  const uid = $props.id()
</script>

<section
  class="flex shrink-0 flex-wrap gap-x-4 gap-y-6 narrow:justify-center docked:grid docked:grid-cols-[repeat(auto-fill,minmax(min(9rem,28%),1fr))] {extra}"
  data-block-exit="left right"
>
  {#each metas as meta, i (meta.id)}
    <div class="w-36 docked:w-auto">
      <Poster {meta} {i} uid="{uid}-{meta.id}" rank={rankAt(i, ranked)} {within} {onopen} />
      <p class="mt-3 truncate text-sm font-semibold">{meta.name}</p>
      <p class="text-xs text-faint">
        {meta.type === 'series' ? t('TV series') : t('Movie')}{years(meta) ? ` · ${years(meta)}` : ''}
      </p>
    </div>
  {/each}
</section>
