<script lang="ts">
  // Without a title bar, the whole top of the window that is not a button behaves like one.
  import { platform, windowAction } from '$lib/platform'

  const HEIGHT = 56
  const THRESHOLD = 6 // px before a press becomes a drag: moving right away would swallow the double click
  let pressed: { x: number; y: number } | undefined
  // Whether the last two presses were on the bar: a tab that opens hides behind its transition when the second one comes.
  let presses = [false, false]

  const onBar = (e: MouseEvent) =>
    platform.titleBar &&
    e.clientY < HEIGHT &&
    !(e.target as Element).closest('input, a, [role], .surface, .frosted, button:not([data-surface])')

  function press(e: PointerEvent) {
    presses = [presses[1], onBar(e)]
    pressed = e.button === 0 && onBar(e) ? { x: e.clientX, y: e.clientY } : undefined
  }
  function move(e: PointerEvent) {
    if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < THRESHOLD) return
    pressed = undefined
    windowAction('drag')
  }
  // What is below the bar must not react: in the player, a click would pause and a double click would go full screen.
  function click(e: MouseEvent) {
    if (!onBar(e)) return
    e.stopPropagation()
    if (e.type === 'dblclick' && presses.every(Boolean)) windowAction('titlebar')
  }
</script>

<svelte:window
  onpointerdown={press}
  onpointermove={move}
  onpointerup={() => (pressed = undefined)}
  onclickcapture={click}
  ondblclickcapture={click}
  ondragstart={(e) => e.preventDefault()}
/>
