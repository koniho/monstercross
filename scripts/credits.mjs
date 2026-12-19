import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const destination = process.argv[2]
const packages = ['three', '@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/bangers']
if (destination === 'dist-native')
  packages.push('@capacitor/core', '@capacitor/ios', '@capacitor/android', '@capacitor/app')
const licenses = packages.map((name) => name + '\n\n' + readFileSync(join('node_modules', name, 'LICENSE'), 'utf8'))
writeFileSync(
  join(destination, 'THIRD-PARTY.txt'),
  [readFileSync('src/audio/CREDITS.md', 'utf8'), ...licenses].join('\n\n'),
)
