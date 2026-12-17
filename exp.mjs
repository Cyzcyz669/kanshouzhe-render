import { chromium } from 'playwright'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root=process.cwd()
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(0)
await new Promise(r=>srv.on('listening',r))
const [shot,t,out]=process.argv.slice(2)
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1600,height:1000}})
page.on('pageerror',e=>console.log('ERR',e.message)); page.on('console',m=>{if(m.type()==='error')console.log('CERR',m.text().slice(0,200))})
await page.goto(`http://127.0.0.1:${srv.address().port}/scene/design.html?npr=0`)
await page.waitForFunction(()=>window.ready,null,{timeout:120000})
const r=await page.evaluate(([s,t])=>window.exportShot(s,+t),[shot,t])
fs.writeFileSync(out+'.glb',Buffer.from(r.glb,'base64')); fs.writeFileSync(out+'.json',JSON.stringify(r.meta,null,1))
console.log('ok',fs.statSync(out+'.glb').size); await browser.close(); srv.close()
