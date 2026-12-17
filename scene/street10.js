// Shot 10 set: overgrown street, stylized-real. Ideas from norio/tokyo-platform (MIT): patina.ts cracks/streaks,
// overgrowth.ts leaf strands with stems, Poly Haven CC0 surfaces + HDR sky.
import * as THREE from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
const TL = new THREE.TextureLoader()
const ld = async (f, rep = 1, srgb = true) => { const t = await TL.loadAsync('/tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
function R(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
export const PAL = [0x89ad2b, 0x3b701d, 0x86ae26, 0x6f9a2a, 0x548e14, 0x639d2a, 0x287133, 0x4c8f23, 0x3f6b26].map(c => new THREE.Color(c))

// ---------- robot grime: world-space mud from the ground up, oil streaks, edge wear ----------
const NOISE = `
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`
export function grime(mats) {
  for (const m of mats) {
    m.onBeforeCompile = s => {
      s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed,1.)).xyz;')
      s.fragmentShader = 'varying vec3 vWP;\n' + NOISE + '\n' + s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float gn = n3(vWP*14.)*.6 + n3(vWP*55.)*.4;
          float mud = smoothstep(.62, .02, vWP.y + (gn-.5)*.35);
          float splash = smoothstep(.72, .9, n3(vWP*26.)) * smoothstep(.95, .3, vWP.y);
          float oil = smoothstep(.70, .93, n3(vec3(vWP.x*30., vWP.y*2.5, vWP.z*30.))) * smoothstep(.3, .9, vWP.y);
          float dust = smoothstep(.35, .8, n3(vWP*6.)) * .45 + smoothstep(.6,.9,n3(vWP*40.))*.15;
          vec3 mudC = mix(vec3(.20,.15,.10), vec3(.33,.27,.19), n3(vWP*90.));
          diffuseColor.rgb = mix(diffuseColor.rgb, mudC, clamp(mud*.92 + splash*.6, 0., 1.));
          diffuseColor.rgb *= 1. - oil*.6;
          float scr = smoothstep(.93,.99,n3(vec3(vWP.x*160.,vWP.y*9.,vWP.z*160.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.63,.62), scr*.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.52,.45), dust*.5);
          float wear = mud + splash*.5;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .95, clamp(wear,0.,1.)); roughnessFactor = mix(roughnessFactor, .2, oil*.6);')
      if (s.fragmentShader.includes('#include <clearcoat_normal_fragment_begin>')) {} // keep coat
    }
    m.customProgramCacheKey = () => 'grime'; m.needsUpdate = true
  }
}

