<script lang="ts">
  // A new version is out: what it brings, once. The settings keep showing it afterwards.
  import { ArrowRight, X } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { closeFirst, openTab } from '$lib/state/navigation'
  import { platform } from '$lib/platform'
  import { ignoreUpdate, update } from '$lib/state/update.svelte'
  import { FADE } from '$lib/utils/motion'
  import { focusFirst } from '$lib/utils/remote'
  import UpdateButton from './UpdateButton.svelte'
  import UpdateStatus from './UpdateStatus.svelte'

  const SCROLL = 0.6 // share of the notes one press moves by

  function close() {
    ignoreUpdate()
    setTimeout(focusFirst) // once this is gone
  }
  function open() {
    ignoreUpdate()
    sessionStorage.setItem('settings', 'about')
    openTab('settings', {})
  }
  onMount(() => {
    setTimeout(() => focusFirst()) // after the page, which takes the focus back when it is returned to
    return closeFirst(() => {
      close()
      return true
    })
  })

  // The arrows first go through the notes, then on to the buttons.
  function scroll(e: KeyboardEvent & { currentTarget: HTMLElement }) {
    const box = e.currentTarget
    const down = e.key === 'ArrowDown'
    const left = down ? box.scrollHeight - box.clientHeight - box.scrollTop : e.key === 'ArrowUp' ? box.scrollTop : 0
    if (left < 1) return
    e.preventDefault()
    e.stopPropagation()
    box.scrollBy({ top: (down ? SCROLL : -SCROLL) * box.clientHeight, behavior: 'smooth' })
  }
</script>

<div
  data-modal
  role="dialog"
  aria-modal="true"
  aria-labelledby="update-title"
  class="fixed inset-0 z-20 flex items-center justify-center p-(--gutter)"
  transition:fade={{ duration: FADE.quick }}
>
  <button tabindex="-1" class="absolute inset-0 cursor-default bg-black/70" aria-hidden="true" onclick={close}></button>
  <div class="relative flex max-h-full w-full max-w-xl flex-col gap-4 rounded-3xl border border-white/10 bg-base-200 p-6">
    <h2 id="update-title" class="text-xl font-bold">{t('Version {version} is available', { version: update.version })}</h2>
    {#if update.notes.length}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        id="update-notes"
        tabindex="0"
        role="document"
        aria-label={t("What's new")}
        class="scroller -mx-3 flex max-h-[50vh] flex-col gap-4 rounded-2xl px-3 py-2 outline-none focus-visible:bg-white/5"
        onkeydown={scroll}
      >
        {#each update.notes as { title, lines }, i (i)}
          <section class="flex flex-col gap-1.5">
            {#if title}<h3 class="font-semibold">{t(title)}</h3>{/if}
            {#each lines as { text, item }, j (j)}
              <p class="text-white/75 {item ? "relative pl-4 before:absolute before:left-0 before:content-['•']" : ''}">{text}</p>
            {/each}
          </section>
        {/each}
      </div>
    {/if}
    {#if platform.selfUpdate}<UpdateStatus />{/if}
    <div class="flex justify-end gap-2">
      <button id="update-ignore" class="pill h-11! px-4!" onclick={close}><X class="size-4" />{t('Ignore')}</button>
      {#if platform.selfUpdate}
        <UpdateButton id="update-install" />
      {:else}
        <button id="update-see" data-first class="pill h-11! bg-white/20 px-4!" onclick={open}
          >{t('See the update')}<ArrowRight class="size-4" /></button
        >
      {/if}
    </div>
  </div>
</div>
