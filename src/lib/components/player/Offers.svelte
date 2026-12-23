<script lang="ts">
  // Buttons that show up above the controls: skip the intro, undo a jump.
  import { SkipForward, Undo2 } from '@lucide/svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { t } from '$lib/i18n'
  import { clock } from '$lib/utils/time'

  interface Props {
    /** What can be skipped right now. */
    skipLabel?: string
    /** Position to go back to. */
    undo: number | null
    skipButton?: HTMLElement
    onskip: () => void
    onundo: (to: number) => void
  }
  let { skipLabel, undo, skipButton = $bindable(), onskip, onundo }: Props = $props()
</script>

{#if skipLabel || undo !== null}
  <div class="above-bar flex gap-2" transition:fade={{ duration: FADE.offer }}>
    {#if skipLabel}
      <button id="skip" bind:this={skipButton} class="pill surface" onclick={onskip}><SkipForward class="size-5" />{skipLabel}</button>
    {:else if undo !== null}
      <button id="undo" class="pill surface" onclick={() => onundo(undo)}
        ><Undo2 class="size-5" />{t('Back to {time}', { time: clock(undo) })}</button
      >
    {/if}
  </div>
{/if}
