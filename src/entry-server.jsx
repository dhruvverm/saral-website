/**
 * Prerender entry
 * ---------------------------------------------------------------
 * Used only by `npm run build`. Renders a route to HTML in Node so
 * every page ships real markup and real metadata instead of an empty
 * shell that only becomes a page once JavaScript has run.
 *
 * `renderToPipeableStream` with `onAllReady` is what makes the
 * code-split routes work: it waits for every lazy page to resolve
 * before producing output, which `renderToString` cannot do.
 */

import { Writable } from 'node:stream'
import { renderToPipeableStream } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import App from './App'
import { beginSeoCollection, takeSeoCollection } from './utils/seo'

export async function render(path) {
  beginSeoCollection()

  const html = await new Promise((resolve, reject) => {
    let out = ''
    const sink = new Writable({
      write(chunk, _enc, cb) {
        out += chunk
        cb()
      },
    })
    sink.on('finish', () => resolve(out))

    const { pipe, abort } = renderToPipeableStream(
      <StaticRouter location={path}>
        <App />
      </StaticRouter>,
      {
        onAllReady() {
          pipe(sink)
        },
        onError(error) {
          reject(error)
        },
      },
    )

    setTimeout(() => {
      abort()
      reject(new Error(`Timed out rendering ${path}`))
    }, 20000)
  })

  return { html, ...takeSeoCollection() }
}
