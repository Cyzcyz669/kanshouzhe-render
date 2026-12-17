import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js'

const W = innerWidth, H = innerHeight
const P = new URLSearchParams(location.search)
const Q = parseFloat(P.get('q') || '1') // density scale

// ---------- utils ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const R = rng(2150)
const rr = (a, b) => a + (b - a) * R()
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const uTime = { value: 0 }

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.setSize(W, H); renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const fogCol = new THREE.Color('#e0c79c')
scene.fog = new THREE.FogExp2(fogCol, 0.016)
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 300)

// ---------- canvas textures ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); draw(g, w, h)
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4; return t
}
const leafTex = canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h)
  g.translate(w / 2, h / 2)
  g.beginPath(); g.moveTo(0, -58)
  g.bezierCurveTo(40, -30, 38, 30, 0, 60); g.bezierCurveTo(-38, 30, -40, -30, 0, -58)
  const gr = g.createLinearGradient(-40, 0, 40, 0); gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(.5, '#ffffff'); gr.addColorStop(1, '#c4c4c4')
  g.fillStyle = gr; g.fill()
  g.strokeStyle = 'rgba(120,120,120,.6)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -50); g.lineTo(0, 56); g.stroke()
  g.lineWidth = 1.2
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(0, i * 14); g.lineTo(26, i * 14 - 14); g.moveTo(0, i * 14); g.lineTo(-26, i * 14 - 14); g.stroke() }
})
function facadeTex(seed, tint) {
  const r = rng(seed)
  return canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = tint; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${r() * .035})`; g.fillRect(r() * w, r() * h, r() * 40, r() * 40) }
    const cols = 3 + (r() * 2 | 0), rows = 7, mx = 40, cw = (w - mx * 2) / cols, rh = h / rows
    for (let y = 0; y < rows; y++) {
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y * rh + rh - 14, w, 10) // floor slab line
      for (let x = 0; x < cols; x++) {
        const X = mx + x * cw + 14, Y = y * rh + 30, ww = cw - 28, hh = rh - 70
        g.fillStyle = '#20262a'; g.fillRect(X, Y, ww, hh)
        const gr = g.createLinearGradient(X, Y, X + ww, Y + hh); gr.addColorStop(0, 'rgba(160,190,200,.35)'); gr.addColorStop(1, 'rgba(30,40,45,.1)')
        g.fillStyle = gr; g.fillRect(X, Y, ww, hh)
        if (r() < .35) { g.fillStyle = 'rgba(10,12,12,.85)'; g.fillRect(X, Y, ww, hh) } // broken / dark
        g.strokeStyle = 'rgba(70,70,65,.9)'; g.lineWidth = 5; g.strokeRect(X, Y, ww, hh)
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X - 4, Y + hh + 4, ww + 8, 8)
        // rain streaks
        for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(40,45,35,${r() * .18})`; g.fillRect(X + r() * ww, Y + hh + 10, 3 + r() * 6, r() * rh * .9) }
      }
    }
    // moss from bottom
    const gr = g.createLinearGradient(0, h, 0, h * .6); gr.addColorStop(0, 'rgba(70,95,40,.55)'); gr.addColorStop(1, 'rgba(70,95,40,0)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
  })
}
const facades = [facadeTex(1, '#b9ab95'), facadeTex(2, '#a7a092'), facadeTex(3, '#c2b39a'), facadeTex(4, '#9a958a')]
const groundTex = canvasTex(1024, 1024, (g, w, h) => {
  const r = rng(77)
  g.fillStyle = '#6a675c'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 9000; i++) { const v = 60 + r() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v - 5},.25)`; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3) }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${75 + r() * 30},${100 + r() * 30},${42},${.35 + r() * .4})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 90, 10 + r() * 50, r() * 3, 0, 7); g.fill() }
  g.strokeStyle = 'rgba(25,25,20,.7)'
  for (let i = 0; i < 40; i++) { let x = r() * w, y = r() * h; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 12; k++) { x += (r() - .5) * 50; y += (r() - .5) * 50; g.lineTo(x, y) } g.stroke() }
  // faded lane mark
  g.fillStyle = 'rgba(220,210,180,.22)'; for (let y = 0; y < h; y += 160) g.fillRect(w / 2 - 6, y, 12, 90)
})
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(2, 6)
const beamTex = canvasTex(64, 256, (g, w, h) => {
  const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gx; g.fillRect(0, 0, w, h)
  g.globalCompositeOperation = 'destination-in'
  const gy = g.createLinearGradient(0, 0, 0, h); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(.25, 'rgba(0,0,0,1)'); gy.addColorStop(.8, 'rgba(0,0,0,.6)'); gy.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gy; g.fillRect(0, 0, w, h)
}, false)

// ---------- lights & sky ----------
const sunDir = new THREE.Vector3(-0.35, 0.42, -1).normalize()
const sun = new THREE.DirectionalLight('#ffcf8a', 3.8)
sun.position.copy(sunDir).multiplyScalar(40); sun.target.position.set(0, 0, -2)
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 100 })
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3
scene.add(sun, sun.target)
scene.add(new THREE.HemisphereLight('#b9d3dc', '#4f6a30', 1.0))

const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: sunDir } },
  vertexShader: `varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 sunDir; varying vec3 vd;
  void main(){ float h = clamp(vd.y,0.,1.);
    vec3 c = mix(vec3(1.0,0.84,0.66), vec3(0.55,0.70,0.80), pow(h,0.55));
    float s = max(dot(vd,sunDir),0.);
    c += vec3(1.0,0.75,0.45)*pow(s,8.)*0.6 + vec3(1.0,0.9,0.7)*pow(s,400.)*6.;
    gl_FragColor = vec4(c,1.); }`
}))
scene.add(sky)

// ---------- wind injection ----------
function windify(mat, amp, flutter) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3]);
      #else
      vec3 ip = vec3(0.);
      #endif
      float hf = ${flutter ? '1.0' : 'clamp(position.y,0.,1.)'};
      float ph = ip.x*0.7 + ip.z*0.5;
      transformed.x += (sin(uTime*1.3+ph)*0.6 + sin(uTime*3.1+ph*2.3)*0.4) * ${amp.toFixed(3)} * hf;
      transformed.z += cos(uTime*1.1+ph*1.3) * ${(amp * 0.6).toFixed(3)} * hf;
      transformed.y += sin(uTime*2.3+ph*3.1) * ${(amp * 0.3).toFixed(3)} * hf;`)
  }
  return mat
}

