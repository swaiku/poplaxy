<script module lang="ts">
  import {
    Bird,
    Bot,
    Cat,
    Crown,
    Dog,
    Fish,
    Flower,
    Gamepad2,
    Ghost,
    Moon,
    Panda,
    Popcorn,
    Rabbit,
    Rocket,
    Snail,
    Squirrel,
    Turtle,
  } from '@lucide/svelte'

  const ICONS: Record<string, typeof Cat> = {
    ...{ cat: Cat, dog: Dog, rabbit: Rabbit, panda: Panda, squirrel: Squirrel, bird: Bird, fish: Fish, turtle: Turtle, snail: Snail },
    ...{ ghost: Ghost, bot: Bot, rocket: Rocket, gamepad: Gamepad2, popcorn: Popcorn, crown: Crown, flower: Flower, moon: Moon },
  }
  /** Drawings to choose from; '' for the first letter of the name. */
  export const DRAWINGS = ['', ...Object.keys(ICONS)]
</script>

<script lang="ts">
  import type { Profile } from '$lib/types'
  let { profile, class: size = 'size-7 text-sm' }: { profile: Profile; class?: string } = $props()
  const Icon = $derived(ICONS[profile.icon ?? ''])
</script>

<span class="grid shrink-0 place-items-center rounded-full font-bold text-white {size}" style:background={profile.color} aria-hidden="true"
  >{#if Icon}<Icon class="size-3/5" />{:else}{[...profile.name][0]?.toUpperCase()}{/if}</span
>
