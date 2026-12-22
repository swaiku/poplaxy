<script lang="ts">
  // Buttons that show up above the controls: next episode, skip the intro, undo a jump.
  import { SkipForward, Undo2 } from '@lucide/svelte'
  import { fade } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { clock } from '$lib/utils/time'

  interface Props {
    /** Seconds before the next episode. */
    countdown: number | null
    /** What can be skipped right now. */
    skipLabel?: string
    /** Position to go back to. */
    undo: number | null
    skipButton?: HTMLElement
    oncancel: () => void
    onnext: () => void
    onskip: () => void
    onundo: (to: number) => void
  }
  let { countdown, skipLabel, undo, skipButton = $bindable(), oncancel, onnext, onskip, onundo }: Props = $props()
</script>

{#if countdown !== null || skipLabel || undo !== null}
  <div class="absolute right-6 bottom-34 flex gap-2 narrow:right-3" transition:fade={{ duration: 200 }}>
    {#if countdown !== null}
      <button id="cancel-next" class="pill surface" onclick={oncancel}>{t('Cancel')}</button>
      <button id="skip" bind:this={skipButton} class="pill surface" onclick={onnext}
        ><SkipForward class="size-5" />{t('Next episode in {seconds}', { seconds: countdown })}</button
      >
    {:else if skipLabel}
      <button id="skip" bind:this={skipButton} class="pill surface" onclick={onskip}><SkipForward class="size-5" />{skipLabel}</button>
    {:else if undo !== null}
      <button id="undo" class="pill surface" onclick={() => onundo(undo)}
        ><Undo2 class="size-5" />{t('Back to {time}', { time: clock(undo) })}</button
      >
    {/if}
  </div>
{/if}