// ---------- leaves (one big instanced mesh) ----------
const leafGeo = new THREE.PlaneGeometry(1, 1)
const leafMat = windify(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.65, metalness: 0, emissive: '#2a3a10', emissiveIntensity: 0.25 }), 0.045, true)
const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.5 })
const leafList = [] // {p, s, rx, ry, rz, c}
const greens = ['#4d6b22', '#5f7f2a', '#3f5a1e', '#6f8f33', '#839c3a', '#56722b', '#2f4a1a', '#9aa845']
function addLeaf(p, s, col, normal) {
  const m = new THREE.Object3D(); m.position.copy(p)
  if (normal) { m.lookAt(p.clone().add(normal)); m.rotateZ(rr(0, 6.28)); m.rotateX(rr(-0.7, 0.7)); m.rotateY(rr(-0.7, 0.7)) }
  else m.rotation.set(rr(0, 6.28), rr(0, 6.28), rr(0, 6.28))
  m.scale.set(s * 0.7, s, s); m.updateMatrix()
  leafList.push({ m: m.matrix.clone(), c: new THREE.Color(col || greens[R() * greens.length | 0]).multiplyScalar(rr(0.8, 1.15)) })
}
function buildLeaves() {
  const im = new THREE.InstancedMesh(leafGeo, leafMat, leafList.length)
  leafList.forEach((l, i) => { im.setMatrixAt(i, l.m); im.setColorAt(i, l.c) })
  im.castShadow = true; im.receiveShadow = true; im.customDepthMaterial = leafDepth
  im.frustumCulled = false
  scene.add(im); return im
}

// ---------- ground ----------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 90), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 }))
ground.rotation.x = -Math.PI / 2; ground.position.z = -25; ground.receiveShadow = true; scene.add(ground)
const curbMat = new THREE.MeshStandardMaterial({ color: '#8a857a', roughness: 0.9 })
for (const sx of [-1, 1]) {
  const walk = new THREE.Mesh(new THREE.BoxGeometry(3, 0.15, 90), new THREE.MeshStandardMaterial({ color: '#7d786c', roughness: 0.95 }))
  walk.position.set(sx * 5.5, 0.075, -25); walk.receiveShadow = true; walk.castShadow = true; scene.add(walk)
}

