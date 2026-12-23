<script lang="ts">
  // What a source says about its languages: dubbed, subtitled, or languages without telling which.
  import { voices } from '$lib/player/streams'
  import { t } from '$lib/i18n'
  import { app } from '$lib/state/app.svelte'
  import type { Stream } from '$lib/types'
  let { stream }: { stream: Stream } = $props()

  const SHOWN = 3
  const info = $derived(voices(stream))
  // The viewer's languages first.
  function codes(languages: string[], mine: string[]) {
    const sorted = [...mine.filter((l) => languages.includes(l)), ...languages.filter((l) => !mine.includes(l))].map((l) => l.toUpperCase())
    return sorted.slice(0, SHOWN).join(' ') + (sorted.length > SHOWN ? ` +${sorted.length - SHOWN}` : '')
  }
  const audio = $derived(codes(info.audio, app.prefs.audio))
  const subs = $derived(codes(info.subs, app.prefs.subs))
  const badges = $derived([
    info.dubbed && {
      text: `${info.multi ? 'MULTI' : info.dual ? 'DUAL' : 'DUB'} ${audio}`,
      title: t('Dubbed'),
      look: 'border-sky-400/40 bg-sky-400/15 text-sky-200',
    },
    !info.dubbed &&
      audio && { text: audio, title: t('Announced languages, audio or subtitles'), look: 'border-white/20 bg-white/10 text-white' },
    (info.multiSubs || subs) && {
      text: `SUB ${subs || 'MULTI'}`,
      title: t('Subtitled'),
      look: 'border-amber-400/40 bg-amber-400/15 text-amber-200',
    },
  ])
</script>

{#each badges as badge, i (i)}
  {#if badge}<span class="badge badge-sm shrink-0 font-semibold {badge.look}" title={badge.title}>{badge.text}</span>{/if}
{/each}
