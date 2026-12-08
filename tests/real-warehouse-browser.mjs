// Real headless Edge and a Vite proxy to the GUID-isolated SQL fixture. Never intercept business API responses.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

export async function openWarehouseBrowser() {
  const api = new URL(process.env.SAW_TEST_API_URL || '')
  assert.equal(api.hostname, '127.0.0.1', 'Browser tests must use the isolated loopback API')
  const temp = await mkdtemp(path.join(tmpdir(), 'saw-procurement-weight-browser-'))
  const vite = await createServer({ define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: api.origin, changeOrigin: true } } } })
  let edge, socket, bootstrap
  async function close() {
    socket?.close(); edge?.kill(); await vite.close(); await delay(300)
    assert.equal(path.dirname(path.resolve(temp)),path.resolve(tmpdir()))
    assert.ok(path.basename(temp).startsWith('saw-procurement-weight-browser-'))
    await rm(temp,{recursive:true,force:true,maxRetries:8,retryDelay:200})
  }
  try {
    await vite.listen()
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`
    const listener = net.createServer(); await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve)); const port=listener.address().port; await new Promise(resolve=>listener.close(resolve))
    edge=spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',[
      '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',`--remote-debugging-port=${port}`,`--user-data-dir=${path.join(temp,'profile')}`,'about:blank'
    ],{windowsHide:true,stdio:'ignore'})
    let version
    for(let i=0;i<150;i++){try{version=await(await fetch(`http://127.0.0.1:${port}/json/version`)).json();break}catch{await delay(100)}}
    assert.ok(version,'Edge must start');socket=new WebSocket(version.webSocketDebuggerUrl)
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
    let nextId=0;const pending=new Map(), handlers=new Map()
    const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
      const id=++nextId;const timeout=setTimeout(()=>{pending.delete(id);reject(new Error(`Browser command timed out: ${method}`))},45000)
      pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params,sessionId}))
    })
    socket.onmessage=({data})=>{const message=JSON.parse(data);if(message.id){const task=pending.get(message.id);pending.delete(message.id);if(task){clearTimeout(task.timeout);if(message.error)task.reject(new Error(message.error.message));else task.resolve(message.result)}}else handlers.get(message.method)?.(message.params)}
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
    const page=(method,params)=>call(method,params,sessionId)
    const evaluate=async expression=>{const result=await page('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value}
    const text=()=>evaluate('document.body?.innerText ?? ""')
    const until=async(check,label)=>{for(let i=0;i<450;i++){if(await check())return;await delay(100)}const dialog=await evaluate(`[...document.querySelectorAll('dialog[open]')].map(e=>e.innerText).join('\\n').slice(-3500)`);throw new Error(`Timeout: ${label}; dialog=${dialog}; view=${(await text()).slice(0,1500)}`)}
    const navigate=route=>page('Page.navigate',{url:origin+route})
    const click=async label=>{const expression=`[...document.querySelectorAll('button,a')].findLast(e=>e.textContent.trim()===${JSON.stringify(label)}&&!e.disabled&&!e.hidden)`;await until(()=>evaluate(`!!(${expression})`),`click ${label}`);await evaluate(`(${expression}).click()`)}
    const fill=async(selector,value,index=0)=>{await until(()=>evaluate(`!!document.querySelectorAll(${JSON.stringify(selector)})[${index}]`),`field ${selector}`);await evaluate(`(()=>{const e=document.querySelectorAll(${JSON.stringify(selector)})[${index}];const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`)}
    const authenticate=async user=>{if(bootstrap)await page('Page.removeScriptToEvaluateOnNewDocument',{identifier:bootstrap});const session={user:{id:user.id,name:'Isolated Procurement and weight purchasing',email:user.email||'browser@test.invalid',role:user.role},accessToken:user.token,refreshToken:'unused-isolated',expiresAt:new Date(Date.now()+3600000).toISOString(),refreshTokenExpiresAt:new Date(Date.now()+7200000).toISOString()};bootstrap=(await page('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('saw.auth-session',${JSON.stringify(JSON.stringify(session))})`})).identifier}
    const screenshot=async name=>{const directory=process.env.SAW_TEST_EVIDENCE_DIRECTORY;if(!directory)return;await mkdir(directory,{recursive:true});const result=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(directory,name),Buffer.from(result.data,'base64'))}
    await page('Page.enable');await page('Runtime.enable');await page('Network.enable');await page('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false})
    const errors=[],requests=[];handlers.set('Runtime.exceptionThrown',event=>errors.push(event.exceptionDetails.text));handlers.set('Network.requestWillBeSent',event=>{if(event.request.url.includes('/api/'))requests.push(new URL(event.request.url).pathname)})
    return {api,origin,page,evaluate,text,until,navigate,click,fill,authenticate,screenshot,errors,requests,close}
  } catch(error){await close();throw error}
}