// ---------- buildings ----------
const blds = []
for (const sx of [-1, 1]) {
  let z = 16
  while (z > -70) {
    const w = rr(5, 9), d = rr(8, 12), h = rr(9, 24) * (z < -10 ? 1.1 : 1)
    const tex = facades[R() * 4 | 0].clone(); tex.needsUpdate = true
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(w / 6, h / 12)
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
    const b = new THREE.Mesh(new THREE.BoxGeometry(d, h, w - 0.3), mat)
    b.position.set(sx * (7 + d / 2), h / 2, z - w / 2); b.castShadow = b.receiveShadow = true; scene.add(b)
    blds.push({ sx, x: sx * 7, z0: z - w + 0.15, z1: z - 0.15, h })
    // broken roof chunk
    if (R() < 0.5) { const c = new THREE.Mesh(new THREE.BoxGeometry(d * 0.5, rr(1, 3), w * 0.4), mat); c.position.set(sx * (7 + d * 0.7), h + 0.8, z - w * rr(0.3, 0.7)); c.rotation.set(rr(-.2, .2), 0, rr(-.15, .15)); c.castShadow = true; scene.add(c) }
    z -= w
  }
}
// vines on facades + hanging strands + roof bushes
const tmp = new THREE.Vector3()
for (const b of blds) {
  const n = new THREE.Vector3(-b.sx, 0, 0)
  const area = (b.z1 - b.z0) * b.h
  const count = Math.floor(area * 22 * Q)
  // a few vertical vine strips
  const strips = Array.from({ length: 3 + (R() * 3 | 0) }, () => ({ z: rr(b.z0, b.z1), w: rr(0.6, 2.2), top: rr(0.3, 1.0) }))
  for (let i = 0; i < count; i++) {
    const y = Math.pow(R(), 1.8) * b.h
    let z = rr(b.z0, b.z1)
    const st = strips[R() * strips.length | 0]
    if (R() < 0.6) { z = st.z + (R() - .5) * st.w; if (y > st.top * b.h) continue } else if (y > 2.2 + R() * 2) continue
    tmp.set(b.x - b.sx * rr(0.02, 0.1), y + 0.05, z)
    addLeaf(tmp, rr(0.12, 0.26), null, n)
  }
  // roof greenery
  for (let i = 0; i < 260 * Q; i++) { tmp.set(b.x + b.sx * rr(0, 3), b.h + rr(0, 1.2), rr(b.z0, b.z1)); addLeaf(tmp, rr(0.25, 0.45)) }
  // hanging strands from roof edge
  for (let k = 0; k < 4; k++) {
    const z = rr(b.z0, b.z1), len = rr(2, b.h * 0.6)
    for (let y = 0; y < len; y += 0.09) { tmp.set(b.x - b.sx * rr(0.05, 0.3), b.h - y, z + Math.sin(y * 2) * 0.1 + rr(-.12, .12)); addLeaf(tmp, rr(0.1, 0.2), null, n) }
  }
}

// ---------- trees ----------
const barkMat = new THREE.MeshStandardMaterial({ color: '#4a3f33', roughness: 0.95 })
function tree(base, height, spread, seedLean) {
  const ends = []
  function branch(p0, dir, len, rad, depth) {
    const p1 = p0.clone().add(dir.clone().multiplyScalar(len))
    const mid = p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(rr(-.3, .3), rr(-.1, .2), rr(-.3, .3)).multiplyScalar(len * 0.3))
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1)
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, rad, 7, false), barkMat)
    tube.castShadow = tube.receiveShadow = true; scene.add(tube)
    const j = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.02, 8, 6), barkMat); j.position.copy(p0); scene.add(j)
    if (depth === 4) { const fl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.9, 0.8, 10), barkMat); fl.position.copy(p0).y += 0.4; fl.castShadow = true; scene.add(fl) }
    if (depth === 0) { ends.push(p1); return }
    const nb = depth >= 3 ? 2 : 3
    for (let i = 0; i < nb; i++) {
      const d = dir.clone().add(new THREE.Vector3(rr(-1, 1), rr(0.1, 0.8), rr(-1, 1)).multiplyScalar(spread)).normalize()
      branch(p1, d, len * rr(0.6, 0.78), rad * 0.62, depth - 1)
    }
    if (depth < 3) ends.push(p1)
  }
  branch(base, new THREE.Vector3(seedLean, 1, 0).normalize(), height * 0.42, height * 0.035, 4)
  for (const e of ends) {
    const r = rr(1.0, 1.6), n = Math.floor(320 * Q)
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rr(-1, 1), rr(-0.6, 1), rr(-1, 1)); if (v.length() > 1) { i--; continue }
      addLeaf(e.clone().add(v.multiplyScalar(r)), rr(0.22, 0.38))
    }
  }
}
tree(new THREE.Vector3(-4.6, 0, -5), 10, 0.55, 0.15)
tree(new THREE.Vector3(1.8, 0, -17), 13, 0.6, -0.1)
tree(new THREE.Vector3(4.9, 0, 9.5), 9, 0.5, -0.25)
tree(new THREE.Vector3(-3.5, 0, -30), 12, 0.6, 0.1)

