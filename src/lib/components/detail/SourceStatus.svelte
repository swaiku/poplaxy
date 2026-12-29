<script lang="ts">
  // The source "Play" would start, or why there is none.
  import { t } from '$lib/i18n'
  import SourceLine from './SourceLine.svelte'
  import type { Stream, StreamResult } from '$lib/types'

  interface Props {
    /** Nothing while the addons are asked. */
    found?: StreamResult
    chosen?: Stream
    /** There is nothing to play. */
    missing: boolean
  }
  let { found, chosen, missing }: Props = $props()
</script>

<p
  class="flex h-6 min-w-0 items-center gap-2 text-sm narrow:h-auto narrow:min-h-6 narrow:flex-wrap narrow:gap-y-1.5 text-faint"
  role="status"
>
  {#if missing}
    {t('No episode yet')}
  {:else if !found}
    <span class="loading loading-dots loading-sm"></span> {t('Looking for a source')}
  {:else if chosen}
    <SourceLine stream={chosen} />
    {#if found.streams.length > 1}<span class="shrink-0">{t('+{count} more', { count: found.streams.length - 1 })}</span>{/if}
  {:else if found.links.length}
    <span class="truncate">{t('Available on {names}', { names: [...new Set(found.links.map((s) => s.name))].join(', ') })}</span>
  {:else}
    {found.skipped
      ? t('No direct link ({count} source left out)|No direct link ({count} sources left out)', { count: found.skipped })
      : found.asked
        ? t('No source found')
        : t('No video addon for this title')}
  {/if}
</p>
