// Local course demo. Uses only Node's standard library and serves the production build.
import { createServer } from 'node:http'
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { execFile } from 'node:child_process'
import process from 'node:process'
import console from 'node:console'
import { pipeline } from 'node:stream'

const build = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
}

function filesIn(dir, prefix = '', files = new Map()) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name)
    const url = prefix + '/' + item.name
    if (item.isDirectory()) filesIn(path, url, files)
    else if (item.isFile())
      files.set(url, {
        path,
        size: statSync(path).size,
        type: mime[extname(path)] ?? 'application/octet-stream',
      })
  }
  return files
}

// Audio elements may request the tail first to read track metadata, or seek mid-track.
function byteRange(range, size) {
  const pair = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!pair || (!pair[1] && !pair[2])) return null
  const start = pair[1] ? Number(pair[1]) : Math.max(0, size - Number(pair[2]))
  const end = pair[1] && pair[2] ? Math.min(size - 1, Number(pair[2])) : size - 1
  return start <= end && start < size ? { start, end } : null
}

export function createPreview(dir = build) {
  const files = filesIn(dir)
  const index = files.get('/index.html')
  if (!index) throw new Error('Missing dist/index.html. Run npm run build first.')
  return createServer((req, res) => {
    const end = (code, headers = {}) => res.writeHead(code, headers).end()
    if (req.method !== 'GET' && req.method !== 'HEAD') return end(405, { Allow: 'GET, HEAD' })
    let url
    try {
      url = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    } catch {
      return end(400)
    }
    const navigate = url === '/' || req.headers.accept?.includes('text/html')
    const file = files.get(url) ?? (navigate ? index : null)
    if (!file) return end(404)
    const headers = {
      'Content-Type': file.type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
      'Content-Length': file.size,
    }
    const range = req.headers.range
    const slice = range ? byteRange(range, file.size) : undefined
    if (slice === null) return end(416, { 'Content-Range': 'bytes */' + file.size })
    if (slice) {
      headers['Content-Range'] = 'bytes ' + slice.start + '-' + slice.end + '/' + file.size
      headers['Content-Length'] = slice.end - slice.start + 1
    }
    res.writeHead(slice ? 206 : 200, headers)
    if (req.method === 'HEAD') return res.end()
    pipeline(createReadStream(file.path, slice), res, () => {
      /* A player can stop or seek at any point. */
    })
  })
}

function launch() {
  const port = Number(process.env.SOUNDSCAPE_PORT || 4196)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid SOUNDSCAPE_PORT.')
  const host = '127.0.0.1'
  const url = 'http://' + host + ':' + port + '/'
  function show() {
    console.log('SoundScape  ' + url)
    if (process.argv.includes('--open') && process.platform === 'win32') {
      execFile(
        'rundll32.exe',
        ['url.dll,FileProtocolHandler', url],
        { windowsHide: true },
        (error) => {
          if (error) console.warn('Please open the address above in your browser.')
        },
      )
    }
  }
  const server = createPreview()
  server.on('error', async (error) => {
    if (error.code === 'EADDRINUSE') {
      // A second double-click reuses this exact build and its browser storage.
      try {
        const response = await globalThis.fetch(url, {
          redirect: 'error',
          signal: globalThis.AbortSignal.timeout(2000),
        })
        if (
          response.ok &&
          (await response.text()) === readFileSync(join(build, 'index.html'), 'utf8')
        ) {
          show()
          return
        }
      } catch {
        /* Show the busy-port instruction below. */
      }
      console.error(
        'Port ' +
          port +
          ' is busy. Close the other preview or set SOUNDSCAPE_PORT to an available port.',
      )
    } else console.error(error.message)
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    show()
    console.log('Keep this window open. Press Ctrl+C to stop.')
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) launch()