// ---------- hedge ----------
const hedgeC = new THREE.Vector3(3.0, 0.55, 3.05)
for (let i = 0; i < 2600 * Q; i++) {
  const u = rr(0, 6.28), v = Math.acos(rr(-0.6, 1)), r = rr(0.85, 1.0)
  const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 0.75 * r, Math.cos(v) * 0.6 * r, Math.sin(v) * Math.sin(u) * 1.4 * r).add(hedgeC)
  addLeaf(p, rr(0.08, 0.13), ['#3f6a22', '#4f7a2a', '#5d8a30', '#36591c'][R() * 4 | 0])
}
// flowers on hedge
const flowerMat = new THREE.MeshStandardMaterial({ color: '#fff6e2', roughness: 0.5, emissive: '#3a3020', emissiveIntensity: 0.3 })
const flowerGeo = new THREE.IcosahedronGeometry(0.012, 0)
const fl = new THREE.InstancedMesh(flowerGeo, flowerMat, 80); const o = new THREE.Object3D()
for (let i = 0; i < 80; i++) { const u = rr(0, 6.28), v = Math.acos(rr(-0.2, 1)); o.position.set(Math.sin(v) * Math.cos(u) * 0.78, Math.cos(v) * 0.63, Math.sin(v) * Math.sin(u) * 1.45).add(hedgeC); o.updateMatrix(); fl.setMatrixAt(i, o.matrix) }
scene.add(fl)

// ---------- grass ----------
{
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5,0,0, 0.5,0,0, -0.32,0.5,0.06, 0.32,0.5,0.06, 0,1,0.22], 3))
  g.setIndex([0,1,2, 1,3,2, 2,3,4])
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0.3,1, 0,0.3,1, 0,0.4,1, 0,0.4,1, 0,0.6,1], 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute([.35,.35,.3, .35,.35,.3, .7,.7,.65, .7,.7,.65, 1,1,1], 3))
  const mat = windify(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: '#1c2a08', emissiveIntensity: 0.3 }), 0.06, false)
  const N = Math.floor(90000 * Q)
  const im = new THREE.InstancedMesh(g, mat, N); const o = new THREE.Object3D(); const c = new THREE.Color()
  let k = 0
  while (k < N) {
    const x = rr(-7, 7), z = rr(-45, 15)
    const edge = Math.max(0, (Math.abs(x) - 2.2) / 4.8)
    const crack = Math.abs(Math.sin(z * 0.9 + x * 0.6)) > 0.93 ? 0.7 : 0
    if (R() > edge * 0.9 + crack + 0.22) continue
    o.position.set(x, Math.abs(x) > 4 ? 0.15 : 0, z); o.rotation.set(rr(-.2, .2), rr(0, 6.28), rr(-.25, .25))
    const h = rr(0.12, 0.45) * (0.6 + edge); o.scale.set(rr(0.012, 0.025), h, 1); o.updateMatrix(); im.setMatrixAt(k, o.matrix)
    c.set(['#6c8a2e', '#859a3a', '#a0a24a', '#5a7a26', '#b8ad5a'][R() * 5 | 0]); im.setColorAt(k, c); k++
  }
  im.receiveShadow = true; im.frustumCulled = false; scene.add(im)
}
// small wild flowers in grass
{
  const N = 700; const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.018, 0), new THREE.MeshStandardMaterial({ roughness: .6 }), N)
  const o = new THREE.Object3D(); const c = new THREE.Color(); let k = 0
  while (k < N) { const x = rr(-7, 7), z = rr(-30, 14); if (Math.abs(x) < 3.4 && R() > .1) continue
    o.position.set(x, rr(0.2, 0.5) + (Math.abs(x) > 4 ? .15 : 0), z); o.updateMatrix(); im.setMatrixAt(k, o.matrix)
    c.set(['#f4efe0', '#f2d46a', '#e9e1f3', '#f6c9a8'][R() * 4 | 0]); im.setColorAt(k, c); k++ }
  scene.add(im)
}

