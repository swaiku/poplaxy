import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { about } from './about.plugin'

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), svelte(), about()],
  resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
  // Lowest versions Tailwind 4 accepts. Safari stands for WebKitGTK, which still needs some prefixes (user-select).
  build: { target: ['chrome111', 'safari16.4'] },
})
