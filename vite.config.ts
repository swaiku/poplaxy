import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { about } from './about.plugin.ts'

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), svelte({ configFile: false }), about()],
  resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
  // Lowest versions Tailwind 4 accepts. Safari stands for WebKitGTK, which still needs some prefixes (user-select).
  build: {
    target: ['chrome111', 'safari16.4'],
    chunkSizeWarningLimit: 600, // kB: hls.js alone is 580, and only loaded for an HLS source in a browser
  },
})