// ---------- robot ----------
const robot = new THREE.Group(); scene.add(robot)
const paint = new THREE.MeshStandardMaterial({ color: '#e6dfcf', roughness: 0.55, metalness: 0.05 })
const ochre = new THREE.MeshStandardMaterial({ color: '#c98a3a', roughness: 0.6 })
const dark = new THREE.MeshStandardMaterial({ color: '#2b2d2c', roughness: 0.8, metalness: 0.2 })
const metal = new THREE.MeshStandardMaterial({ color: '#9b9890', roughness: 0.4, metalness: 0.8 })
const glass = new THREE.MeshStandardMaterial({ color: '#0b1214', roughness: 0.08, metalness: 0.3 })
const glow = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fe6d8', emissiveIntensity: 2.2 })
const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
for (const zz of [-0.24, 0.24]) {
  add(robot, new RoundedBoxGeometry(0.72, 0.24, 0.16, 3, 0.08), dark, 0, 0.12, zz)
  for (let i = -1; i <= 1; i++) { const wh = add(robot, new THREE.CylinderGeometry(0.075, 0.075, 0.17, 16), metal, i * 0.24, 0.12, zz); wh.rotation.x = Math.PI / 2 }
}
const body = add(robot, new RoundedBoxGeometry(0.56, 0.46, 0.46, 4, 0.07), paint, 0, 0.5, 0)
add(robot, new RoundedBoxGeometry(0.565, 0.06, 0.465, 2, 0.02), ochre, 0, 0.4, 0)
// little number plate
add(robot, new THREE.BoxGeometry(0.12, 0.06, 0.005), dark, 0.05, 0.56, 0.233)
// basket on back with clippings
const basket = add(robot, new THREE.CylinderGeometry(0.15, 0.12, 0.2, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: .9, side: THREE.DoubleSide }), -0.2, 0.83, 0)
const neck = add(robot, new THREE.CylinderGeometry(0.035, 0.045, 0.12, 10), metal, 0.08, 0.78, 0)
const headPivot = new THREE.Group(); headPivot.position.set(0.08, 0.84, 0); robot.add(headPivot)
const head = add(headPivot, new RoundedBoxGeometry(0.3, 0.2, 0.26, 4, 0.06), paint, 0, 0.1, 0)
const lens = add(headPivot, new THREE.CylinderGeometry(0.065, 0.07, 0.04, 24), glass, 0.15, 0.1, 0); lens.rotation.z = Math.PI / 2
const ring = add(headPivot, new THREE.TorusGeometry(0.055, 0.007, 8, 32), glow, 0.172, 0.1, 0); ring.rotation.y = Math.PI / 2
const pupil = add(headPivot, new THREE.CircleGeometry(0.02, 16), glow, 0.171, 0.1, 0); pupil.rotation.y = Math.PI / 2
add(headPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), metal, -0.08, 0.26, 0.06)
const led = add(headPivot, new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb860', emissiveIntensity: 3 }), -0.08, 0.335, 0.06)
// arm
const shoulder = new THREE.Group(); shoulder.position.set(0.2, 0.62, 0.25); robot.add(shoulder)
add(shoulder, new THREE.SphereGeometry(0.05, 12, 10), metal, 0, 0, 0)
const upper = new THREE.Group(); shoulder.add(upper)
add(upper, new THREE.CylinderGeometry(0.028, 0.03, 0.3, 10), paint, 0, 0.15, 0)
const elbow = new THREE.Group(); elbow.position.y = 0.3; upper.add(elbow)
add(elbow, new THREE.SphereGeometry(0.04, 10, 8), metal, 0, 0, 0)
add(elbow, new THREE.CylinderGeometry(0.022, 0.026, 0.28, 10), paint, 0, 0.14, 0)
const wrist = new THREE.Group(); wrist.position.y = 0.28; elbow.add(wrist)
const bladeA = new THREE.Group(), bladeB = new THREE.Group(); wrist.add(bladeA, bladeB)
add(bladeA, new THREE.BoxGeometry(0.012, 0.14, 0.03), metal, 0, 0.07, 0)
add(bladeB, new THREE.BoxGeometry(0.012, 0.14, 0.03), metal, 0, 0.07, 0)
const RY = -0.6; robot.rotation.y = RY; robot.position.set(1.95, 0, 2.2)
const toLocal = (v) => v.applyQuaternion(robot.quaternion.clone().invert())

// clippings in basket
for (let i = 0; i < 70; i++) { if (!window._clip) { window._clip = new THREE.InstancedMesh(leafGeo, leafMat, 70); window._clip.castShadow = true; robot.add(window._clip); window._ci = 0 }
  const o2 = new THREE.Object3D(); o2.position.set(-0.2 + rr(-.1, .1), 0.93 + rr(-.03, .06), rr(-.1, .1)); o2.rotation.set(rr(0,6),rr(0,6),rr(0,6)); o2.scale.setScalar(rr(0.07, 0.11)); o2.updateMatrix(); window._clip.setMatrixAt(window._ci, o2.matrix); window._clip.setColorAt(window._ci++, new THREE.Color(['#4f7a2a', '#6a8f33', '#8a9a3a'][R() * 3 | 0])) }

// falling snipped leaves (animated)
const snipLeaves = []
{
  const mat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, color: '#5d8a30', roughness: .7 })
  for (let s = 0; s < 6; s++) for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(leafGeo, mat); m.scale.setScalar(0.1); m.castShadow = true; m.visible = false; scene.add(m)
    snipLeaves.push({ m, t0: 0.9 + s * 1.15, vx: rr(-0.25, 0.1), vz: rr(-0.2, 0.2), spin: rr(2, 6), ph: rr(0, 6) })
  }
}

