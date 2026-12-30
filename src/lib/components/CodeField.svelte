<script lang="ts">
  // The code of a TV, one box per character. A single field below them keeps the keyboard, the deletion and the pasting ordinary.
  const LENGTH = 6
  let { label, wrong = false, oncode }: { label: string; wrong?: boolean; oncode: (code: string) => void } = $props()
  let code = $state('')

  function type(e: Event & { currentTarget: HTMLInputElement }) {
    // The TV only uses hexadecimal digits.
    code = e.currentTarget.value
      .toUpperCase()
      .replace(/[^0-9A-F]/g, '')
      .slice(0, LENGTH)
    e.currentTarget.value = code
    if (code.length === LENGTH) oncode(code)
  }
</script>

<div class="group relative w-full max-w-72">
  <div class="flex gap-2" aria-hidden="true">
    {#each { length: LENGTH }, i (i)}
      <span
        class="grid h-13 flex-1 place-items-center rounded-xl border-2 bg-white/8 text-2xl font-bold tabular-nums {i === code.length
          ? 'border-white/20 group-focus-within:border-white'
          : wrong && !code
            ? 'border-error/60'
            : 'border-white/20'}">{code[i] ?? ''}</span
      >
    {/each}
  </div>
  <!-- svelte-ignore a11y_autofocus -->
  <input
    id="cast-code"
    class="absolute inset-0 size-full cursor-text opacity-0"
    aria-label={label}
    aria-invalid={wrong}
    autocomplete="off"
    autocapitalize="characters"
    spellcheck="false"
    enterkeyhint="done"
    autofocus
    oninput={type}
  />
</div>
