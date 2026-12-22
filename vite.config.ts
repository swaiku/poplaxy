import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { media } from './server/media.ts'

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), svelte(), media()],
  resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
  build: { target: 'chrome111' }, // lowest version Tailwind 4 accepts
})