// ---------- seed drone ----------
const drone = new THREE.Group(); scene.add(drone)
add(drone, new THREE.CylinderGeometry(0.22, 0.26, 0.09, 20), paint, 0, 0, 0)
add(drone, new THREE.CylinderGeometry(0.265, 0.265, 0.02, 20), ochre, 0, -0.02, 0)
const rotors = []
for (let i = 0; i < 4; i++) {
  const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38
  const armM = add(drone, new THREE.BoxGeometry(0.3, 0.02, 0.03), dark, x * 0.55, 0, z * 0.55); armM.rotation.y = -a
  const r = add(drone, new THREE.CylinderGeometry(0.15, 0.15, 0.005, 20), new THREE.MeshStandardMaterial({ color: '#222', transparent: true, opacity: 0.35 }), x, 0.04, z); rotors.push(r)
}
add(drone, new THREE.SphereGeometry(0.09, 14, 10), glass, 0, -0.12, 0)
add(drone, new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fe6d8', emissiveIntensity: 3 }), 0.24, 0, 0)
const seeds = []
{
  const mat = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#806a40', emissiveIntensity: 0.6 })
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), mat); scene.add(m); seeds.push({ m, t0: 8.6 + i * 0.07, dx: rr(-.15, .15), dz: rr(-.15, .15) }) }
}
function dronePos(t) { const u = (t - 7.4) / 5.2; return new THREE.Vector3(lerp(6.5, -5, u), 3.3 - u * 0.7 + Math.sin(u * 3) * 0.12, lerp(-3.5, 3.5, u)) }

// ---------- butterfly ----------
const bfly = new THREE.Group(); scene.add(bfly)
const wingTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(32, 24, 26, 20, 0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(26, 46, 14, 14, -0.3, 0, 7); g.fill(); g.fillStyle = 'rgba(40,60,90,.5)'; g.beginPath(); g.ellipse(30, 22, 6, 5, 0, 0, 7); g.fill() })
const wingMat = new THREE.MeshStandardMaterial({ map: wingTex, alphaTest: 0.5, side: THREE.DoubleSide, color: '#bfe3ff', emissive: '#4a7aa8', emissiveIntensity: 0.55, roughness: .5 })
const wL = new THREE.Group(), wR = new THREE.Group(); bfly.add(wL, wR)
const wg = new THREE.PlaneGeometry(0.07, 0.07); wg.translate(0.035, 0, 0); wg.rotateX(-Math.PI / 2)
const wl = new THREE.Mesh(wg, wingMat); wL.add(wl); const wr = new THREE.Mesh(wg, wingMat); wr.scale.x = -1; wR.add(wr)
bfly.scale.setScalar(1.8)
const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 6), dark); bBody.rotation.x = Math.PI / 2; bfly.add(bBody)

// ---------- pollen motes ----------
const motes = (() => {
  const N = 1400, pos = new Float32Array(N * 3), base = []
  for (let i = 0; i < N; i++) base.push([rr(-5, 5), rr(0.2, 5), rr(-12, 13), rr(0, 6.28)])
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const sprite = canvasTex(32, 32, (c, w, h) => { const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32) })
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.022, map: sprite, color: '#ffe7b8', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(m); return { g, base, pos }
})()

// ---------- light shafts ----------
const shafts = []
for (const [x, z, w, op] of [[-1.5, -3, 1.6, .10], [2.2, -9, 2.4, .08], [-0.5, 4, 1.2, .07], [0.8, -20, 3, .06]]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 26), new THREE.MeshBasicMaterial({ map: beamTex, color: '#ffd9a0', transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))
  m.position.set(x, 0, z).add(sunDir.clone().multiplyScalar(11))
  m.lookAt(m.position.clone().add(sunDir)); m.rotateX(Math.PI / 2) // long axis along sun dir
  m.rotateY(rr(-0.3, 0.3))
  scene.add(m); shafts.push(m)
}

// ambient drifting leaves
const drift = []
{
  const mat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, color: '#b9a04a', roughness: .7 })
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(leafGeo, mat); m.scale.setScalar(rr(.08, .13)); scene.add(m); drift.push({ m, x: rr(-5, 5), y0: rr(3, 9), z: rr(-14, 10), sp: rr(.25, .45), ph: rr(0, 6) }) }
}

