import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
let AO = false
let DOF = null
const NPR = new URLSearchParams(location.search).get('npr') === '1'
import { buildStreet } from './stylized.js'
import { buildStreet10, grime } from './street10.js'
import { shrubNest, honeyFrame, bees, shopfront } from './props11.js'
let kit10 = null
import { makeMats, guardian, canopy, harvester, printer, tower, scaleFigure, rng } from './models.js'

const W = innerWidth, H = innerHeight
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H); renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
const BG = new THREE.Color('#24272b'); scene.background = BG
const pm = new THREE.PMREMGenerator(renderer)
scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture
scene.environmentIntensity = .55

const hemi = new THREE.HemisphereLight('#e9eef2', '#3a3530', .5); scene.add(hemi)
const key = new THREE.DirectionalLight('#fff3e2', 1.9); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0002; key.shadow.normalBias = .02; scene.add(key); scene.add(key.target)
const rim = new THREE.DirectionalLight('#bfe0ff', 1.2); scene.add(rim)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .45 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)

const M = makeMats()
const objs = {}
function only(name, build) {
  for (const k in objs) objs[k].visible = false
  if (!objs[name]) { objs[name] = build(); scene.add(objs[name]) }
  objs[name].visible = true; return objs[name]
}
function lightFor(size, center, dir = [1, 1.4, .8]) {
  const d = new THREE.Vector3(...dir).normalize()
  key.position.copy(center).addScaledVector(d, size * 3); key.target.position.copy(center)
  const c = key.shadow.camera; c.left = c.bottom = -size * 1.2; c.right = c.top = size * 1.2; c.near = .1; c.far = size * 8; c.updateProjectionMatrix()
  rim.position.copy(center).add(new THREE.Vector3(-d.x * size * 3, size * 1.5, -d.z * size * 3))
}
const nrt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); nrt.depthTexture = new THREE.DepthTexture(W, H); nrt.depthTexture.type = THREE.FloatType
const nmat = new THREE.MeshNormalMaterial()
const CelShader = {
  uniforms: { tDiffuse: { value: null }, tN: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2(W, H) }, near: { value: .1 }, far: { value: 100 }, ortho: { value: 0 }, fogD: { value: 0 }, bands: { value: 4 }, lw: { value: 1.4 }, lineCol: { value: new THREE.Color('#1c1814') } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse,tN,tD; uniform vec2 res; uniform float near,far,ortho,bands,lw,fogD; uniform vec3 lineCol; varying vec2 vUv;
  float lin(vec2 uv){ float d=texture2D(tD,uv).x; return ortho>.5 ? near+d*(far-near) : (near*far)/(far-d*(far-near)); }
  vec3 nrm(vec2 uv){ return texture2D(tN,uv).xyz*2.-1.; }
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){
    vec4 c=texture2D(tDiffuse,vUv);
    float l=dot(c.rgb,vec3(.299,.587,.114));
    float x=l*bands; float lq=(floor(x)+smoothstep(.42,.58,fract(x)))/bands; lq=max(lq,.06);
    vec3 col=mix(c.rgb, c.rgb*(lq/max(l,.002)), .85);
    float g=dot(col,vec3(.333)); col=mix(vec3(g),col,1.12);
    vec2 px=lw/res; float d0=lin(vUv); vec3 n0=nrm(vUv); float e=0.;
    for(int i=0;i<4;i++){ vec2 o = i==0?vec2(px.x,0.): i==1?vec2(-px.x,0.): i==2?vec2(0.,px.y):vec2(0.,-px.y);
      float d1=lin(vUv+o); vec3 n1=nrm(vUv+o);
      e=max(e, smoothstep(.02,.06,abs(d1-d0)/max(d0,.001)));
      e=max(e, smoothstep(.35,.6,1.-dot(n0,n1)) );
    }
    float fade = ortho>.5 ? 1. : (fogD>0. ? exp(-pow(fogD*d0*1.6,2.)) : clamp(1.6 - d0/far*6., .25, 1.));
    col=mix(col,lineCol,e*.9*fade);
    col+= (h(vUv*res)-.5)*.025;
    gl_FragColor=vec4(col,1.);
  }`
}
function composerFor(cam, bloom = .25) {
  const comp = new EffectComposer(renderer); comp.setSize(W, H)
  comp.addPass(new RenderPass(scene, cam))
  if (AO) { const g = new GTAOPass(scene, cam, W, H); g.updateGtaoMaterial({ radius: .35, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 16 }); g.blendIntensity = .9; comp.addPass(g) }
  if (DOF) comp.addPass(new BokehPass(scene, cam, DOF))
  comp.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), bloom * .6, .3, 1.15))
  comp.addPass(new OutputPass())
  if (DOF) { const fg = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: CelShader.vertexShader, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float v=smoothstep(1.1,.35,length(vUv-.5)); c*=mix(.55,1.,v); c=pow(c,vec3(1.04)); c+= (h(vUv*1000.)-.5)*.035; gl_FragColor=vec4(c,1.); }' }); comp.addPass(fg) }
  if (NPR) {
    const gv = ground.visible, bg = scene.background, fog = scene.fog; ground.visible = false; scene.overrideMaterial = nmat; scene.background = new THREE.Color(.5, .5, 1); scene.fog = null
    const hid = []; scene.traverse(o => { if (o.userData.noLine && o.visible) { o.visible = false; hid.push(o) } })
    renderer.setRenderTarget(nrt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); hid.forEach(o => o.visible = true)
    scene.overrideMaterial = null; ground.visible = gv; scene.background = bg; scene.fog = fog
    const p = new ShaderPass(CelShader); p.uniforms.tN.value = nrt.texture; p.uniforms.tD.value = nrt.depthTexture
    p.uniforms.near.value = cam.near; p.uniforms.far.value = cam.far; p.uniforms.ortho.value = cam.isOrthographicCamera ? 1 : 0
    p.uniforms.lw.value = W / 1100; p.uniforms.fogD.value = fog && fog.isFogExp2 ? fog.density : 0
    comp.addPass(p)
  }
  comp.addPass(new SMAAPass(W, H)); return comp
}
function bounds(o) { const b = new THREE.Box3().setFromObject(o); return b }
function ortho(o, view, pad = 1.12) {
  const b = bounds(o), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3())
  let w, h, pos, up = new THREE.Vector3(0, 1, 0)
  if (view === 'front') { w = s.z; h = s.y; pos = new THREE.Vector3(c.x + 100, c.y, c.z) }
  if (view === 'side') { w = s.x; h = s.y; pos = new THREE.Vector3(c.x, c.y, c.z + 100) }
  if (view === 'top') { w = s.x; h = s.z; pos = new THREE.Vector3(c.x, c.y + 100, c.z); up = new THREE.Vector3(0, 0, -1) }
  const asp = W / H; let hh = Math.max(h, w / asp) * pad / 2
  const cam = new THREE.OrthographicCamera(-hh * asp, hh * asp, hh, -hh, .1, 400)
  cam.up.copy(up); cam.position.copy(pos); cam.lookAt(c)
  return { cam, ppm: H / (hh * 2), center: c, size: s }
}
function persp(pos, target, fov = 30) { const cam = new THREE.PerspectiveCamera(fov, W / H, .02, 9000); cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...target)); window.__lastCam = cam; return cam }


function marsKey() {
  const gg = new THREE.Group(), r = rng(9)
  const gnd = new THREE.Mesh(new THREE.RingGeometry(519, 12000, 160, 1), M.marsSoil); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; gg.add(gnd)
  const wheat = M.wheat, green = new THREE.MeshStandardMaterial({ color: '#7f9147', roughness: .9 }), green2 = new THREE.MeshStandardMaterial({ color: '#a3a957', roughness: .9 }), lip = new THREE.MeshStandardMaterial({ color: '#9d5838', roughness: .95 })
  // terraced crater: rings stepping down to a lake
  const N = 16
  for (let i = 0; i < N; i++) {
    const R = 520 - i * 26, y = -i * 4
    const lipD = lip.clone(); lipD.side = THREE.DoubleSide; const ring = new THREE.Mesh(new THREE.CylinderGeometry(R - 26, R - 26, 4, 160, 1, true), lipD); ring.position.y = y - 2; ring.receiveShadow = true; gg.add(ring)
    const top = new THREE.Mesh(new THREE.RingGeometry(R - 26, R - 1.5, 160, 1), [wheat, green, green2, wheat][i % 4]); top.rotation.x = -Math.PI / 2; top.position.y = y + .02; top.receiveShadow = true; gg.add(top)
  }
  const lake = new THREE.Mesh(new THREE.CircleGeometry(520 - N * 26, 96), new THREE.MeshPhysicalMaterial({ color: '#6f8fa0', roughness: .08, metalness: .2, clearcoat: 1 })); lake.rotation.x = -Math.PI / 2; lake.position.y = -N * 4 + .5; gg.add(lake)
  // rim mound outside crater
  const rim = new THREE.Mesh(new THREE.TorusGeometry(560, 30, 8, 160), M.marsSoil); rim.rotation.x = Math.PI / 2; rim.scale.z = .25; gg.add(rim)
  // harvesters on first terrace near camera
  for (let k = 0; k < 4; k++) { const ang = .08 + k * .022; const h = harvester(M); const R = 520 - 13; h.position.set(Math.sin(ang) * R, .02, Math.cos(ang) * R); h.rotation.y = ang + Math.PI / 2 + Math.PI; h.scale.setScalar(1.6); gg.add(h) }
  // printed village on rim
  for (let k = 0; k < 7; k++) { const ang = -.18 - k * .03; const p = printer(M, k == 0 ? .7 : 1); if (k > 0) p.children.slice(1).forEach(ch => { if (!ch.children || ch.children.length < 10) ch.visible = false }); p.position.set(Math.sin(ang) * 585, 6, Math.cos(ang) * 585 + 10); p.rotation.y = ang; p.scale.setScalar(1.8); gg.add(p) }
  for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(120 + r() * 160, 220 + r() * 200, 60 + r() * 140, 9), M.marsSoil); m.position.set(-3000 + k * 750 + r() * 300, 30, -2600 - r() * 900); gg.add(m) }
  const t = tower(M); t.scale.setScalar(110); t.position.set(-700, 0, -2400); gg.add(t)
  const t2 = tower(M); t2.scale.setScalar(95); t2.position.set(1300, 0, -3300); gg.add(t2)
  return gg
}
function skyTex() { const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#8e6b55'); gr.addColorStop(.45, '#d9b98f'); gr.addColorStop(.62, '#edd6ae'); gr.addColorStop(1, '#e6c39a'); g.fillStyle = gr; g.fillRect(0, 0, 4, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }

let streetGrp = null, kit = null, ENV0s = null
function street() {
  const g = new THREE.Group(), r = rng(4)
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d')
  x.fillStyle = '#6f6c64'; x.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < .5 ? 30 : 200},${r() < .5 ? 35 : 190},${r() < .5 ? 25 : 170},${r() * .08})`; const s = r() * 10; x.fillRect(r() * 1024, r() * 1024, s, s) }
  x.strokeStyle = 'rgba(25,25,22,.5)'; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); let px = r() * 1024, py = r() * 1024; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - .5) * 160; py += (r() - .3) * 130; x.lineTo(px, py) } x.stroke() }
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(${70 + r() * 20},${85 + r() * 25},${50 + r() * 15},${.35 + r() * .3})`; x.beginPath(); x.ellipse(r() * 1024, r() * 1024, 10 + r() * 50, 6 + r() * 30, r() * 3, 0, 7); x.fill() }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = 8
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: t, roughness: .95 })); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; g.add(gnd)
  // grass tufts
  const tg = new THREE.ConeGeometry(.012, .22, 3); const im = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ roughness: .9 }), 20000); const o = new THREE.Object3D(); const c = new THREE.Color()
  for (let i = 0; i < 20000; i++) { const a = r() * 6.28, d = 1.4 + Math.pow(r(), .7) * 9; o.position.set(Math.cos(a) * d, .08, Math.sin(a) * d); o.rotation.set((r() - .5) * .6, r() * 3, (r() - .5) * .6); const s = .5 + r() * 1.3; o.scale.set(s, s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.setHSL(.2 + r() * .08, .35, .22 + r() * .14); im.setColorAt(i, c) }
  im.castShadow = true; im.receiveShadow = true; im.userData.noLine = true; g.add(im)
  // ruined facade blocks in background
  for (let k = 0; k < 7; k++) { const h = 6 + r() * 12; const b = new THREE.Mesh(new THREE.BoxGeometry(5 + r() * 4, h, 4), M.concrete); b.position.set(-14 + k * 5.2, h / 2, -9 - r() * 4); b.castShadow = b.receiveShadow = true; g.add(b)
    for (let j = 0; j < 30; j++) { const v = new THREE.Mesh(new THREE.IcosahedronGeometry(.4 + r() * .9, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.22 + r() * .06, .35, .2 + r() * .1), roughness: .9 })); v.position.set(b.position.x + (r() - .5) * 5, r() * h, b.position.z + 2.1); v.scale.z = .5; g.add(v) } }
  return g
}
let ANIM_T = 0
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10) }
function swapGuardian(holder, opts, setup) { if (holder.userData.gd) { holder.remove(holder.userData.gd); holder.userData.gd.traverse(o => { if (o.geometry) o.geometry.dispose() }) } const gd = guardian(M, opts); gd.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); setup(gd); holder.add(gd); holder.userData.gd = gd; return gd }
// walk time: robot holds, walks between w0 and w1 with eased start/stop, returns accumulated "walking seconds"
function walkT(t, w0, w1, ramp = .6) { let acc = 0; const dt = 1 / 48; for (let x = 0; x < t; x += dt) acc += dt * ss(w0, w0 + ramp, x) * (1 - ss(w1 - ramp, w1, x)); return acc }
window.anim = async (name, t) => { ANIM_T = t; return window.shot(name) }
window.shot = async (name0) => {
  const [name, accS] = name0.split('@'); const ACC = +(accS || 0); AO = ACC > 0
  let cam, info = {}, bloom = .25, figs = []; DOF = null; if (streetGrp) streetGrp.visible = false
  if (name.startsWith('S_') && !kit) { kit = await buildStreet(renderer, M); scene.add(kit.group) }
  if (kit) kit.group.visible = false
  if (/^S1[0-3]/.test(name) && !kit10) { kit10 = await buildStreet10(renderer); scene.add(kit10.group); grime([M.ceramic, M.ceramic2, M.ti, M.tiDark, M.carbon, M.rubber]) }
  if (kit10) kit10.group.visible = false
  const ENV0 = ENV0s || (ENV0s = scene.environment); scene.environment = ENV0; scene.backgroundBlurriness = 0; key.intensity = 1.9
  renderer.toneMappingExposure = .82; scene.background = BG; ground.visible = true; scene.fog = null; hemi.intensity = .5; key.color.set('#fff3e2'); scene.environmentIntensity = .55
  const g = (o) => { const b = bounds(o); return { c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()).length() } }
  const fold = () => only('g0', () => guardian(M, { deploy: 0 }))
  const open = () => only('g1', () => guardian(M, { deploy: 1 }))
  if (name.startsWith('G_') && !name.includes('hero') && !name.includes('det') && !name.includes('scene')) {
    const o = fold(); const v = name.slice(2); const { c, s } = g(o); lightFor(s, c); const r = ortho(o, v); cam = r.cam; info = { ppm: r.ppm, size: r.size.toArray(), center: r.center.toArray() }
  }
  if (name === 'G_hero') { const o = open(); const { c, s } = g(o); lightFor(s, c, [1, 1.1, 1.3]); cam = persp([2.9, 1.25, 3.3], [.15, 1.0, 0], 30); bloom = .35 }
  if (name === 'G_hero2') { const o = fold(); const { c, s } = g(o); lightFor(s, c, [-.6, 1.2, 1]); cam = persp([3.4, .55, -1.6], [.3, .95, 0], 28); bloom = .35 }
  if (name === 'G_det_head') { const o = fold(); const { c, s } = g(o); lightFor(s, c, [1, 1, 1.2]); cam = persp([1.35, 1.72, .55], [.68, 1.6, 0], 24); bloom = .5 }
  if (name === 'G_det_hand') { const o = fold(); const { c, s } = g(o); lightFor(s, c, [1, 1.2, .9]); cam = persp([1.95, 1.0, .05], [1.24, .9, .19], 22) }
  if (name === 'G_det_moss') { const o = fold(); const { c, s } = g(o); lightFor(s, c, [.6, 1.4, -1]); cam = persp([.75, 1.5, -.75], [.3, 1.24, -.18], 24) }
  if (name.startsWith('C_')) {
    const o = only('c', () => { const gg = new THREE.Group(); gg.add(canopy(M)); const gd = guardian(M); gd.position.set(-1, 0, 19); gd.rotation.y = .3; gg.add(gd); const f = scaleFigure(M); f.position.set(2.2, 0, 19); gg.add(f); return gg })
    const { c, s } = g(o); lightFor(s * .6, c)
    if (name === 'C_side' || name === 'C_front') { const r = ortho(o, name === 'C_side' ? 'side' : 'front', 1.08); cam = r.cam; info = { ppm: r.ppm, size: r.size.toArray(), center: r.center.toArray() } }
    if (name === 'C_hero') { lightFor(s * .6, c, [.7, 1.0, 1.2]); cam = persp([28, 3, 46], [2, 14, 0], 38); bloom = .3 }
  }
  if (name.startsWith('H_')) {
    const o = only('h', () => harvester(M)); const { c, s } = g(o); lightFor(s, c)
    if (name === 'H_side') { const r = ortho(o, 'side'); cam = r.cam; info = { ppm: r.ppm, size: r.size.toArray() } }
    if (name === 'H_hero') { lightFor(s, c, [1, .9, 1.2]); cam = persp([12, 3.6, 10], [.5, 1.6, 0], 32) }
  }
  if (name === 'P_hero') { const o = only('p', () => printer(M)); const { c, s } = g(o); lightFor(s, c, [.4, 1.2, 1.2]); cam = persp([3, 3.2, 17], [3.5, 3, 0], 34) }
  if (name === 'T_hero') {
    const o = only('t', () => { const gg = new THREE.Group(); gg.add(tower(M)); return gg }); const { c, s } = g(o); lightFor(s, c, [1, 1, .6]); cam = persp([26, 4, 26], [1.5, 10, 0], 42)
  }
  if (/^S1[0-3]$/.test(name)) {
    const n = +name.slice(1)
    const mkG = (dep, gait, alt) => { const gg = guardian(M, { deploy: dep, gait, alt }); gg.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); return gg }
    ground.visible = false; kit10.group.visible = true
    scene.background = kit10.hdr; scene.backgroundBlurriness = .3; scene.environment = kit10.env; scene.environmentIntensity = .7; scene.backgroundIntensity = .85
    scene.fog = new THREE.FogExp2('#d3d3bf', .045); hemi.intensity = .45; hemi.color.set('#dfe3d2'); key.color.set('#ffcf8f'); key.intensity = 3.4
    key.position.set(10, 6, -22); key.target.position.set(0, 0, -2); const sc = key.shadow.camera; sc.left = sc.bottom = -12; sc.right = sc.top = 12; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix()
    rim.position.set(-6, 2, 6); rim.intensity = .18; rim.color.set('#cfe0d8')
    renderer.toneMappingExposure = .78; bloom = .4
    const T = ANIM_T
    if (n === 10) {
      const o = only('g10', () => new THREE.Group())
      const wt = walkT(T, 1.0, 5.5), ph = wt * Math.PI / .9, dist = wt * .2 / .9
      const gd = swapGuardian(o, { deploy: .35, phase: ph }, gd => { gd.userData.head.rotation.z = -.42 + .12 * ss(5.4, 6.4, T) })
      gd.position.set(-1.25 + dist * .976, .012 * Math.abs(Math.sin(ph)), -.6 + dist * .218); gd.rotation.y = -.22
      cam = persp([.9, .42, 7.2 - .3 * T / 6.75], [-.3, .85, -6], 36); DOF = { focus: 7.4, aperture: .0035, maxblur: .006 }
    }
    if (n === 11) {
      const o = only('g11', () => { const gg = new THREE.Group(); const gd = guardian(M, { deploy: .35 }); gd.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); gg.add(gd); gg.userData.gd = gd; const sn = shrubNest(new THREE.Vector3(1.4, .76, .21)); gg.add(sn.group); gg.userData.nest = sn.nest; gg.userData.shrub = sn.group; return gg }); o.position.set(-.6, 0, 1.6); o.rotation.y = -.15
      const k = ss(1.4, 3.6, T); o.userData.nest.rotation.z = .18 * (1 - k)
      const h = o.userData.gd.userData.head; h.rotation.z = -.25 - .08 * ss(.3, 1.2, T) + .12 * ss(4.2, 5.2, T); h.rotation.y = -.2 + .1 * ss(4.2, 5.2, T)
      o.userData.shrub.rotation.z = .006 * Math.sin(T * 1.3); o.userData.shrub.rotation.x = .004 * Math.sin(T * .9 + 1)
      cam = persp([1.25 - .04 * T / 6, .62, 3.15], [.75, .82, 1.75], 30); DOF = { focus: 1.5, aperture: .012, maxblur: .012 }
    }
    if (n === 12) {
      const o = only('g12', () => { const gg = new THREE.Group(); const gd = guardian(M, { deploy: .6 }); gd.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); gg.add(gd); gg.userData.gd = gd; const hf = honeyFrame(); hf.position.set(1.15, .78, .3); hf.rotation.set(-.1, .75, -.12); gg.add(hf); gg.userData.hf = hf; const b1 = bees(40, new THREE.Vector3(.1, 1.25, .2), new THREE.Vector3(1.2, .6, 1.0), true, 3), b2 = bees(12, new THREE.Vector3(1.1, .85, .35), new THREE.Vector3(.4, .25, .3), false, 8); gg.add(b1, b2); gg.userData.bees = [...b1.children, ...b2.children]; gg.userData.bees.forEach((b, i) => { b.userData.p0 = b.position.clone(); b.userData.r0 = b.rotation.y; b.userData.ph = i * 1.7 }); return gg }); o.position.set(-.8, 0, 1.4); o.rotation.y = -.35
      const k = ss(1.5, 4.5, T); o.userData.hf.position.set(1.15, .78 + .07 * k, .3 + .04 * k); o.userData.hf.rotation.z = -.12 + .08 * k
      o.userData.gd.userData.head.rotation.y = .5 - .35 * ss(4.8, 6.4, T); o.userData.gd.userData.head.rotation.z = -.15 - .1 * ss(4.8, 6.4, T)
      for (const b of o.userData.bees) { const p = b.userData.ph, w = .6 + (p % 1); b.position.set(b.userData.p0.x + .12 * Math.sin(T * w + p), b.userData.p0.y + .05 * Math.sin(T * w * 1.7 + p * 2), b.userData.p0.z + .12 * Math.cos(T * w * .8 + p)); b.rotation.y = b.userData.r0 + T * w * .5; b.children.slice(-2).forEach((wg, j) => { wg.rotation.x = Math.PI / 2 + (j ? .6 : -.6) * Math.sin(T * 140 + p) }) }
      cam = persp([1.45 - .08 * T / 8.4, .62, 3.1], [.15, .92, 1.45], 34); DOF = { focus: 1.9, aperture: .007, maxblur: .009 }
    }
    if (n === 13) {
      const o = only('g13', () => { const gg = new THREE.Group(); const wm = new THREE.MeshStandardMaterial({ map: M.concrete.map, color: '#8a8478', roughness: .9 }); const sf = shopfront(wm); sf.position.set(.3, 0, -3.2); gg.add(sf); const gd = guardian(M, { deploy: .35 }); gd.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); gd.position.set(-2.75, 0, -2.95); gg.add(gd); gg.userData.gd = gd
        const w = new THREE.Mesh(new THREE.CylinderGeometry(.004, .008, .45, 8), new THREE.MeshPhysicalMaterial({ color: '#cfe6ee', roughness: .05, transparent: true, opacity: .55 })); w.position.set(-1.42, .56, -2.75); w.scale.y = .8; gg.add(w); gg.userData.w = w; return gg })
      const on = ss(1.2, 1.8, T) * (1 - ss(5.6, 6.2, T)); o.userData.w.visible = on > .02; o.userData.w.scale.set(on, .8 * Math.max(.05, on), on); o.userData.w.position.y = .74 - .18 * Math.max(.05, on)
      const h = o.userData.gd.userData.head; h.rotation.z = -.35 + .3 * ss(6.4, 7.8, T); h.rotation.y = .25 * ss(6.4, 7.8, T)
      cam = persp([.2, .55, 4.4], [-.1, 1.35, -3], 40); DOF = { focus: 6.3, aperture: .003, maxblur: .005 }
      key.position.set(-12, 7, -16)
    }
  }
  if (name === 'S_street') {
    const o = open(); ground.visible = false; kit.group.visible = true
    o.rotation.y = -.35
    scene.background = kit.hdr; scene.backgroundBlurriness = .15; scene.environment = kit.env; scene.environmentIntensity = .5
    scene.fog = new THREE.FogExp2('#cfc3ad', .035); hemi.intensity = .35; key.color.set('#ffd9a8'); key.intensity = 2.6
    key.position.set(7, 4.5, -6); key.target.position.set(0, .8, 0); const sc = key.shadow.camera; sc.left = sc.bottom = -8; sc.right = sc.top = 8; sc.near = .5; sc.far = 40; sc.updateProjectionMatrix()
    rim.position.set(-5, 3, 5); rim.intensity = .4
    cam = persp([2.9, .75, 3.3], [.1, .95, 0], 32); renderer.toneMappingExposure = .72; bloom = .35
    DOF = { focus: 3.9, aperture: .005, maxblur: .008 }
  }
  if (name === 'G_scene') {
    const o = open(); if (!streetGrp) { streetGrp = street(); scene.add(streetGrp) } streetGrp.visible = true; ground.visible = false
    o.rotation.y = -.35
    scene.background = new THREE.Color('#c9cfc4'); scene.fog = new THREE.FogExp2('#c9cfc4', .045); hemi.intensity = .9; hemi.color.set('#dfe6dc'); key.color.set('#ffe6c4'); scene.environmentIntensity = .4
    key.position.set(6, 5, -4); key.target.position.set(0, .8, 0); const sc = key.shadow.camera; sc.left = sc.bottom = -6; sc.right = sc.top = 6; sc.near = .5; sc.far = 30; sc.updateProjectionMatrix()
    rim.position.set(-5, 3, 5); rim.intensity = .6
    cam = persp([2.6, .55, 3.0], [.1, .95, 0], 32); renderer.toneMappingExposure = .9; bloom = .3
    DOF = { focus: 3.8, aperture: .006, maxblur: .008 }
  }
  if (name === 'M_key') {
    only('mk', marsKey); ground.visible = false; scene.background = skyTex(); scene.fog = new THREE.FogExp2('#e3c49b', .00042)
    key.color.set('#ffe2b8'); hemi.intensity = .9; scene.environmentIntensity = .35
    key.position.set(-500, 300, -300); key.target.position.set(0, 0, 0); const sc = key.shadow.camera; sc.left = sc.bottom = -700; sc.right = sc.top = 700; sc.near = 1; sc.far = 2000; sc.updateProjectionMatrix()
    rim.position.set(100, 50, 100); cam = persp([30, 95, 545], [0, 120, -1500], 52); renderer.toneMappingExposure = .9; bloom = .3
  }
  if (ACC > 0) {
    // offline accumulation: subpixel AA + physical thin-lens DOF + soft sun shadows, averaged over ACC passes
    const lens = DOF; DOF = null
    const comp = composerFor(cam, bloom)
    const acc = document.createElement('canvas'); acc.width = W; acc.height = H; const ax = acc.getContext('2d')
    const p0 = cam.position.clone(), tgt = new THREE.Vector3(); cam.getWorldDirection(tgt)
    const focusPt = p0.clone().addScaledVector(tgt, lens ? lens.focus : 4)
    const right = new THREE.Vector3().crossVectors(tgt, cam.up).normalize(), up = new THREE.Vector3().crossVectors(right, tgt).normalize()
    const k0 = key.position.clone(), r = rng(77), apR = lens ? lens.aperture * 6 : 0
    for (let i = 0; i < ACC; i++) {
      const a = (i + .5) / ACC, ang = i * 2.39996, rad = Math.sqrt(a)
      cam.position.copy(p0).addScaledVector(right, Math.cos(ang) * rad * apR).addScaledVector(up, Math.sin(ang) * rad * apR); cam.lookAt(focusPt)
      cam.setViewOffset(W, H, r() - .5, r() - .5, W, H)
      key.position.copy(k0).add(new THREE.Vector3((r() - .5) * .35, (r() - .5) * .35, (r() - .5) * .35))
      comp.render(); ax.globalAlpha = 1 / (i + 1); ax.drawImage(renderer.domElement, 0, 0)
    }
    cam.clearViewOffset(); cam.position.copy(p0); key.position.copy(k0)
    return { url: acc.toDataURL('image/png'), info }
  }
  const comp = composerFor(cam, bloom)
  comp.render()
  return { url: renderer.domElement.toDataURL('image/png'), info }
}
window.ready = true
// ---- Blender export (2026-12-17): window.exportShot(name, t, part) -> {glb(base64), meta}
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
window.exportShot = async (name, t, part = 'all') => {
  ANIM_T = t; await window.shot(name)
  const camObj = window.__lastCam
  const root = new THREE.Group()
  const pick = []
  scene.children.forEach(o => { if (!o.visible || o.isLight || o === ground) return; pick.push(o) })
  const exp = new GLTFExporter()
  const glb = await new Promise((res, rej) => exp.parse(pick, res, rej, { binary: true, onlyVisible: true, maxTextureSize: 2048 }))
  const b64 = btoa(new Uint8Array(glb).reduce((s, x) => s + String.fromCharCode(x), ''))
  const meta = { cam: camObj ? { pos: camObj.position.toArray(), quat: camObj.quaternion.toArray(), fov: camObj.fov, aspect: camObj.aspect } : null,
    key: { pos: key.position.toArray(), target: key.target.position.toArray(), color: '#' + key.color.getHexString(), intensity: key.intensity },
    fog: scene.fog ? { color: '#' + scene.fog.color.getHexString(), density: scene.fog.density } : null, dof: DOF, exposure: renderer.toneMappingExposure }
  return { glb: b64, meta }
}
