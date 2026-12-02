/**
 * Prerenderer
 * ---------------------------------------------------------------
 * Writes a real HTML file for every route in the sitemap: the page's
 * markup, its own <title> and description, a canonical URL, Open
 * Graph and Twitter tags, and its structured data.
 *
 * Why it matters: without this every one of the ~100 URLs served the
 * same shell, the same title and no body text. Google can execute
 * JavaScript, but it defers it; every other crawler and every link
 * preview saw one generic page repeated a hundred times, which also
 * reads as duplicate content.
 *
 * The metadata is not restated here. Each page already declares it
 * through `useSeo()`, and src/utils/seo.js hands those exact options
 * over during the server render, so the static tags and the runtime
 * tags cannot drift apart.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const templatePath = resolve(dist, 'index.html')
const serverEntry = resolve(root, 'dist-ssr/entry-server.js')

for (const [label, path] of [['dist/index.html', templatePath], ['the server build', serverEntry]]) {
  if (!existsSync(path)) {
    console.error(`prerender: ${label} is missing — run the client and SSR builds first.`)
    process.exit(1)
  }
}

const { render } = await import(pathToFileURL(serverEntry).href)
const { brand } = await import(pathToFileURL(resolve(root, 'src/config/brand.js')).href)

const template = readFileSync(templatePath, 'utf8')
const origin = brand.siteUrl.replace(/\/$/, '')

/* The sitemap is the list of pages worth serving statically, and it is
   generated from the same data the router reads. */
const sitemap = readFileSync(resolve(dist, 'sitemap.xml'), 'utf8')
const sitemapRoutes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => new URL(m[1]).pathname)
  .map((p) => (p.endsWith('/') && p !== '/' ? p.slice(0, -1) : p))

/* The legal pages are deliberately kept out of the sitemap until they
   have been reviewed, but they are linked from the footer of every
   page — so they still need a real file, or the host answers 404 on a
   link that appears site-wide. They carry their own noindex. */
const { legalNav } = await import(pathToFileURL(resolve(root, 'src/data/navigation.js')).href)
const extraRoutes = legalNav.map((l) => l.to)

const routes = [...new Set([...sitemapRoutes, ...extraRoutes])]

const escapeAttr = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Mirrors the tags useSeo() writes at runtime. They carry
    data-managed="seo" so the hook adopts them on hydration rather than
    appending a second copy — two canonicals is worse than none. */
function headFor(seo) {
  if (!seo) return null
  const fullTitle = seo.title ? `${seo.title} — ${brand.name}` : brand.name
  const canonical = seo.path ? `${origin}${seo.path}` : origin
  const image = seo.image || `${origin}/og-image.jpg`
  const tags = [
    `<link rel="canonical" data-managed="seo" href="${escapeAttr(canonical)}" />`,
    `<meta name="robots" content="${seo.noIndex ? 'noindex, nofollow' : 'index, follow'}" />`,
    `<meta property="og:title" content="${escapeAttr(fullTitle)}" />`,
    `<meta property="og:description" content="${escapeAttr(seo.description || '')}" />`,
    `<meta property="og:url" content="${escapeAttr(canonical)}" />`,
    `<meta property="og:type" content="${escapeAttr(seo.type || 'website')}" />`,
    `<meta property="og:site_name" content="${escapeAttr(brand.name)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeAttr(fullTitle)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(seo.description || '')}" />`,
    `<meta name="twitter:image" content="${escapeAttr(image)}" />`,
  ]
  const blocks = seo.jsonLd ? (Array.isArray(seo.jsonLd) ? seo.jsonLd : [seo.jsonLd]) : []
  for (const block of blocks) {
    /* `</script>` inside JSON would close the tag early. */
    const json = JSON.stringify(block).replace(/<\//g, '<\\/')
    tags.push(`<script type="application/ld+json" data-managed="seo">${json}</script>`)
  }
  return { fullTitle, description: seo.description || '', tags }
}

let written = 0
let failed = 0
const noSeo = []

for (const route of routes) {
  let result
  try {
    result = await render(route)
  } catch (error) {
    failed += 1
    console.error(`prerender: ${route} failed — ${error.message}`)
    continue
  }

  const head = headFor(result.seo)
  if (!head) noSeo.push(route)

  let html = template.replace('<div id="root"></div>', `<div id="root">${result.html}</div>`)

  if (head) {
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(head.fullTitle)}</title>`)
      .replace(
        /<meta\s+name="description"[\s\S]*?\/>/,
        `<meta name="description" content="${escapeAttr(head.description)}" />`,
      )
      /* The template carries a default social card; the per-page ones replace it. */
      .replace(/\s*<meta property="og:image"[^>]*\/>/, '')
      .replace(/\s*<meta name="twitter:image"[^>]*\/>/, '')
      .replace(/\s*<meta name="twitter:card"[^>]*\/>/, '')
      .replace('</head>', `  ${head.tags.join('\n    ')}\n  </head>`)
  }

  const dir = route === '/' ? dist : resolve(dist, route.replace(/^\//, ''))
  if (!dir.startsWith(dist)) continue
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, 'index.html'), html, 'utf8')
  written += 1
}

console.log(`prerender: wrote ${written} page(s) with their own markup and metadata (${extraRoutes.length} not in the sitemap, by design)`)
if (noSeo.length) console.log(`  ${noSeo.length} page(s) declared no SEO metadata: ${noSeo.join(', ')}`)
if (failed) {
  console.error(`prerender: ${failed} route(s) failed`)
  process.exit(1)
}