buildLeaves()

// ---------- post ----------
const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.6, 0.92))
composer.addPass(new OutputPass())
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSeed; uniform vec2 uRes; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uSeed*13.7)*43758.5453); }
  void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb;
    float l = dot(c,vec3(.299,.587,.114));
    c = mix(vec3(l), c, 1.06);
    c += vec3(-0.005,0.012,0.018)*(1.-smoothstep(0.,.5,l));
    c *= mix(vec3(1.),vec3(1.035,1.0,.95),smoothstep(.4,1.,l));
    vec2 d = vUv-.5; c *= 1.-dot(d,d)*0.75;
    c += (h(vUv*uRes)-.5)*0.035;
    gl_FragColor = vec4(c,1.); }`
})
composer.addPass(grade)
composer.addPass(new SMAAPass(W, H))

// ---------- animation ----------
const camKeys = [ // t, pos, target
  [0, [-0.7, 1.35, 14.5], [0.2, 2.2, -10]],
  [4, [-0.5, 1.28, 12.2], [0.6, 1.8, -6]],
  [11, [0.6, 1.02, 5.7], [1.6, 0.8, 1.6]],
  [20, [0.66, 1.0, 5.45], [1.68, 0.82, 1.62]]
]
function camAt(t) {
  let i = 0; while (i < camKeys.length - 2 && t > camKeys[i + 1][0]) i++
  const a = camKeys[i], b = camKeys[i + 1]
  const u = ss(a[0], b[0], t)
  const p = new THREE.Vector3(...a[1]).lerp(new THREE.Vector3(...b[1]), u)
  const tg = new THREE.Vector3(...a[2]).lerp(new THREE.Vector3(...b[2]), u)
  // handheld breathing
  p.y += Math.sin(t * 0.9) * 0.008; p.x += Math.sin(t * 0.6 + 1) * 0.01
  camera.position.copy(p); camera.lookAt(tg)
}
function bflyPos(t) {
  // flutter path from left-front to robot head
  const land = new THREE.Vector3(2.37, 1.05, 2.42)
  const start = new THREE.Vector3(-1.5, 1.8, 4.5)
  const u = ss(12.8, 16.2, t)
  const p = start.clone().lerp(land, u)
  const k = 1 - u
  p.x += Math.sin(t * 5.1) * 0.25 * k; p.y += Math.sin(t * 7.3) * 0.18 * k + Math.sin(t * 2) * 0.2 * k; p.z += Math.cos(t * 4.2) * 0.2 * k
  return p
}

window.renderAt = (t, fmt = 'image/jpeg') => {
  uTime.value = t
  // robot roll forward 11-13
  const roll = -ss(11.2, 13.0, t) * 0.3
  robot.position.set(1.95 + Math.cos(RY) * roll, 0, 2.2 - Math.sin(RY) * roll)
  // arm: reach & snip 0.5-7, retract 7-8.2
  const reach = ss(0.2, 1.0, t) * (1 - ss(6.9, 8.2, t))
  const sweep = Math.sin(t * 0.9) * 0.25
  shoulder.rotation.set(0, 0, 0)
  upper.rotation.z = lerp(-2.75, -1.35, reach) // forward (toward +x)
  upper.rotation.x = lerp(0, sweep - 0.15, reach)
  elbow.rotation.z = lerp(-2.3, -0.35 + Math.sin(t * 1.7) * 0.08 * reach, reach)
  const snipPhase = ((t - 0.9) % 1.15) / 1.15
  const open = t > 0.9 && t < 7.2 ? (snipPhase < 0.6 ? ss(0, 0.6, snipPhase) : 1 - ss(0.6, 0.72, snipPhase)) : 0.15
  bladeA.rotation.x = open * 0.45; bladeB.rotation.x = -open * 0.45
  // head
  let yaw = 0, pitch = 0
  yaw += reach * -0.15
  pitch += reach * -0.25 // look down at hedge
  // follow drone 8-11.5
  const look = ss(7.8, 8.8, t) * (1 - ss(11, 12, t))
  if (look > 0) {
    const dp = dronePos(t), hp = new THREE.Vector3(); headPivot.getWorldPosition(hp)
    const v = toLocal(dp.sub(hp))
    const dy = Math.atan2(-v.z, v.x), dpch = Math.atan2(v.y, Math.hypot(v.x, v.z))
    yaw = lerp(yaw, dy, look); pitch = lerp(pitch, Math.min(dpch, 1.1), look)
  }
  // butterfly attention 14-16, then gentle head tilt (cute) 17-20
  const watch = ss(13.6, 14.6, t) * (1 - ss(15.6, 16.4, t))
  if (watch > 0) { const bp = bflyPos(t), hp = new THREE.Vector3(); headPivot.getWorldPosition(hp); const v = toLocal(bp.sub(hp)); yaw = lerp(yaw, Math.atan2(-v.z, v.x), watch * .8); pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)), watch * .8) }
  const toCam = ss(16.6, 17.6, t)
  if (toCam > 0) { const hp = new THREE.Vector3(); headPivot.getWorldPosition(hp); const v = toLocal(camera.position.clone().sub(hp)); yaw = lerp(yaw, Math.atan2(-v.z, v.x) * 0.75, toCam); pitch = lerp(pitch, Math.atan2(v.y, Math.hypot(v.x, v.z)) * 0.6, toCam) }
  const tilt = ss(17.8, 18.6, t) * 0.24
  headPivot.rotation.set(tilt, yaw, pitch, 'YZX')
  // blink at 18.3
  const blink = Math.abs(t - 18.3) < 0.09 ? 0.1 : 1
  pupil.scale.set(1, blink, 1); ring.scale.set(1, 1, 1)
  led.material.emissiveIntensity = 2 + Math.sin(t * 3) * 1.2
  robot.updateMatrixWorld(true)

  // snipped leaves
  for (const s of snipLeaves) {
    const dt = t - s.t0
    if (dt < 0 || dt > 2.2) { s.m.visible = false; continue }
    s.m.visible = true
    const wp = new THREE.Vector3(); wrist.getWorldPosition(wp)
    if (!s.p0 || dt < 0.02) s.p0 = wp.clone()
    s.m.position.set(s.p0.x + s.vx * dt + Math.sin(dt * 4 + s.ph) * 0.05, Math.max(0.01, s.p0.y - 0.35 * dt * dt - 0.15 * dt), s.p0.z + s.vz * dt)
    s.m.rotation.set(dt * s.spin, s.ph + dt * 2, dt * s.spin * 0.5)
  }
  // drone
  const dvis = t > 7.4 && t < 12.6
  drone.visible = dvis
  if (dvis) { drone.position.copy(dronePos(t)); drone.rotation.set(0.12, Math.PI * 0.75, 0.06); rotors.forEach((r, i) => r.rotation.y = t * 60 + i) }
  for (const s of seeds) { const dt = t - s.t0; s.m.visible = dt > 0 && dt < 4; if (s.m.visible) { const p0 = dronePos(s.t0); s.m.position.set(p0.x + s.dx * dt + Math.sin(dt * 3 + s.dz * 20) * .1, p0.y - 0.12 - dt * 0.9, p0.z + s.dz * dt) } }
  // butterfly
  bfly.visible = t > 12.6
  if (bfly.visible) {
    const p = bflyPos(t); const p2 = bflyPos(t + 0.05)
    // after landing, ride the head
    if (t > 16.2) { const hp = new THREE.Vector3(0, 0.205, 0.02); headPivot.localToWorld(hp); p.copy(hp); bfly.quaternion.copy(new THREE.Quaternion().setFromRotationMatrix(headPivot.matrixWorld)) }
    else { bfly.position.copy(p); bfly.lookAt(p2) }
    bfly.position.copy(p)
    const landed = ss(15.9, 16.3, t)
    const flap = landed > 0.5 ? (0.35 + 0.35 * Math.max(0, Math.sin(t * 2.2)) ** 6) : Math.sin(t * 38) * 0.9
    wL.rotation.z = flap; wR.rotation.z = -flap
  }
  // motes
  for (let i = 0; i < motes.base.length; i++) { const b = motes.base[i]; motes.pos[i * 3] = b[0] + Math.sin(t * 0.3 + b[3]) * 0.4 + t * 0.04; motes.pos[i * 3 + 1] = b[1] + Math.sin(t * 0.25 + b[3] * 2) * 0.3; motes.pos[i * 3 + 2] = b[2] + Math.cos(t * 0.2 + b[3]) * 0.3 }
  motes.g.attributes.position.needsUpdate = true
  // drifting leaves
  for (const d of drift) { const y = d.y0 - ((t * d.sp + d.ph) % 9); d.m.visible = y > 0; d.m.position.set(d.x + Math.sin(t * 1.3 + d.ph) * .5 + t * .05, y, d.z + Math.cos(t + d.ph) * .3); d.m.rotation.set(t * 2 + d.ph, t * 1.3, t * .7) }

  camAt(t)
  grade.uniforms.uSeed.value = (t * 30) % 97
  composer.render()
  return renderer.domElement.toDataURL(fmt, 0.94)
}
window.leafCount = leafList.length
window.ready = true
