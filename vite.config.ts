import { defineConfig } from 'vite'

// The single entry includes 7 MB of base64 music and crowd recordings.
export default defineConfig({
  // Share one build between the local preview and /monstercross/ on Pages.
  base: './',
  build: { chunkSizeWarningLimit: 8500 },
})
