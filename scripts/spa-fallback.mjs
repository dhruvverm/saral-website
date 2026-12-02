/**
 * Static-host fallback
 * ---------------------------------------------------------------
 * Every route in the sitemap is written as a real page by
 * scripts/prerender.mjs, so this no longer copies the shell around.
 * What is still needed:
 *
 *   404.html    GitHub Pages serves it for anything unmatched — a
 *               mistyped URL then lands on the app's own 404 page
 *               rather than GitHub's.
 *   .nojekyll   stops Pages running the output through Jekyll, which
 *               drops files and folders whose names begin with `_`.
 */

import { copyFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const index = resolve(dist, 'index.html')

if (!existsSync(index)) {
  console.error('spa-fallback: dist/index.html is missing — run the build first.')
  process.exit(1)
}

copyFileSync(index, resolve(dist, '404.html'))
writeFileSync(resolve(dist, '.nojekyll'), '')
console.log('spa-fallback: wrote dist/404.html and dist/.nojekyll')
