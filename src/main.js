import '@fontsource-variable/inter/wght.css'
import '@fontsource/anton/latin-400.css'
import './app.css'
import { mount } from 'svelte'
import App from './App.svelte'

// Posé avant le premier affichage : règle la taille du texte et coupe les flous (app.css).
document.documentElement.classList.toggle('tv', !!window.android)

mount(App, { target: document.getElementById('app') })
