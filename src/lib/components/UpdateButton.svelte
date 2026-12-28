<script lang="ts">
  // Installs the new version, says how far it is, then opens it.
  import { Download, RotateCw } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { restartUpdated } from '$lib/platform'
  import { installUpdate, update } from '$lib/state/update.svelte'
  import UpdateStatus from './UpdateStatus.svelte'

  /** `line`: a whole line of the settings, or the arrows would jump over it. */
  let { id, line = false }: { id: string; line?: boolean } = $props()
  const running = $derived(update.step === 'running')
  const ready = $derived(update.step === 'ready')
  const label = $derived(ready ? t('Restart') : running ? t('Updating… {percent}%', { percent: update.percent }) : t('Update'))
  const Icon = $derived(ready ? RotateCw : Download)
</script>

<!-- Not `disabled` while it runs: the remote would lose its place. -->
<button
  {id}
  data-first={line ? undefined : true}
  class="tabular-nums {line ? 'plain flex w-full items-center justify-between gap-4 px-3 py-2' : 'pill h-11! bg-white/20 px-4!'}"
  aria-disabled={running}
  onclick={() => (ready ? restartUpdated() : running || installUpdate())}
>
  {#if line}
    <span>
      <span class="block text-base font-semibold">{label}</span>
      <UpdateStatus />
    </span>
    <Icon class="size-5 shrink-0" />
  {:else}
    <Icon class="size-4" />{label}
  {/if}
</button>
