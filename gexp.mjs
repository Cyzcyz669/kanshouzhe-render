import { chromium } from 'playwright'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root=process.cwd()
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(0)
await new Promise(r=>srv.on('listening',r))
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage(); page.on('pageerror',e=>console.log('ERR',e.message))
await page.goto(`http://127.0.0.1:${srv.address().port}/scene/gexp.html`)
await page.waitForFunction(()=>window.ready,null,{timeout:60000})
// S10 at t=0: deploy .35, phase 0, pos (-1.25,0,-.6), rotY -.22, head z -.42
const b=await page.evaluate(()=>window.exportGuardian({g:{deploy:.35,phase:0},headZ:-.42,pos:[-1.25,0,-.6],rotY:-.22}))
fs.writeFileSync(process.argv[2],Buffer.from(b,'base64')); console.log('ok',fs.statSync(process.argv[2]).size); await browser.close(); srv.close()
