// Checkout map, shared notifications and operation action UI regression.
// APIs/tiles are mocked; real goods-issue API/SQL checks run separately.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const evidence = path.resolve(process.env.SAW_TEST_EVIDENCE_DIRECTORY || path.join(tmpdir(), 'saw-checkout-ui-evidence'))
const temp = await mkdtemp(path.join(tmpdir(), 'saw-refine-ui-'))
const vite = await createServer({ define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') }, server: { host: '127.0.0.1', port: 0 } })
  const requests = [], checks = [], errors = [], tileRequests = []
let edge, socket
try {
  await mkdir(evidence, { recursive: true }); await vite.listen()
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
  const listener = net.createServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve))
  const port = listener.address().port; await new Promise(resolve => listener.close(resolve))
  edge = spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  let version
  for (let i = 0; i < 100; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break } catch { await delay(100) } }
  assert.ok(version, 'Edge started')
  socket = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let sequence = 0, bootstrap
  const pending = new Map(), handlers = new Map()
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId })) })
  socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const task = pending.get(m.id); pending.delete(m.id); if (m.error) task?.reject(new Error(m.error.message)); else task?.resolve(m.result) } else handlers.get(m.method)?.(m.params) }
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  const page = (method, params = {}) => call(method, params, sessionId)
  const evaluate = async expression => { const r = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value }
  const text = () => evaluate('document.body?.innerText ?? ""')
  const until = async (check, label) => { for (let i = 0; i < 400; i++) { if (await check()) return; await delay(100) } throw new Error(`Timeout ${label}: ${(await text()).slice(0, 2000)}`) }
  const click = async label => { await until(() => evaluate(`!![...(document.querySelector('dialog[open]') ?? document.querySelector('[role="dialog"]') ?? document).querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`), label); await evaluate(`[...(document.querySelector('dialog[open]') ?? document.querySelector('[role="dialog"]') ?? document).querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled).click()`) }
  const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`)
  const screenshot = async name => { const r = await page('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); await writeFile(path.join(evidence, name), Buffer.from(r.data, 'base64')) }
  const authenticate = async role => {
    if (bootstrap) await page('Page.removeScriptToEvaluateOnNewDocument', { identifier: bootstrap })
    const session = { user: { id: 1, name: 'Nhân viên kiểm thử', email: 'ui@test.invalid', role }, accessToken: 'ui-fixture-token', refreshToken: 'unused', expiresAt: new Date(Date.now() + 3600000).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 7200000).toISOString() }
    bootstrap = (await page('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('saw.auth-session', ${JSON.stringify(JSON.stringify(session))})` })).identifier
  }
  await page('Page.enable'); await page('Runtime.enable')
  handlers.set('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text))

  const paged = items => ({ items, totalCount: items.length, page: 1, pageSize: 20 })
  const lot = { batchId: 1, batchCode: 'LOT_TEST', productName: 'Gạo ST25', weightKg: 10, wholeLotPrice: 100000 }
  const order = { id: 20, orderCode: 'PO_TEST', distributorName: 'Nhà phân phối thử nghiệm', status: 'PENDING', stockAvailable: true, totalAmount: 100000, createdAt: new Date().toISOString(), deliveryAddress: 'Hà Nội', lines: [] }
  const issueOrder = { id: 1, orderCode: 'PO_TEST', distributorName: order.distributorName, receiverName: 'Nguyễn Văn Nhận', status: 'PICKED', allocations: [{ reservationId: 1, orderDetailId: 1, inventoryId: 1, productBatchId: 1, batchCode: 'LOT_TEST', productName: lot.productName, warehouseLocationId: 1, locationName: 'Kho A', expiryDate: null, approvedWeightKg: 10, reservedWeightKg: 10, pickedWeightKg: 10, issuedWeightKg: 0, remainingWeightKg: 10, quantityOnHandKg: 10, canIssue: true, lockReason: null }] }
  const place = { displayName: 'Hồ Gươm, Hoàn Kiếm, Hà Nội, Việt Nam', latitude: 21.03, longitude: 105.85 }
  let notification = false, approved = false, mapUnavailable = false
  handlers.set('Fetch.requestPaused', event => {
    const url = new URL(event.request.url), p = url.pathname
    if (url.hostname === 'maps.vietmap.vn') {
      if (p.endsWith('/style.json')) {
        const style = { version: 8, sources: { vietnam: { type: 'raster', tiles: ['https://maps.vietmap.vn/maps/test-tiles/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© VIETMAP' } }, layers: [{ id: 'vietnam', type: 'raster', source: 'vietnam' }] }
        void page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: Buffer.from(JSON.stringify(style)).toString('base64') }); return
      }
      tileRequests.push(url.pathname)
      void page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/png' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII=' }); return
    }
    requests.push({ path: p, method: event.request.method })
    let data = [], status = 200
    if (p === '/api/user-profiles/me') data = { isProfileComplete: true, roleCode: 'DISTRIBUTOR' }
    else if (p === '/api/maps/config') data = { provider: 'VIETMAP', enabled: true, styleUrl: 'https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=browser-fixture', message: null }
    else if (p === '/api/maps/places') data = url.searchParams.get('query') === 'Paris France' ? [] : [{ displayName: place.displayName, referenceId: 'auto:fixture' }]
    else if (p === '/api/maps/place') data = [place]
    else if (p === '/api/maps/reverse') { if (mapUnavailable) status = 503; else data = [{ ...place, displayName: 'Phố Đinh Tiên Hoàng, Hà Nội, Việt Nam' }] }
    else if (p === '/api/notifications') data = { items: [], unreadCount: 0 }
    else if (p === '/api/notifications/popup/initialize') data = { baselineIds: [] }
    else if (p === '/api/notifications/popup/poll') data = notification ? [{ id: 71, type: 'ORDER_APPROVED', title: 'Đơn PO_TEST đã được duyệt', message: 'Kho đã tiếp nhận xử lý đơn hàng.', createdAt: new Date().toISOString(), isRead: false }] : []
    else if (p === '/api/notifications/popup/acknowledge') notification = false
    else if (p === '/api/warehouse-manager/orders') data = paged(url.searchParams.get('status') === 'PENDING' && !approved ? [order] : [])
    else if (p === '/api/warehouse-manager/orders/20/approve') { approved = true; notification = true; data = { ...order, status: 'RESERVED' } }
    else if (p === '/api/warehouse-manager/orders/20') data = order
    else if (p === '/api/operation/picking-orders/1') data = { order: { ...order, id: 1, status: 'RESERVED', approvedWeightKg: 10, reservedWeightKg: 10, pickedWeightKg: 0, canPick: true }, lines: [{ id: 1, cropName: lot.productName, productName: lot.productName, requestedProductBatchId: 1, requestedBatchCode: lot.batchCode, approvedWeightKg: 10, reservedWeightKg: 10, pickedWeightKg: 0, reservations: [] }] }
    else if (p === '/api/operation/goods-issues/eligible-orders') data = paged([issueOrder])
    else if (p === '/api/operation/goods-issues/eligible-orders/1') data = issueOrder
    const body = Buffer.from(JSON.stringify(status === 503 ? { message: 'Chưa lấy được địa chỉ từ bản đồ. Vui lòng thử lại hoặc nhập địa chỉ trực tiếp.' } : { isSuccess: true, data })).toString('base64')
    void page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: status, responseHeaders: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }], body }).catch(() => {})
  })
  await page('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }, { urlPattern: 'https://maps.vietmap.vn/*' }] })
  const visit = async route => { await page('Page.navigate', { url: origin + route }); await until(() => evaluate("!!document.querySelector('h1')"), route); await delay(400) }
  await page('Emulation.setDeviceMetricsOverride', { width: 1440, height: 950, deviceScaleFactor: 1, mobile: false })
  await authenticate('DISTRIBUTOR')
  await page('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.pathname==='/distributor/orders/new')history.replaceState({usr:{lots:[${JSON.stringify(lot)}]},idx:0,key:'fixture'},'')` })
  await visit('/distributor/orders/new')
  await click('Chọn trên bản đồ')
  await until(() => evaluate("!!document.querySelector('dialog[open] .leaflet-pane')"), 'map initialized')
  await until(() => Promise.resolve(tileRequests.length > 0), 'Vietnam map tiles')
  await evaluate("for(let i=0;i<8;i++)document.querySelector('.leaflet-control-zoom-out').click()")
  await delay(500)
  await until(() => evaluate("document.querySelector('.leaflet-control-zoom-out').getAttribute('aria-disabled')==='true'"), 'zoom-out limit')
  // GL uses 512px zoom levels while Leaflet uses 256px zoom levels.
  assert.ok(tileRequests.every(tile => Number(tile.split('/')[3]) >= 6))
  await call('Browser.grantPermissions', { origin, permissions: ['geolocation'] })
  await page('Emulation.setGeolocationOverride', { latitude: 48.85, longitude: 2.35, accuracy: 10 })
  const reverseBefore = requests.filter(r => r.path === '/api/maps/reverse').length
  await click('Vị trí của tôi')
  await until(() => evaluate("document.querySelector('dialog [role=alert]')?.textContent.includes('Chỉ hỗ trợ chọn địa chỉ tại Việt Nam')"), 'foreign GPS rejected')
  assert.equal(requests.filter(r => r.path === '/api/maps/reverse').length, reverseBefore)
  await fill('input[aria-label="Tìm địa điểm giao hàng"]', 'Paris France'); await click('Tìm địa điểm')
  await until(() => evaluate("document.querySelector('dialog [role=alert]')?.textContent.includes('Không tìm thấy địa điểm tại Việt Nam')"), 'foreign address search has no choices')
  assert.equal(await evaluate("document.querySelectorAll('.saw-address-results button').length"), 0)
  checks.push('Map zoom is bounded, foreign GPS is rejected and searches show Vietnam-only results')
  await fill('input[aria-label="Tìm địa điểm giao hàng"]', 'Hồ Gươm')
  await click('Tìm địa điểm'); await click(place.displayName)
  await until(() => evaluate("document.querySelector('textarea[aria-label=\"Địa chỉ đã chọn trên bản đồ\"]').value.includes('Hồ Gươm')"), 'suggestion resolved through Place v4')
  assert.equal(await evaluate("document.querySelector('textarea[aria-label=\"Địa chỉ đã chọn trên bản đồ\"]').value"), place.displayName)
  const mapPoint = await evaluate("(()=>{const r=document.querySelector('.saw-address-canvas').getBoundingClientRect();return{x:r.x+r.width*.6,y:r.y+r.height*.4}})()")
  await page('Input.dispatchMouseEvent', { type: 'mousePressed', ...mapPoint, button: 'left', clickCount: 1 })
  await page('Input.dispatchMouseEvent', { type: 'mouseReleased', ...mapPoint, button: 'left', clickCount: 1 })
  await until(() => evaluate("document.querySelector('textarea[aria-label=\"Địa chỉ đã chọn trên bản đồ\"]').value.includes('Phố Đinh Tiên Hoàng')"), 'map click reverse lookup')
  await screenshot('address-map-desktop.png')
  await click('Dùng địa chỉ này')
  assert.equal(await evaluate("document.querySelector('#delivery-address').value"), 'Phố Đinh Tiên Hoàng, Hà Nội, Việt Nam')
  assert.equal(await evaluate("document.activeElement.textContent.includes('Chọn trên bản đồ')"), true)
  assert.equal(requests.some(r => r.path === '/api/distributor/orders' && r.method === 'POST'), false)
  checks.push('Distributor searches and clicks the map, confirms an address without submitting an order')
  await page('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 1, mobile: true })
  await click('Chọn trên bản đồ')
  await until(() => evaluate("!!document.querySelector('dialog[open] .leaflet-pane')"), 'mobile map')
  const bounds = await evaluate("(()=>{const r=document.querySelector('dialog[open]').getBoundingClientRect();return{left:r.left,right:r.right,width:innerWidth}})()")
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width + 1)
  mapUnavailable = true
  const mobilePoint = await evaluate("(()=>{const r=document.querySelector('.saw-address-canvas').getBoundingClientRect();return{x:r.x+r.width*.5,y:r.y+r.height*.4}})()")
  await page('Input.dispatchMouseEvent', { type: 'mousePressed', ...mobilePoint, button: 'left', clickCount: 1 })
  await page('Input.dispatchMouseEvent', { type: 'mouseReleased', ...mobilePoint, button: 'left', clickCount: 1 })
  await until(() => evaluate("!!document.querySelector('dialog [role=alert]')"), 'map failure fallback')
  await screenshot('address-map-mobile.png'); await click('Hủy')
  assert.equal(await evaluate("document.querySelector('#delivery-address').value"), 'Phố Đinh Tiên Hoàng, Hà Nội, Việt Nam')
  assert.equal(await evaluate("document.activeElement.textContent.includes('Chọn trên bản đồ')"), true)
  checks.push('Mobile map fits the viewport and provider failure/cancel preserves the delivery form')
  await page('Emulation.setDeviceMetricsOverride', { width: 1440, height: 950, deviceScaleFactor: 1, mobile: false })
  await authenticate('WAREHOUSE_MANAGER'); await visit('/warehouse-manager/orders')
  await evaluate("document.querySelector('button.order-row').click()")
  await click('Duyệt đơn'); await click('Xác nhận duyệt')
  await until(() => evaluate("!!document.querySelector('#saw-toast-root [data-form-notification]') && !!document.querySelector('#saw-toast-root section')"), 'both notification types share a viewport')
  const boxes = await evaluate("[...document.querySelectorAll('#saw-toast-root [data-form-notification],#saw-toast-root section')].map(e=>{const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right}}).sort((a,b)=>a.top-b.top)")
  assert.equal(boxes.length, 2); assert.ok(boxes[0].left > 700 && boxes[0].top >= 70); assert.ok(boxes[0].bottom <= boxes[1].top)
  assert.equal(requests.some(r => r.path.endsWith('/read')), false)
  await screenshot('notifications-one-corner.png')
  checks.push('Business notifications and action feedback stack at the upper right without overlap or marking read')
  await authenticate('OPERATION_STAFF'); await visit('/operation/picking-orders/1')
  await until(() => evaluate("!!document.querySelector('[aria-label=\"Xử lý bất thường lô hàng\"]')"), 'handling action cards')
  const actions = await evaluate("[...document.querySelectorAll('[aria-label=\"Xử lý bất thường lô hàng\"] a')].map(e=>({href:e.getAttribute('href'),padding:parseFloat(getComputedStyle(e).paddingTop),underline:getComputedStyle(e).textDecorationLine}))")
  assert.equal(actions.length, 2); assert.ok(actions[0].href.includes('kind=DISPOSAL') && actions[1].href.includes('kind=COUNT'))
  assert.ok(actions.every(a => a.padding >= 12 && a.underline !== 'underline'))
  await screenshot('picking-action-cards.png')
  checks.push('Damage/loss actions are accessible cards with unchanged batch and request-kind links')
  await visit('/operation/goods-issues/create?orderId=1')
  await until(() => evaluate("!!document.querySelector('input[aria-label=\"Người nhận\"]')"), 'automatic recipient')
  assert.equal(await evaluate("document.querySelector('input[aria-label=\"Người nhận\"]').value"), issueOrder.receiverName)
  assert.equal(await evaluate("document.querySelector('input[aria-label=\"Người nhận\"]').readOnly"), true)
  await screenshot('goods-issue-recipient.png')
  checks.push('Goods issue recipient is populated by backend order data and cannot be edited')
  assert.deepEqual(errors, [])
  await writeFile(path.join(evidence, 'results.json'), JSON.stringify({ mode: 'Real Edge/Vite UI, mocked API and map tiles', checks, errors }, null, 2))
  console.log(JSON.stringify({ passed: checks.length, checks, errors }))
  await call('Browser.close')
} finally {
  try { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 99999, method: 'Browser.close' })) } catch {}
  socket?.close(); await delay(500); edge?.kill(); await vite.close()
  if (path.resolve(temp).startsWith(path.resolve(tmpdir()) + path.sep + 'saw-refine-ui-')) await rm(temp, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }).catch(() => {})
}
