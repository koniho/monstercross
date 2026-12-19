import { defineConfig } from 'vite'

// The single entry includes 7 MB of base64 music and crowd recordings.
export default defineConfig(({ mode }) => ({
  // Share one build between the local preview and /monstercross/ on Pages.
  base: './',
  // In the app both thumbs can land on separate controls. Fix the WebView
  // scale before it sees the first gesture. Keep normal zoom on the website.
  plugins: [
    mode === 'native' && {
      name: 'native-game-viewport',
      transformIndexHtml(html) {
        return html.replace(
          'initial-scale=1,',
          'initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no,',
        )
      },
    },
  ],
  build: { chunkSizeWarningLimit: 8500 },
}))
