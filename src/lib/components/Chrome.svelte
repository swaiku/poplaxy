<script lang="ts">
  import { windowAction } from '$lib/platform'
  // Without a title bar, the whole top of the window that is not a button moves it.
  const bare = (e: MouseEvent) => e.clientY < 56 && !(e.target as Element).closest('input, [role], nav, button:not([data-surface])')
  const drag = (e: PointerEvent) => bare(e) && e.button === 0 && e.detail < 2 && windowAction('drag')
  const maximize = (e: MouseEvent) => bare(e) && windowAction('maximize')
</script>

<svelte:window onpointerdown={drag} ondblclickcapture={maximize} />
