import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPreview } from '../tools/serve-local.mjs'

let server, base, folder
const demo = '<html>SoundScape</html>'
const audio = '0123456789'
before(async () => {
  folder = mkdtempSync(join(tmpdir(), 'soundscape-preview-'))
  writeFileSync(join(folder, 'index.html'), demo)
  writeFileSync(join(folder, 'demo.m4a'), audio)
  server = createPreview(folder)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve))
  if (folder) {
    unlinkSync(join(folder, 'demo.m4a'))
    unlinkSync(join(folder, 'index.html'))
    rmdirSync(folder)
  }
})
test('本机演示启动页与工作台、专注和统计的直达链接可刷新，缺失音轨保持 404', async () => {
  for (const path of ['/', '/studio/quiet-forest?work=demo', '/focus', '/analytics']) {
    const res = await globalThis.fetch(base + path, { headers: { Accept: 'text/html' } })
    assert.equal(res.status, 200)
    assert.equal(await res.text(), demo)
  }
  const missing = await globalThis.fetch(base + '/missing.mp3')
  assert.equal(missing.status, 404)
})
test('本机音轨可读取元数据、分段播放、定位与读取尾部，超出范围返回 416', async () => {
  const url = base + '/demo.m4a'
  const head = await globalThis.fetch(url, { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), '10')
  assert.equal(head.headers.get('content-type'), 'audio/mp4')
  assert.equal(await head.text(), '')
  for (const [range, contentRange, body] of [
    ['2-5', '2-5', '2345'],
    ['6-', '6-9', '6789'],
    ['-3', '7-9', '789'],
    ['7-20', '7-9', '789'],
  ]) {
    const res = await globalThis.fetch(url, { headers: { Range: 'bytes=' + range } })
    assert.equal(res.status, 206)
    assert.equal(res.headers.get('content-range'), 'bytes ' + contentRange + '/10')
    assert.equal(await res.text(), body)
  }
  const out = await globalThis.fetch(url, { headers: { Range: 'bytes=15-' } })
  assert.equal(out.status, 416)
  assert.equal(out.headers.get('content-range'), 'bytes */10')
})