// ---------- facade patina: concrete photo + cracks + rain streaks + rust runs + moss base ----------
function facadeTex(img, w, h, wins, r) {
  const ppm = 64, W = Math.round(w * ppm), H = Math.round(h * ppm)
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')
  for (let yy = 0; yy < H; yy += 512) for (let xx = 0; xx < W; xx += 512) x.drawImage(img, xx, yy, 512, 512)
  x.fillStyle = `rgba(${200 + r() * 30},${190 + r() * 25},${170 + r() * 20},.18)`; x.fillRect(0, 0, W, H)
  // broad weather blotches
  for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(r() * W, r() * H, 0, 0, 0, 1); const px = r() * W, py = r() * H, rad = 60 + r() * 260; const gg = x.createRadialGradient(px, py, 0, px, py, rad); gg.addColorStop(0, `rgba(40,42,35,${.08 + r() * .12})`); gg.addColorStop(1, 'rgba(40,42,35,0)'); x.fillStyle = gg; x.fillRect(px - rad, py - rad, rad * 2, rad * 2) }
  // rain streaks from the roof line and below every sill
  const streak = (sx, sy, len, wd, col, a) => { const g = x.createLinearGradient(0, sy, 0, sy + len); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(sx, sy, wd, len) }
  for (let i = 0; i < W / 6; i++) streak(r() * W, 0, 40 + r() * H * .4, 2 + r() * 10, '30,32,28', .15 + r() * .25)
  for (const wn of wins) {
    const sx = (wn.x / w + .5) * W, sy = H - (wn.y / h) * H
    for (let k = 0; k < 5; k++) streak(sx - wn.w * ppm / 2 + r() * wn.w * ppm, sy + 4, 60 + r() * 220, 2 + r() * 7, wn.rust ? '120,62,28' : '28,30,26', wn.rust ? .55 : .3)
  }
  // fractures (patina.ts style random walk with branches)
  x.strokeStyle = 'rgba(22,22,20,.75)'; x.lineCap = 'round'
  const frac = (px, py, a, d, wd) => { for (let i = 0; i < d; i++) { a += (r() - .5) * 1.2; const nx = px + Math.cos(a) * (4 + 14 * r()), ny = py + Math.sin(a) * (4 + 14 * r()); x.lineWidth = wd * (1 - i / d) + .5; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); if (wd > 1.2 && r() < .15) frac(nx, ny, a + (r() < .5 ? -1 : 1), 10 + r() * 10, wd * .5); px = nx; py = ny } }
  for (let i = 0; i < 10 + w * 2; i++) frac(r() * W, r() * H, Math.PI / 2 + (r() - .5) * 1.5, 18 + r() * 30, 1 + r() * 2.5)
  // moss creeping up from the base
  for (let i = 0; i < W * 1.2; i++) { const px = r() * W, py = H - Math.pow(r(), 2.2) * H * .35; x.fillStyle = `rgba(${60 + r() * 30},${80 + r() * 30},${35 + r() * 15},${.15 + r() * .35})`; x.beginPath(); x.ellipse(px, py, 3 + r() * 14, 2 + r() * 8, r() * 3, 0, 7); x.fill() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
function glassTex(broken, r) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192; const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 128, 192); g.addColorStop(0, '#5d6a6c'); g.addColorStop(1, '#1d2224'); x.fillStyle = g; x.fillRect(0, 0, 128, 192)
  x.fillStyle = '#2a2e2c'; x.fillRect(60, 0, 8, 192); x.fillRect(0, 92, 128, 8)
  if (broken) { x.fillStyle = '#0b0d0d'; x.beginPath(); x.moveTo(10, 20); for (let i = 0; i < 14; i++) x.lineTo(10 + r() * 108, 10 + r() * 172); x.fill() }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(70,60,45,${r() * .3})`; x.fillRect(r() * 128, 150 + r() * 42, 6, 3) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
export function leafTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d')
  // ivy leaf: 3-lobed
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(64, 124)
  x.bezierCurveTo(20, 110, 2, 70, 14, 46); x.bezierCurveTo(30, 52, 40, 50, 44, 40); x.bezierCurveTo(46, 20, 56, 8, 64, 2)
  x.bezierCurveTo(72, 8, 82, 20, 84, 40); x.bezierCurveTo(88, 50, 98, 52, 114, 46); x.bezierCurveTo(126, 70, 108, 110, 64, 124); x.fill()
  x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(190,200,150,.8)'; x.lineWidth = 2.5
  for (const [ex, ey] of [[64, 8], [18, 50], [110, 50]]) { x.beginPath(); x.moveTo(64, 118); x.lineTo(ex, ey); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
export function leafMesh(list, tex, dry = 0) {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2); geo.translate(0, .5, 0)
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i); p.setZ(i, -(X * X) * .35 - Y * Y * .1) } geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide, roughness: .55 })
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.10,.13,.04);') }
  const im = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color()
  list.forEach((l, i) => { im.setMatrixAt(i, l.m); im.setColorAt(i, l.c) })
  im.castShadow = true; im.receiveShadow = true; return im
}

export async function buildStreet10(renderer) {
  const r = R(2150), g = new THREE.Group()
  const [ff, cm, cw, cwn, cwr, rust, cwImg] = await Promise.all([ld('forest_floor_diff_2k.jpg', 9), ld('concrete_moss_diff_2k.jpg', 1), ld('concrete_floor_worn_001_diff_2k.jpg', 2), ld('concrete_floor_worn_001_nor_gl_2k.jpg', 2, false), ld('concrete_floor_worn_001_rough_2k.jpg', 2, false), ld('rusty_metal_04_diff_2k.jpg', 1), ld('concrete_floor_worn_001_diff_2k.jpg')])
  const hdr = await new RGBELoader().loadAsync('/tex/qwantani_sunrise_puresky.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping
  const env = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture
  const O = new THREE.Object3D(), leaves = [], grass = [], col = new THREE.Color()
  const addLeaf = (pos, normal, s, tint) => { O.position.copy(pos); O.lookAt(pos.clone().add(normal)); O.rotateX(-Math.PI / 2 + (r() - .5) * 1.4); O.rotateY((r() - .5) * 2); O.rotateZ((r() - .5) * 1.2); O.scale.setScalar(s); O.updateMatrix(); col.copy(PAL[Math.floor(r() * PAL.length)]).multiplyScalar(tint * (.35 + r() * .45)); leaves.push({ m: O.matrix.clone(), c: col.clone() }) }

  // ground: forest floor + old road of mossy concrete running into depth
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(80, 120), new THREE.MeshStandardMaterial({ map: ff, roughness: 1, color: '#e4dfca' })); gnd.rotation.x = -Math.PI / 2; gnd.position.z = -40; gnd.receiveShadow = true; g.add(gnd)
  cm.repeat.set(2, 30)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 110), new THREE.MeshStandardMaterial({ map: cm, roughness: .9, color: '#ebe6d6' })); road.rotation.x = -Math.PI / 2; road.position.set(.5, .004, -40); road.receiveShadow = true; g.add(road)
  // puddles reflecting the sky
  const pm = new THREE.MeshPhysicalMaterial({ color: '#0b0d0c', roughness: .03, metalness: 0, envMapIntensity: .9, ior: 1.33 })
  const mudM = new THREE.MeshStandardMaterial({ map: ff, color: '#5a4630', roughness: .7 })
  for (const [px, pz, rad] of [[1.6, 1.2, .9], [-.6, -3.5, 1.3], [2.4, -8, 1.6], [-1.2, -15, 2], [1.0, -26, 2.6]]) {
    const sh = new THREE.Shape(); for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283, rr = rad * (.75 + .25 * Math.sin(a * 3 + px) + .12 * Math.sin(a * 7 + pz)); k ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * .6) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * .6) }
    const p = new THREE.Mesh(new THREE.ShapeGeometry(sh), pm); p.rotation.x = -Math.PI / 2; p.position.set(px, .012, pz); p.receiveShadow = true; g.add(p)
    const rimM = new THREE.Mesh(new THREE.ShapeGeometry(sh), mudM); rimM.rotation.x = -Math.PI / 2; rimM.scale.set(1.18, 1.25, 1); rimM.position.set(px, .008, pz); rimM.receiveShadow = true; g.add(rimM)
  }
  // buildings: two rows facing the street, aged facades
  const wallMat = new THREE.MeshStandardMaterial({ map: cw, normalMap: cwn, roughnessMap: cwr, color: '#cfc9bc' })
  const rustMat = new THREE.MeshStandardMaterial({ map: rust, roughness: .85, metalness: .35 })
  const gI = new THREE.MeshPhysicalMaterial({ map: glassTex(false, r), roughness: .18, metalness: .1, envMapIntensity: 1.2 })
  const gB = new THREE.MeshStandardMaterial({ map: glassTex(true, r), roughness: .5 })
  const rows = [{ side: -1, x: -5.2, tall: [14, 19, 11, 16, 22, 13] }, { side: 1, x: 6.2, tall: [7, 9, 6, 12, 8, 10] }]
  for (const row of rows) {
    let z = 4
    for (let k = 0; k < row.tall.length; k++) {
      const w = 7 + r() * 3, h = row.tall[k] + r() * 2, d = 6
      const b = new THREE.Group(); b.position.set(row.x + row.side * d / 2, 0, z - w / 2); b.rotation.y = -row.side * Math.PI / 2; z -= w + .4 + r() * 1.5
      const wins = []
      for (let fy = 1.4; fy < h - 1.2; fy += 3) for (let fx = -w / 2 + 1.1; fx < w / 2 - .8; fx += 1.9) {
        const ty = r(), wn = { x: fx + .45, y: fy + .1, w: 1.0, rust: ty < .25 }; wins.push(wn)
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.5, .12), wn.rust ? rustMat : ty < .55 ? gB : gI); win.position.set(fx + .45, fy + .75, d / 2 - .04); b.add(win)
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, .1, .3), wallMat); sill.position.set(fx + .45, fy - .02, d / 2 + .1); b.add(sill)
      }
      const front = new THREE.MeshStandardMaterial({ map: facadeTex(cwImg.image, w, h, wins, r), normalMap: cwn, roughness: .92 })
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wallMat, wallMat, wallMat, wallMat, front, wallMat]); body.position.y = h / 2; b.add(body)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + .3, .35, d + .3), wallMat); cap.position.y = h + .17; b.add(cap)
      b.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true }); g.add(b); b.updateMatrixWorld(true)
      // ivy: stems hanging from the roof edge, with branches, dense leaves along them; mats at the top and base
      const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion)
      const toW = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(b.matrixWorld)
      const stemMat = new THREE.MeshStandardMaterial({ color: '#4a3f2c', roughness: .95 })
      const vines = 3 + Math.floor(r() * 4)
      for (let v = 0; v < vines; v++) {
        let lx = (r() - .5) * w * .9, ly = h + .1; const len = h * (.45 + r() * .55), pts = []
        for (let t = 0; t <= 1.0001; t += .05) { pts.push(toW(lx + Math.sin(t * 9 + v) * .35, ly - t * len, d / 2 + .08 + r() * .04)); lx += (r() - .5) * .15 }
        const curve = new THREE.CatmullRomCurve3(pts); const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .035 + r() * .02, 5), stemMat); stem.castShadow = true; g.add(stem)
        const N = Math.floor(len * 70)
        for (let i = 0; i < N; i++) { const t = Math.pow(r(), .8), p = curve.getPointAt(t), spread = .15 + t * .25; addLeaf(p.clone().add(new THREE.Vector3((r() - .5) * spread * 2, (r() - .5) * .2, 0).applyQuaternion(b.quaternion)).addScaledVector(nrm, .03 + r() * .12), nrm, .12 + r() * .1, 1) }
        // side branches
        for (let bI = 0; bI < 4; bI++) { const t0 = .1 + r() * .8, p0 = curve.getPointAt(t0); const dir = (r() < .5 ? -1 : 1); const bp = []; for (let s = 0; s <= 6; s++) bp.push(p0.clone().add(new THREE.Vector3(dir * s * .18, -s * .12 + Math.sin(s) * .05, 0).applyQuaternion(b.quaternion)).addScaledVector(nrm, .05)); const bc = new THREE.CatmullRomCurve3(bp); const br = new THREE.Mesh(new THREE.TubeGeometry(bc, 12, .015, 4), stemMat); g.add(br); for (let i = 0; i < 40; i++) addLeaf(bc.getPointAt(r()).addScaledVector(nrm, .03 + r() * .08), nrm, .1 + r() * .08, 1) }
      }
      for (let i = 0; i < w * 140; i++) { const lx = (r() - .5) * w, p = toW(lx, h + .15 - Math.pow(r(), 2) * 1.6, d / 2 + .1 + r() * .2); addLeaf(p, nrm.clone().add(new THREE.Vector3(0, .6, 0)).normalize(), .12 + r() * .1, 1) }
      for (let i = 0; i < w * 110; i++) { const lx = (r() - .5) * w, p = toW(lx, Math.pow(r(), 2) * 2.2, d / 2 + .05 + r() * .6); addLeaf(p, nrm.clone().add(new THREE.Vector3(0, 1, 0)).normalize(), .13 + r() * .1, .9) }
    }
  }
  // grass blades + gravel
  const gTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(6, 128); x.quadraticCurveTo(10, 50, 52, 2); x.quadraticCurveTo(22, 56, 20, 128); x.fill(); const t = new THREE.CanvasTexture(c); return t })()
  const gl = []
  for (let k = 0; k < 9000; k++) {
    const cz = 6.5 - Math.pow(r(), 1.5) * 50, cx = (r() - .5) * 14; const onRoad = Math.abs(cx - .5) < 3.2
    if (onRoad && r() < .75) continue
    const n = 8 + Math.floor(r() * 16), hh = .08 + r() * .16
    for (let j = 0; j < n; j++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * .07
      O.position.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d); O.rotation.set(0, -a + (r() - .5) * .8, 0); O.rotateX(.25 + r() * .5)
      const s = hh * (.6 + r() * .6); O.scale.set(s * .3, s, s); O.updateMatrix()
      col.setHSL(.2 + r() * .07, .35 + r() * .15, .12 + r() * .12); if (r() < .12) col.setHSL(.12, .3, .3); gl.push({ m: O.matrix.clone(), c: col.clone() })
    }
  }
  // clover (3 round leaflets) and small white flowers in the verges
  const clTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.57; x.beginPath(); x.ellipse(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 13, 11, a, 0, 7); x.fill() } x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(220,235,200,.6)'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.57; x.beginPath(); x.arc(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 6, a + 2.2, a + 4.1); x.stroke() } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })()
  const cl = []
  for (let i = 0; i < 9000; i++) { const zz = 6.5 - Math.pow(r(), 1.4) * 40, xx = (r() - .5) * 13; if (Math.abs(xx - .5) < 3 && r() < .85) continue; O.position.set(xx, .02 + r() * .05, zz); O.rotation.set(-Math.PI / 2 + (r() - .5) * .5, 0, r() * 6.28); const s = .035 + r() * .025; O.scale.set(s, s, s); O.updateMatrix(); col.setHSL(.24 + r() * .04, .45, .16 + r() * .08); cl.push({ m: O.matrix.clone(), c: col.clone() }) }
  const flTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { const a = k * 1.047; x.beginPath(); x.ellipse(32 + Math.cos(a) * 15, 32 + Math.sin(a) * 15, 12, 7, a, 0, 7); x.fill() } x.fillStyle = '#e8c64a'; x.beginPath(); x.arc(32, 32, 7, 0, 7); x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })()
  const fl = []
  for (let i = 0; i < 2600; i++) { const zz = 6.5 - Math.pow(r(), 1.3) * 35, xx = (r() - .5) * 13; if (Math.abs(xx - .5) < 3 && r() < .9) continue; O.position.set(xx, .1 + r() * .12, zz); O.rotation.set(-Math.PI / 2 + (r() - .5) * .7, 0, r() * 6.28); const s = .022 + r() * .014; O.scale.set(s, s, s); O.updateMatrix(); col.setRGB(.95, .94, .9); fl.push({ m: O.matrix.clone(), c: col.clone() }) }
  for (let i = 0; i < 700; i++) { const a = r() * 6.28, d = Math.pow(r(), .7) * 1.8; O.position.set(-.6 + Math.cos(a) * d * 1.3, .15 + r() * .15, -.3 + Math.sin(a) * d * .8); O.rotation.set(-Math.PI / 2 + (r() - .5) * .8, 0, r() * 6.28); const s = .035 + r() * .02; O.scale.set(s, s, s); O.updateMatrix(); col.setRGB(.95, .94, .9); fl.push({ m: O.matrix.clone(), c: col.clone() }) }
  { const q = new THREE.PlaneGeometry(1, 1); for (const [list, tex] of [[cl, clTex], [fl, flTex]]) { const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide, roughness: .6 }); const im = new THREE.InstancedMesh(q, mat, list.length); list.forEach((l, i) => { im.setMatrixAt(i, l.m); im.setColorAt(i, l.c) }); im.receiveShadow = true; g.add(im) } }
  const gm = leafMesh(gl, gTex); gm.userData.noLine = true; g.add(gm)
  const lm = leafMesh(leaves, leafTex()); g.add(lm)
  const gv = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.05, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), 5000)
  for (let i = 0; i < 5000; i++) { O.position.set((r() - .5) * 6 + .5, .01, 3 - Math.pow(r(), .8) * 40); O.rotation.set(r() * 3, r() * 3, r() * 3); const s = .25 + Math.pow(r(), 4) * 1.4; O.scale.set(s, s * .55, s); O.updateMatrix(); gv.setMatrixAt(i, O.matrix); col.setHSL(.09, .08, .07 + r() * .1); gv.setColorAt(i, col) }
  gv.castShadow = gv.receiveShadow = true; g.add(gv)
  // god-ray sheet in the upper right, through the morning mist
  const rc = document.createElement('canvas'); rc.width = 256; rc.height = 512; const rx = rc.getContext('2d')
  for (let i = 0; i < 9; i++) { const xx = 30 + r() * 196, wd = 6 + r() * 40; const gg = rx.createLinearGradient(0, 0, 0, 512); gg.addColorStop(0, `rgba(255,226,180,${.22 + r() * .2})`); gg.addColorStop(1, 'rgba(255,226,180,0)'); rx.fillStyle = gg; rx.fillRect(xx, 0, wd, 512) }
  const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace
  const ray = new THREE.Mesh(new THREE.PlaneGeometry(9, 22), new THREE.MeshBasicMaterial({ map: rt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); ray.name = "FAKE_RAY"
  ray.position.set(4.5, 7, -9); ray.rotation.set(0, -.3, .5); g.add(ray)
  return { group: g, env, hdr }
}
