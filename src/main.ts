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
document.documentElement.classList.toggle('fades', !platform.pageTransitions)
document.documentElement.classList.toggle('couch', platform.couch)

mount(App, { target: document.getElementById('app')! })
