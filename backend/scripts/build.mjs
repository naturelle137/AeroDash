import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
// The workspace schema package ships TypeScript source, so it is bundled; registry packages stay external.
const external = Object.keys(dependencies).filter((name) => !name.startsWith('@aerodash/'))

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external,
})
