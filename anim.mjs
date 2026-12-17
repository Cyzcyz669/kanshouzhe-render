import { chromium } from 'playwright'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root=process.cwd()
const types={'.js':'text/javascript','.html':'text/html','.jpg':'image/jpeg','.hdr':'application/octet-stream'}
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0)
await new Promise(r=>srv.on('listening',r))
// node anim.mjs SHOT frames fps W H startFrame step limitSec
const [shot,N,fps='24',W='1600',H='1000',start='0',step='1',limit='1100']=process.argv.slice(2)
const t0=Date.now()
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:+W,height:+H}})
page.on('pageerror',e=>console.log('ERR',e.message))
await page.goto(`http://127.0.0.1:${srv.address().port}/scene/design.html?npr=0`)
await page.waitForFunction(()=>window.ready,null,{timeout:120000})
const dir=`anim/${shot}`; fs.mkdirSync(dir,{recursive:true})
for(let f=+start;f<+N;f+=+step){const out=`${dir}/f${String(f).padStart(4,'0')}.png`; if(fs.existsSync(out))continue
 if((Date.now()-t0)/1000>+limit){console.log('stop');break}
 const s=Date.now();const r=await page.evaluate(([n,t])=>window.anim(n,t),[shot,f/+fps])
 const png=Buffer.from(r.url.split(',')[1],'base64'); fs.writeFileSync(out+'.png',png); fs.renameSync(out+'.png',out); console.log(f,Date.now()-s)}
await browser.close(); srv.close()
