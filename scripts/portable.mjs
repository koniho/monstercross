import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// The game entry already contains the songs and effects. Add art and
// fonts to make a double-clickable edition of the hosted build.
const read = (path) => readFileSync(join('dist', path), 'utf8')
const html = read('index.html')
const script = /<script [^>]*src="([^"]+\.js)"[^>]*><\/script>/
const style = /<link [^>]*href="([^"]+\.css)"[^>]*>/
const js = html.match(script)?.[1]
const css = html.match(style)?.[1]
if (!js || !css || html.includes('rel="modulepreload"')) {
  throw new Error('Expected a single JS and CSS entry. Check the Vite output.')
}
const inline = read(css).replace(/url\(["']?([^'")]+)\.(woff2?)["']?\)/g, (_, path, type) => {
  const font = readFileSync(join('dist', dirname(css), path + '.' + type)).toString('base64')
  return 'url("data:font/' + type + ';base64,' + font + '")'
})
const licenses = read('THIRD-PARTY.txt')
// The hosted entry resolves images and language packs relative to its own module URL.
// An absolute data URL works in the same expression in the standalone file.
const assets = join('dist', dirname(js))
let code = read(js)
for (const name of readdirSync(assets).filter((file) => /\.(webp|mp3)$/.test(file))) {
  if (!code.includes(name)) throw new Error('Missing asset reference in the entry module: ' + name)
  const data = readFileSync(join(assets, name)).toString('base64')
  const mime = name.endsWith('.mp3') ? 'audio/mpeg' : 'image/webp'
  code = code.replaceAll(name, () => 'data:' + mime + ';base64,' + data)
}
const file = html
  // Home Screen installation is for the hosted game. Keep the local file self-contained.
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '')
  // The sandboxed Mac app uses WebKit's network process. All game data
  // comes from this file, including the fetches that decode the music.
  .replace(
    '<head>',
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src data: blob:; media-src data: blob:">`,
  )
  .replace(style, () => '<style>' + inline + '</style>')
  // Insert credits before inlining the game. Its bundled documents can
  // contain a closing head tag of their own.
  .replace('</head>', () => '<script type="text/plain" id="credits">' + licenses + '</script>\n</head>')
  .replace(script, () => '<script type="module">' + code.replaceAll('</script', '<\\/script') + '</script>')
writeFileSync('dist/MonsterCross.html', file)
console.log('Portable demo written to dist/MonsterCross.html')
