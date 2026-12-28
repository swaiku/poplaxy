import { platform } from '$lib/platform'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/anton/latin-400.css'
import './app.css'
import { mount } from 'svelte'
import { locale } from '$lib/i18n'
import App from './App.svelte'

document.documentElement.lang = locale
// Set before the first paint: it drives the text size (app.css).
document.documentElement.classList.toggle('tv', platform.slow)
document.documentElement.classList.toggle('touch', platform.touch)
document.documentElement.classList.toggle('mouse', platform.touch) // no frame around the selection until a key is pressed
// Too wide for the small window, the page would be scaled down there, and come back at the wrong size.
if (platform.touch) document.querySelector<HTMLMetaElement>('meta[name=viewport]')!.content += ', minimum-scale=1, maximum-scale=1'
document.documentElement.classList.toggle('fades', !platform.pageTransitions)
document.documentElement.classList.toggle('couch', platform.couch)

mount(App, { target: document.getElementById('app')! })
