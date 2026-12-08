// Real Edge + real isolated API/SQL fixture. Invoked by DistributorOrderSqlTests with SAW_TEST_BROWSER=1.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const api = new URL(process.env.SAW_TEST_API_URL || '')
assert.equal(api.hostname, '127.0.0.1', 'Only the isolated loopback API is supported')
const batchCode = process.env.SAW_TEST_BATCH_CODE
assert.ok(batchCode && process.env.SAW_TEST_TOKEN)
const temp = await mkdtemp(path.join(tmpdir(), 'saw-distributor-browser-'))
const vite = await createServer({ define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  server: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: api.origin, changeOrigin: true } } } })
let edge, socket
try {
  await vite.listen()
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
  const listener = net.createServer()
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve))
  const debugPort = listener.address().port
  await new Promise(resolve => listener.close(resolve))
  edge = spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' })
  let version
  for (let i = 0; i < 100; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json(); break } catch { await delay(100) }
  }
  assert.ok(version, 'Edge failed to start')
  socket = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let nextId = 0
  const pending = new Map(), handlers = new Map()
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId; pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const task = pending.get(message.id); pending.delete(message.id)
      if (message.error) task?.reject(new Error(message.error.message)); else task?.resolve(message.result)
    } else handlers.get(message.method)?.(message.params)
  }
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  const page = (method, params) => call(method, params, sessionId)
  const evaluate = async expression => {
    const result = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  const until = async (test, name) => {
    for (let i = 0; i < 350; i++) { if (await test()) return; await delay(100) }
    throw new Error(`Timed out: ${name}; view=${(await evaluate("document.body.innerText")).slice(0,2500)}`)
  }
  const text = () => evaluate('document.body.innerText')
  const navigate = route => page('Page.navigate', { url: origin + route })
  const click = async label => {
    const target = `[...document.querySelectorAll('button,a')].findLast(e=>e.textContent.trim()===${JSON.stringify(label)}&&!e.disabled&&e.getClientRects().length>0)`
    await until(() => evaluate(`!!(${target})`), `enabled action: ${label}`)
    await evaluate(`(${target}).click()`)
  }
  const setValue = (selector, value) => until(() => evaluate(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); if (!e) return false; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(String(value))}); e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true})); return true; })()`), `input available: ${selector}`)
  await page('Page.enable'); await page('Runtime.enable')
  handlers.set('Fetch.requestPaused', async event => {
    await page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'image/png' }], body: process.env.SAW_TEST_QR_IMAGE })
  })
  await page('Fetch.enable', { patterns: [{ urlPattern: 'https://assets.test.invalid/distributor-qr.png' }] })
  const errors = []
  handlers.set('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.text))
  await page('Emulation.setDeviceMetricsOverride', { width: 1365, height: 900, deviceScaleFactor: 1, mobile: false })
  await navigate('/distributor/catalog')
  await until(() => evaluate('location.pathname === "/login"'), 'guest protection')
  const session = { user: { id: 1, name: 'Distributor test', email: 'distributor@test.invalid', role: 'DISTRIBUTOR' }, accessToken: process.env.SAW_TEST_TOKEN,
    refreshToken: 'isolated-unused', expiresAt: new Date(Date.now() + 3600000).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 7200000).toISOString() }
  await evaluate(`localStorage.setItem('saw.auth-session', ${JSON.stringify(JSON.stringify(session))})`)
  await navigate('/distributor/catalog')
  await until(() => evaluate(`!!document.querySelector('#dist-market-search')`), 'catalog')
  await setValue('#dist-market-search', batchCode)
  await click('Tìm kiếm')
  await until(async () => (await text()).includes(batchCode) && (await text()).includes('Chọn mua lô'), 'filtered weight offer')
  assert.ok((await text()).includes('1.500.000'))
  assert.equal(await evaluate('document.querySelectorAll("input[type=number]").length'), 0)
  await click('Chi tiết')
  await until(async () => (await text()).includes('Quy cách và điều kiện bảo quản'), 'lot detail')
  const lotDetailPath = await evaluate('location.pathname')
  assert.ok((await text()).includes('Kiểm định chất lượng'))
  assert.ok((await text()).includes('Tiêu chuẩn kiểm định áp dụng'))
  assert.ok((await text()).includes('Phiên bản'), 'actual QC standard version is displayed')
  assert.ok((await text()).includes('1.500.000'))
  await until(() => evaluate(`(() => { const qr = document.querySelector('section[aria-label="Mã QR truy xuất lô hàng"] img'); return qr?.complete && qr.naturalWidth > 0 })()`), 'existing QR image rendered')
  assert.equal(await evaluate(`document.querySelector('section[aria-label="Mã QR truy xuất lô hàng"] a').href`), process.env.SAW_TEST_TRACEABILITY_URL)
  assert.ok((await text()).includes('Mở truy xuất'))
  assert.ok((await text()).includes('Tải PNG'))
  await click('Thêm khối lượng vào giỏ')
  await until(() => evaluate(`!!document.querySelector('aside[aria-label="Giỏ lô hàng đã chọn"]')`), 'selection survives detail navigation')
  await click('Xem giỏ lô →')
  await until(async () => (await text()).includes('Tóm tắt đơn hàng'), 'selected kg cart')
  await click('Tiến hành đặt hàng')
  await until(() => evaluate('location.pathname === "/distributor/orders/new" && !!document.querySelector("textarea")'), 'checkout')
  assert.ok((await text()).includes('1 lô'))
  assert.equal(await evaluate('document.querySelector("input[type=date]").required'), false)
  assert.equal(await evaluate('document.querySelector("input[type=date]").value'), '', 'requested receipt date starts empty')
  await setValue('textarea', '10 Đà Nẵng')
  await setValue('input[type=tel]', '090abc12x')
  assert.equal(await evaluate('document.querySelector("input[type=tel]").value'), '09012', 'letters are removed')
  await setValue('input[type=tel]', '090123456')
  assert.equal(await evaluate('document.querySelector("input[type=tel]").checkValidity()'), false, 'nine digits are rejected')
  await click('Gửi đơn chờ duyệt')
  assert.equal(await evaluate('location.pathname'), '/distributor/orders/new', 'short phone cannot submit')
  await setValue('input[type=tel]', '0901234567')
  await evaluate('document.querySelector("input[type=checkbox]").click()')
  await click('Gửi đơn chờ duyệt')
  await until(async () => (await text()).includes('Đã gửi đơn mua theo kg') && (await text()).includes('Hủy đơn hàng'), 'submitted pending')
  assert.ok((await text()).includes('Không yêu cầu ngày cụ thể'), 'order submitted without requested receipt date')
  const detailPath = await evaluate('location.pathname')
  assert.ok(/PO-\d{8}-\d{2,}/.test(await text()), 'daily readable order number')
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent === 'Xác nhận đã nhận hàng')`), false)
  await navigate('/distributor/overview')
  await until(() => evaluate(`document.querySelector('section[aria-label="Thống kê mua hàng"]')?.getAttribute('aria-busy')==='false'`), 'dashboard loaded')
  const cardValue = label => evaluate(`[...document.querySelectorAll('.dist-overview-row')].find(e=>e.querySelector('dt')?.textContent===${JSON.stringify(label)})?.querySelector('strong').textContent`)
  await until(async()=>await cardValue('Chờ duyệt')==='1','pending dashboard count')
  assert.equal(await cardValue('Thành công'), '0')
  // The current overview has a read-only summary. Exercise filtering using the actual order-list tab.
  await click('Đơn hàng của tôi');await until(()=>evaluate(`!!document.querySelector('[role=tablist][aria-label="Lọc nhanh đơn hàng"]')`),'own order list')
  await click('Chờ duyệt')
  await until(() => evaluate('location.search === "?status=PENDING" && !!document.querySelector("select")'), 'dashboard filter link')
  assert.equal(await evaluate('document.querySelector("select").value'), 'PENDING')
  await click('Đơn hàng của tôi')
  await until(async () => (await text()).includes('Xem chi tiết đơn'), 'own list')
  await click('Xem chi tiết đơn →')
  await until(() => evaluate(`location.pathname === ${JSON.stringify(detailPath)} && [...document.querySelectorAll('button')].some(b=>b.textContent==='Hủy đơn hàng')`), 'own detail')
  await click('Hủy đơn hàng')
  await until(() => evaluate(`!!document.querySelector('[role="dialog"][aria-label="Xác nhận hủy đơn hàng?"]')`), 'cancel confirmation dialog')
  assert.equal(await evaluate('!!document.querySelector("[role=dialog] textarea")'), false, 'cancellation needs no reason')
  await click('Xác nhận')
  await until(async () => (await text()).includes('Đã hủy đơn hàng.') && !(await evaluate('!!document.querySelector("[role=dialog]")')), 'cancelled')
  await navigate(detailPath)
  await until(async () => (await text()).includes('Đã hủy'), 'cancel persisted')
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent==='Hủy đơn hàng')`), false)
  await click(batchCode)
  await until(async () => (await text()).includes('Quy cách và điều kiện bảo quản'), 'order line opens lot detail')
  assert.equal(await evaluate('location.pathname'), lotDetailPath)
  await page('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true })
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'mobile detail overflow')
  await navigate('/distributor/overview')
  await until(async () => await cardValue('Đã hủy')==='1', 'dashboard after cancellation')
  assert.equal(await cardValue('Chờ duyệt'), '0')
  assert.ok((await evaluate(`document.querySelector('.dist-overview-spend strong').textContent`)).startsWith('0'))
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'mobile dashboard overflow')
  await navigate('/distributor/catalog')
  await until(() => evaluate(`!!document.querySelector('#dist-market-search')`), 'mobile catalog')
  await setValue('#dist-market-search', 'NO-SUCH-LOT')
  await click('Tìm kiếm')
  await until(async () => (await text()).includes('Chưa có lô hàng đang bán'), 'empty state')
  handlers.set('Fetch.requestPaused', e => { void page('Fetch.failRequest', { requestId: e.requestId, errorReason: 'InternetDisconnected' }) })
  await page('Fetch.enable', { patterns: [{ urlPattern: '*api/distributor/orders/catalog*' }] })
  await click('Tìm kiếm')
  await until(() => evaluate('!!document.querySelector("[role=alert]")'), 'network error state')
  await page('Fetch.disable')
  await click('Thử lại')
  await until(async () => !(await evaluate('!!document.querySelector("[role=alert]")')) && (await text()).includes('Chưa có lô hàng đang bán'), 'retry')
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'mobile catalog overflow')
  session.user.role = 'SUPPLIER'
  await evaluate(`localStorage.setItem('saw.auth-session', ${JSON.stringify(JSON.stringify(session))})`)
  await navigate('/distributor/catalog')
  await until(() => evaluate('location.pathname === "/403"'), 'role protection')
  assert.deepEqual(errors, [])
  console.log('PASS: weight catalog -> checkout -> create -> own list/detail -> cancel; persisted state, mobile, empty/error/retry, guest/role guards.')
  await call('Browser.close')
} finally {
  socket?.close(); edge?.kill(); await vite.close()
  const resolved = path.resolve(temp)
  if (path.dirname(resolved) === path.resolve(tmpdir()) && path.basename(resolved).startsWith('saw-distributor-browser-'))
    await rm(resolved, { recursive: true, force: true, maxRetries: 15, retryDelay: 300 })
}
