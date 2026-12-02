// Supplier quota display and refresh regression. Mock API; SQL/API accounting is tested separately.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const evidence = path.resolve(process.env.SAW_TEST_EVIDENCE_DIRECTORY || 'D:/SAWAuditArtifacts/contract-delivery-20261202/browser')
const temp = await mkdtemp(path.join(tmpdir(), 'saw-quota-ui-'))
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
  const profile = { supplierId: 1, supplierCode: 'QUOTA_TEST', supplierName: 'Nhà cung cấp thử nghiệm', taxCode: '0123456789', contactPerson: 'Người kiểm thử', phoneNumber: '0901234567', address: 'Địa chỉ thử nghiệm', profileStatus: 'ACTIVE', growingAreas: [{ growingAreaId: 1, areaName: 'Vùng thử nghiệm', areaInHectares: 1 }], cropTypes: [], documents: [], certifications: [] }
  let delivered = 0, pendingKg = 50, quotaRequests = 0
  handlers.set('Fetch.requestPaused', event => {
    const pathname = new URL(event.request.url).pathname
    let data = []
    if (pathname.includes('profile')) data = profile
    if (pathname === '/api/notifications') data = { items: [], unreadCount: 0, totalCount: 0 }
    if (pathname.endsWith('/eligible-for-batch')) {
      quotaRequests++
      data = [{ id: 1, contractCode: 'HD_QUOTA_TEST', cropTypeId: 1, cropTypeName: 'Táo', categoryName: 'Trái cây', deliveryQuantityKg: 100, usedQuantityKg: delivered + pendingKg, remainingQuantityKg: Math.max(0, 100 - delivered - pendingKg), deliveredQuantityKg: delivered, pendingQuantityKg: pendingKg, outstandingQuantityKg: Math.max(0, 100 - delivered), deliveryPeriod: 'WEEK', unitPriceVndPerKg: 1000, startDate: '2026-01-01', endDate: '2099-12-31', quotaPeriodStartDate: '2026-12-02', quotaPeriodEndDate: '2026-12-08' }]
    }
    if (pathname.endsWith('/unread-count')) data = { count: 0 }
    const body = Buffer.from(JSON.stringify(pathname.includes('profile') ? data : { isSuccess: true, statusCode: 200, data })).toString('base64')
    void page('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }], body }).catch(error => errors.push(error.message))
  })
  await page('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] })
  await authenticate('SUPPLIER')
  await page('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await page('Page.navigate', { url: origin + '/supplier/batches/new' })
  await until(() => evaluate("[...document.querySelectorAll('select option')].some(o=>o.textContent.includes('HD_QUOTA_TEST'))"), 'contract option')
  await evaluate("(() => {const s=[...document.querySelectorAll('select')].find(s=>s.textContent.includes('HD_QUOTA_TEST'));s.value='1';s.dispatchEvent(new Event('change',{bubbles:true}))})()")
  await until(async () => (await text()).includes('Đang chờ xử lý: 50 kg'), 'pending declaration')
  assert.ok((await text()).includes('Còn phải giao: 100 kg'))
  assert.ok(!(await text()).includes('Đã giao đủ sản lượng kỳ này'))
  const refresh = async () => {
    const before = quotaRequests
    await evaluate("window.dispatchEvent(new Event('focus'))")
    await until(() => Promise.resolve(quotaRequests > before), 'refresh contract totals')
  }
  pendingKg = 48; await refresh()
  await until(async () => (await text()).includes('Đang chờ xử lý: 48 kg') && (await text()).includes('Có thể khai báo thêm: 52 kg'), 'actual receiving weight')
  delivered = 48; pendingKg = 0; await refresh()
  await until(async () => (await text()).includes('Đã nhập kho: 48 kg') && (await text()).includes('Còn phải giao: 52 kg'), 'committed delivery')
  await screenshot('actual-48-remaining-52.png')
  pendingKg = 52; await refresh()
  await until(async () => (await text()).includes('Đã đủ khối lượng chờ xử lý'), 'fully reserved is not fulfilled')
  assert.ok(!(await text()).includes('Đã giao đủ sản lượng kỳ này'))
  delivered = 0; pendingKg = 0; await refresh()
  await until(async () => (await text()).includes('Có thể khai báo thêm: 100 kg') && (await text()).includes('Còn phải giao: 100 kg'), 'rejected batches release quota')
  await screenshot('rejected-remaining-100.png')
  delivered = 100; await refresh()
  await until(async () => (await text()).includes('Đã giao đủ sản lượng kỳ này'), 'actual fulfillment')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: 6, mode: 'Edge/Vite with mock API', quotaRequests }))
  await call('Browser.close')
} finally {
  try { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 99999, method: 'Browser.close' })) } catch {}
  socket?.close(); await delay(500); edge?.kill(); await vite.close()
  if (path.resolve(temp).startsWith(path.resolve(tmpdir()) + path.sep + 'saw-quota-ui-')) await rm(temp, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }).catch(() => {})
}
