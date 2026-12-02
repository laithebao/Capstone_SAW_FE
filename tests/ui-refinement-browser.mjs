// Local browser regression with mocked business APIs. Real SQL/API policies run separately.
// Admin, Supplier and Warehouse Manager UI regression. APIs are mocked; no real business data is changed.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const evidence = path.resolve(process.env.SAW_TEST_EVIDENCE_DIRECTORY || 'D:/SAWAuditArtifacts/ui-refinement-20261202/browser')
const temp = await mkdtemp(path.join(tmpdir(), 'saw-refine-ui-'))
const vite = await createServer({ define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') }, server: { host: '127.0.0.1', port: 0 } })
const requests = [], checks = [], errors = []
let edge, socket
try {
  await mkdir(evidence, { recursive: true }); await vite.listen()
  const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
  const listener = net.createServer(); await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve))
  const port = listener.address().port; await new Promise(resolve => listener.close(resolve))
  edge = spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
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
  const click = async label => { await until(() => evaluate(`!![...(document.querySelector('[role="dialog"]') ?? document).querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`), label); await evaluate(`[...(document.querySelector('[role="dialog"]') ?? document).querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled).click()`) }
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
  const categories = [{ categoryId: 1, parentId: null, code: 'NC', name: 'Ngũ cốc', isActive: true }, { categoryId: 2, parentId: 1, code: 'GAO', name: 'Gạo', isActive: true }]
  const crop = { id: 1, code: 'NC_GAO_THOM_03122026', name: 'Gạo thơm', categoryId: 2, parentCategoryId: 1, childCategoryName: 'Gạo', categoryName: 'Ngũ cốc', isActive: true }
  const profile = { supplierId: 1, accountId: 1, supplierCode: 'SUP_TEST', supplierName: 'Nhà cung cấp kiểm thử', taxCode: '0123456789', contactPerson: 'Người kiểm thử', legalRepresentative: 'Đại diện', address: 'Địa chỉ thử nghiệm', phoneNumber: '0901234567', email: 'test@example.invalid', profileStatus: 'ACTIVE', growingAreas: [{ growingAreaId: 1, areaName: 'Vùng trồng thử nghiệm', areaInHectares: 2 }], cropTypes: [], certifications: [], documents: [] }
  const locations = [{ id: 1, code: 'A', name: 'Kho A', maxWeightKg: 20000, usedWeightKg: 100 }, { id: 2, code: 'B', name: 'Kho B', maxWeightKg: 30000, usedWeightKg: 0 }]
  let pendingVisible = false
  let shipmentStatus = 'PICKED'
  const order = { id: 20, orderCode: 'PO_BACKGROUND_TEST', status: 'PENDING', distributorName: 'Khách kiểm thử', totalAmount: 1000000, createdAt: new Date().toISOString(), stockAvailable: true }
  const accounts = ['ACTIVE', 'INACTIVE', 'LOCKED', 'PENDING'].map((status, index) => ({ id: index + 10, username: status, fullName: 'Test ' + status, email: status.toLowerCase() + '@test.invalid', roleCode: 'SUPPLIER', roleName: 'Nhà cung cấp', status, lastLoginAt: null, inactiveReviewFlag: false }))
  handlers.set('Fetch.requestPaused', event => {
    const url = new URL(event.request.url), p = url.pathname
    requests.push({ path: p, method: event.request.method })
    let data = [], raw = false
    if (p === '/api/notifications') data = { items: [], unreadCount: 0 }
    else if (p === '/api/suppliers/me/profile') { data = profile; raw = true }
    else if (p.startsWith('/api/categories')) data = categories
    else if (p === '/api/crop-types/lookup' || p === '/api/crop-types') data = paged([crop])
    else if (p === '/api/crop-types/1') data = crop
    else if (p === '/api/supply-contracts/options') data = { suppliers: Array.from({ length: 18 }, (_, i) => ({ id: i + 1, code: 'SUP_' + i, name: 'Hợp tác xã nông sản có tên dài kiểm thử ' + i, cropTypeIds: [1] })), cropTypes: [{ id: 1, code: crop.code, name: crop.name, categoryName: crop.categoryName }] }
    else if (p === '/api/supply-contracts/preview') data = { content: 'HỢP ĐỒNG THU MUA NÔNG SẢN\nNội dung xem trước kiểm thử', contentHash: 'test', revision: 1 }
    else if (p === '/api/supply-contracts') data = paged([])
    else if (p === '/api/warehouse-settings/capacity') data = { maxCapacityKg: 100000, currentStoredWeightKg: 100, allocatedCapacityKg: 50000, hasUnconfiguredLocations: false }
    else if (p === '/api/warehouse-locations') data = locations
    else if (p === '/api/warehouse-manager/inventory/sale-offers') data = paged([{ batchId: 1, batchCode: 'LOT_PRICE', productName: 'Gạo thơm', cropTypeName: crop.name, cropTypeId: 1, cropName: crop.name, verifiedWeightKg: 100, availableWeightKg: 100, wholeLotPrice: 1000, isPublished: false, isSold: false, isPendingApproval: false, canPublish: true, requiresRepricing: false, publicationSnapshot: 'snapshot', qualityGrade: 'A', batchStatus: 'IN_STOCK' }])
    else if (p === '/api/warehouse-manager/orders') {
      const rows = url.searchParams.get('status') === 'PENDING' ? pendingVisible ? [order] : [] : [
        { ...order, id: 21, orderCode: 'PO_SHIPMENT_TEST', status: shipmentStatus },
        ...Array.from({ length: 22 }, (_, i) => ({ ...order, id: i + 30, orderCode: 'PO_HISTORY_' + i, status: 'CANCELLED' })),
        { ...order, id: 99, orderCode: 'PO_HISTORY_LAST', status: 'PARTIALLY_REFUSED' },
      ]
      const n = Number(url.searchParams.get('page') || 1)
      data = { items: rows.slice((n - 1) * 20, n * 20), totalCount: rows.length, page: n, pageSize: 20 }
    }
    else if (p === '/api/warehouse-manager/orders/21') data = { ...order, id: 21, orderCode: 'PO_SHIPMENT_TEST', status: shipmentStatus, deliveryAddress: 'Địa chỉ kiểm thử', lines: [] }
    else if (p === '/api/operation/product-batches/filters') data = { suppliers: [], cropTypes: [], statuses: [] }
    else if (p === '/api/operation/product-batches') data = paged([])
    else if (p.endsWith('/user-access/accounts')) data = paged(accounts.filter(account => !url.searchParams.get('status') || account.status === url.searchParams.get('status')))
    else if (p === '/api/admin/audit-logs') data = paged([])
    const body = Buffer.from(JSON.stringify(raw ? data : { isSuccess: true, statusCode: 200, data })).toString('base64')
    void page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }], body }).catch(() => {})
  })
  await page('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] })
  const visit = async route => { await page('Page.navigate', { url: origin + route }); await until(() => evaluate("!!document.querySelector('main h1') || !!document.querySelector('[role=alert]')"), route); await delay(500) }
  const checkPopover = async label => {
    await until(() => evaluate("!!document.querySelector('[role=option]')"), label)
    const geometry = await evaluate("(()=>{const p=document.querySelector('[data-dropdown-popover]'),o=document.querySelector('[role=option]'),r=p.getBoundingClientRect(),q=o.getBoundingClientRect(),hit=document.elementFromPoint(q.left+10,q.top+10);return{top:r.top,bottom:r.bottom,height:innerHeight,background:getComputedStyle(p).backgroundColor,clickable:o.contains(hit),width:r.width}})()")
    assert.ok(geometry.top >= -1 && geometry.bottom <= geometry.height + 1, JSON.stringify(geometry))
    assert.equal(geometry.background, 'rgb(255, 255, 255)'); assert.ok(geometry.clickable, label)
  }
  await page('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await authenticate('WAREHOUSE_MANAGER'); await visit('/warehouse-manager/contracts'); await click('Tạo và gửi hợp đồng')
  await until(() => evaluate("!!document.querySelector('input[aria-label=\"Nhà cung cấp\"]')"), 'contract form mounted')
  await evaluate("document.querySelector('input[aria-label=\"Nhà cung cấp\"]').focus()")
  await checkPopover('supplier contract options cover other fields')
  await screenshot('contract-supplier-options.png')
  await evaluate("document.querySelector('[role=option]').click()")
  await until(() => evaluate("!!document.querySelector('input[aria-label=\"Loại nông sản\"]:not(:disabled)')"), 'crop field enabled')
  await evaluate("document.querySelector('input[aria-label=\"Loại nông sản\"]').focus()")
  await checkPopover('crop options in contract dialog')
  await evaluate("document.querySelector('[role=option]').click()")
  await click('Hủy')
  checks.push('Contract supplier/crop menus are opaque, clickable, and inside the viewport')

  await authenticate('SUPPLIER'); await visit('/supplier/profile/edit')
  await until(() => evaluate("!!document.querySelector('select[aria-label=\"Category cha\"] option[value=\"1\"]')"), 'supplier categories loaded')
  await fill('select[aria-label="Category cha"]', '1'); await fill('select[aria-label="Category con"]', '2')
  await evaluate("document.querySelector('input[aria-label=\"Tìm nông sản\"]').scrollIntoView({block:'end'})")
  await evaluate("document.querySelector('input[aria-label=\"Tìm nông sản\"]').focus()")
  await checkPopover('supplier crop suggestions escape the card overflow')
  await screenshot('supplier-crop-options.png')
  await evaluate("document.querySelector('[role=option]').click()")
  await until(async () => (await text()).includes('NC_GAO_THOM_03122026'), 'crop added to supplier selection')
  checks.push('Supplier crop suggestions can be selected below the profile card')

  for (const [role, route] of [['ADMINISTRATOR', '/admin/warehouse-capacity'], ['WAREHOUSE_MANAGER', '/warehouse-manager/capacity']]) {
    await authenticate(role); await visit(route)
    await until(() => evaluate("!!document.querySelector('button[aria-label=\"Chỉnh sửa sức chứa toàn kho\"]') && document.body.innerText.includes('Kho A')"), 'capacity data')
    await evaluate("document.querySelector('button[aria-label=\"Chỉnh sửa sức chứa toàn kho\"]').click()")
    await fill('[role=dialog] input[type=number]', '49999')
    assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), true)
    await fill('[role=dialog] input[type=number]', '60000')
    assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), false)
    await click('Hủy')
    await evaluate("document.querySelector('article button').click()")
    await fill('[role=dialog] input[type=number]', '10')
    assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), true)
    await fill('[role=dialog] input[type=number]', '70001')
    assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), true)
    await fill('[role=dialog] input[type=number]', '70000')
    assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), false)
    await screenshot(role.toLowerCase() + '-capacity.png'); await click('Hủy')
  }
  checks.push('Admin and manager share total-allocation and occupied-location capacity validation')
  await authenticate('ADMINISTRATOR'); await visit('/admin/audit-logs/changes')
  const modules = await evaluate("[...document.querySelector('select[aria-label=Module]').options].map(o=>({value:o.value,text:o.text}))")
  assert.deepEqual(modules.map(x=>x.value), ['', 'INSPECTION_STANDARD_SET', 'INSPECTION_STANDARD_VERSION', 'ACCOUNT', 'PRODUCT_BATCH', 'PURCHASE_ORDER', 'GOODS_RECEIPT', 'GOODS_ISSUE'])
  assert.equal(modules.some(x=>/UC12|UC13/.test(x.text)), false)
  checks.push('Audit filter keeps seven requested modules with clean labels')
  await visit('/admin/user-access')
  for (const [status, action] of [['ACTIVE', 'Khóa tài khoản'], ['INACTIVE', 'Mở khóa tài khoản'], ['LOCKED', 'Mở khóa tài khoản'], ['PENDING', 'Kích hoạt tài khoản']]) {
    const selector = `button[aria-label="${action} Test ${status}"]`
    await until(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), 'account action ' + status)
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
    assert.equal(await evaluate("document.querySelector('#au-confirm-title').textContent"), action + '?')
    assert.equal(await evaluate("document.querySelector('[role=alertdialog] button:last-child').textContent"), action)
    assert.equal(await evaluate("document.querySelector('[role=alertdialog]').textContent.includes('không xác minh địa chỉ email')"), true)
    await click('Hủy')
  }
  checks.push('Account lock, unlock and pending activation dialogs state the actual action')

  await authenticate('WAREHOUSE_MANAGER')
  await visit('/warehouse-manager/sale-offers')
  await until(() => evaluate("!!document.querySelector('input[aria-label=\"Giá bán lô LOT_PRICE\"]')"), 'lot price field')
  await fill('input[aria-label="Giá bán lô LOT_PRICE"]', '')
  await evaluate("document.querySelector('input[aria-label=\"Giá bán lô LOT_PRICE\"]').focus()")
  for (const digit of '1000000') { await page('Input.insertText', { text: digit }); await delay(40) }
  assert.equal(await evaluate("document.querySelector('input[aria-label=\"Giá bán lô LOT_PRICE\"]').value"), '1.000.000')
  await page('Input.insertText', { text: ',50' }); await delay(80)
  assert.equal(await evaluate("document.querySelector('input[aria-label=\"Giá bán lô LOT_PRICE\"]').value"), '1.000.000,50')
  checks.push('Lot price formats while typing through millions and decimal cents')

  await visit('/warehouse-manager/orders')
  assert.equal((await text()).includes('PO_BACKGROUND_TEST'), false)
  pendingVisible = true
  await until(async () => (await text()).includes('PO_BACKGROUND_TEST'), 'new distributor order appears without F5')
  await click('Lịch sử xử lý')
  await until(async () => (await text()).includes('PO_SHIPMENT_TEST'), 'shipment is present in history')
  shipmentStatus = 'ISSUED'
  await until(async () => (await text()).includes('Đã xuất kho'), 'issued order remains in history after refresh')
  shipmentStatus = 'DELIVERED'
  await until(async () => (await text()).includes('Đã giao hàng'), 'delivered order remains in history after refresh')
  assert.equal((await text()).includes('PO_SHIPMENT_TEST'), true)
  await click('Sau')
  await until(async () => (await text()).includes('PO_HISTORY_LAST'), 'older orders on the second history page')
  assert.equal((await text()).includes('Từ chối nhận một phần'), true)
  await click('Trước')
  await until(async () => (await text()).includes('PO_SHIPMENT_TEST'), 'return to first history page')
  await evaluate("[...document.querySelectorAll('button.order-row')].find(b=>b.textContent.includes('PO_SHIPMENT_TEST')).click()")
  await until(async () => (await text()).includes('Thông tin giao hàng'), 'delivered order detail')
  await screenshot('manager-order-history.png')
  checks.push('Order history keeps shipped/delivered orders and exposes older pages with detail')
  checks.push('Remote new orders appear on manager list through background refresh')
  await authenticate('OPERATION_STAFF'); await visit('/operation/product-batches')
  await fill('input[aria-label="Mã lô hàng"]', 'GIU_BO_LOC')
  await delay(500)
  await evaluate("window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))")
  await delay(6000)
  assert.equal(await evaluate("document.querySelector('input[aria-label=\"Mã lô hàng\"]').value"), 'GIU_BO_LOC')
  checks.push('Operation focus/background update preserves the typed batch filter')
  assert.deepEqual(errors, [])
  assert.equal(requests.some(r => r.method !== 'GET' && !/notifications|supply-contracts\/preview/.test(r.path)), false)
  await writeFile(path.join(evidence, 'results.json'), JSON.stringify({ mode: 'Mock APIs with real Edge/Vite UI', checks, errors }, null, 2))
  console.log(JSON.stringify({ passed: checks.length, checks, errors }))
  await call('Browser.close')
} finally {
  try { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 99999, method: 'Browser.close' })) } catch {}
  socket?.close(); await delay(500); edge?.kill(); await vite.close()
  if (path.resolve(temp).startsWith(path.resolve(tmpdir()) + path.sep + 'saw-refine-ui-')) await rm(temp, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }).catch(() => {})
}
