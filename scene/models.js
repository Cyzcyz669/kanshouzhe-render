// 《看守者》 shared hard-surface models: Guardian-07, Canopy, Mars harvester, printer arm, atmosphere tower
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

function canvasTex(w, h, draw, srgb = true, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t
}

// ---------- textures ----------
function grime(seed, base, w = 512) {
  const r = rng(seed)
  return canvasTex(w, w, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H)
    for (let i = 0; i < 3000; i++) { const a = r() * .05; g.fillStyle = r() < .7 ? `rgba(60,52,40,${a})` : `rgba(255,255,255,${a})`; const s = r() * 6; g.fillRect(r() * W, r() * H, s, s) }
    // rain streaks
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H * .6, l = 40 + r() * 200; const gr = g.createLinearGradient(x, y, x, y + l); gr.addColorStop(0, `rgba(70,60,45,${.08 + r() * .12})`); gr.addColorStop(1, 'rgba(70,60,45,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 3, l) }
    // chips
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,40,42,${.3 + r() * .4})`; g.beginPath(); const x = r() * W, y = r() * H; g.ellipse(x, y, 1 + r() * 4, 1 + r() * 2.5, r() * 3, 0, 7); g.fill() }
  })
}
function carbonTex() {
  return canvasTex(256, 256, (g, W, H) => {
    const s = 16
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      const odd = ((x + y) / s) % 2
      const gr = odd ? g.createLinearGradient(x, y, x + s, y) : g.createLinearGradient(x, y, x, y + s)
      gr.addColorStop(0, '#16181a'); gr.addColorStop(.5, '#34383c'); gr.addColorStop(1, '#16181a')
      g.fillStyle = gr; g.fillRect(x, y, s, s)
    }
  }, true, 6)
}
function solarTex() {
  return canvasTex(512, 1024, (g, W, H) => {
    g.clearRect(0, 0, W, H)
    g.save(); g.translate(W / 2, H)
    g.beginPath(); g.moveTo(0, 0)
    g.bezierCurveTo(W * .55, -H * .25, W * .45, -H * .8, 0, -H)
    g.bezierCurveTo(-W * .45, -H * .8, -W * .55, -H * .25, 0, 0); g.closePath()
    g.clip()
    const gr = g.createLinearGradient(-W / 2, 0, W / 2, 0); gr.addColorStop(0, '#0f1d26'); gr.addColorStop(.5, '#1d3a4a'); gr.addColorStop(1, '#0f1d26')
    g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H)
    g.strokeStyle = 'rgba(190,210,220,.22)'; g.lineWidth = 1
    for (let y = 0; y < H; y += 22) { g.beginPath(); g.moveTo(-W, -y); g.lineTo(W, -y); g.stroke() }
    for (let x = -W; x < W; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -H); g.stroke() }
    g.strokeStyle = 'rgba(225,235,240,.75)'; g.lineWidth = 6
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -H); g.stroke()
    g.lineWidth = 3
    for (let i = 1; i < 9; i++) { const y = -H * i / 10; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(W * .15, y - 40, W * .42, y - 110); g.moveTo(0, y); g.quadraticCurveTo(-W * .15, y - 40, -W * .42, y - 110); g.stroke() }
    g.restore()
  })
}
function decalTex(lines, w = 1024, h = 256, color = 'rgba(40,40,40,.85)') {
  const t = canvasTex(w, h, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.fillStyle = color
    let y = 0
    for (const [txt, size, font] of lines) { g.font = `${font || 900} ${size}px "Noto Sans CJK SC","Noto Sans",sans-serif`; y += size * 1.05; g.fillText(txt, 8, y) }
  })
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1, 1); return t
}
function stripeTex() {
  return canvasTex(256, 64, (g, W, H) => {
    g.fillStyle = '#c4682c'; g.fillRect(0, 0, W, H); g.fillStyle = '#222'
    for (let x = -64; x < W; x += 48) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 24, H); g.lineTo(x + 24 + H, 0); g.lineTo(x + H, 0); g.fill() }
  })
}

// ---------- materials ----------
export function makeMats() {
  const M = {}
  M.ceramic = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: grime(7, '#e7e2d8'), roughness: .38, clearcoat: .5, clearcoatRoughness: .35 })
  M.ceramic2 = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: grime(9, '#d9d4c9'), roughness: .45, clearcoat: .3, clearcoatRoughness: .4 })
  M.sand = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: grime(11, '#d7c3a4'), roughness: .5, clearcoat: .25 })
  M.carbon = new THREE.MeshStandardMaterial({ map: carbonTex(), roughness: .32, metalness: .35 })
  M.ti = new THREE.MeshStandardMaterial({ color: '#a3a8ad', roughness: .3, metalness: 1 })
  M.tiDark = new THREE.MeshStandardMaterial({ color: '#5b6066', roughness: .38, metalness: 1 })
  M.rubber = new THREE.MeshStandardMaterial({ color: '#161616', roughness: .92 })
  M.orange = new THREE.MeshStandardMaterial({ color: '#c4682c', roughness: .5 })
  M.stripe = new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: .5 })
  M.lidar = new THREE.MeshStandardMaterial({ color: '#0a0c0e', emissive: '#a6ecff', emissiveIntensity: 3.2, roughness: .3 })
  M.lens = new THREE.MeshPhysicalMaterial({ color: '#05080a', roughness: .05, metalness: .2, clearcoat: 1 })
  M.solar = new THREE.MeshStandardMaterial({ map: solarTex(), alphaTest: .5, side: THREE.DoubleSide, roughness: .22, metalness: .55 })
  M.moss = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, vertexColors: false })
  M.mossI = new THREE.MeshStandardMaterial({ roughness: 1 })
  M.fern = new THREE.MeshStandardMaterial({ color: '#4f6b34', roughness: .9, side: THREE.DoubleSide })
  M.soil = new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 1 })
  M.leaf = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .85 })
  M.bark = new THREE.MeshStandardMaterial({ color: '#5a4836', roughness: 1 })
  M.marsSoil = new THREE.MeshStandardMaterial({ color: '#a4583a', roughness: .95 })
  M.printed = new THREE.MeshStandardMaterial({ color: '#b56a45', roughness: .9 })
  M.concrete = new THREE.MeshStandardMaterial({ map: grime(21, '#cfc8bb'), roughness: .8 })
  M.steam = new THREE.MeshStandardMaterial({ color: '#f4f1ec', roughness: 1, transparent: true, opacity: .55, depthWrite: false })
  M.glass = new THREE.MeshPhysicalMaterial({ color: '#b9d6dd', roughness: .05, transmission: .0, transparent: true, opacity: .35, metalness: .1 })
  M.wheat = new THREE.MeshStandardMaterial({ color: '#d8b36a', roughness: .8 })
  return M
}

// ---------- geometry helpers ----------
const UP = new THREE.Vector3(0, 1, 0)
export function rod(a, b, r, mat, seg = 16, r2) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length()
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, L, seg), mat)
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.normalize())
  m.castShadow = m.receiveShadow = true; return m
}
function boxAlong(a, b, w, h, mat, rad = .02) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length()
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, L, h, 3, Math.min(rad, w / 2.2, h / 2.2)), mat)
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.normalize())
  m.castShadow = m.receiveShadow = true; return m
}
function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m
}
function cyl(r, h, mat, x, y, z, axis = 'y', seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z)
  if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2
  m.castShadow = m.receiveShadow = true; return m
}
function joint(p, r, axisVec, M, ring = true) {
  const g = new THREE.Group(); g.position.copy(p)
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 1.5, 24), M.ti); c.castShadow = true
  c.quaternion.setFromUnitVectors(UP, axisVec.clone().normalize()); g.add(c)
  if (ring) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, r * .28, 24), M.orange); o.quaternion.copy(c.quaternion); g.add(o) }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * .55, r * .55, r * 1.62, 16), M.tiDark); cap.quaternion.copy(c.quaternion); g.add(cap)
  return g
}
function decal(tex, w, h, mat0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  return m
}
function mossPatch(n, radius, seed, M, scale = 1) {
  const r = rng(seed), geo = new THREE.IcosahedronGeometry(.012 * scale, 0)
  const im = new THREE.InstancedMesh(geo, M.mossI, n), o = new THREE.Object3D(), c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * radius
    o.position.set(Math.cos(a) * d, r() * .012 * scale * (1 - d / radius), Math.sin(a) * d)
    const s = .6 + r() * 1.6; o.scale.set(s, s * (.5 + r() * .6), s); o.rotation.set(r() * 3, r() * 3, r() * 3); o.updateMatrix()
    im.setMatrixAt(i, o.matrix); c.setHSL(.2 + r() * .07, .3 + r() * .15, .14 + r() * .12); im.setColorAt(i, c)
  }
  im.castShadow = im.receiveShadow = true; return im
}

// ======================= Guardian-07 =======================
// origin at ground, +x forward, ~1.8 m tall. opts.deploy 0..1 solar fronds
export function guardian(M, opts = {}) {
  const deploy = opts.deploy ?? 0
  const G = new THREE.Group(); G.name = 'guardian'
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const bodyY = .86
  // spine / exposed carbon frame
  G.add(rbox(1.16, .1, .26, .03, M.carbon, -.02, bodyY - .05, 0))
  for (const z of [-.15, .15]) G.add(rod(V(-.5, bodyY - .14, z), V(.5, bodyY - .14, z), .018, M.carbon))
  for (let i = 0; i < 5; i++) { const x = -.45 + i * .225; for (const z of [-.15, .15]) G.add(rod(V(x, bodyY - .14, z), V(x + .11, bodyY - .04, 0), .011, M.ti)) }
  // carapace: 3 panels with gaps
  const segs = [[.36, .34, .27, .3], [.0, .32, .29, .0], [-.36, .32, .25, -.3]]
  segs.forEach(([x, l, h], i) => {
    const p = rbox(l, h * .5, .5 - i * .03, .035, i === 1 ? M.ceramic : M.ceramic2, x, bodyY + .1 + (i === 1 ? .02 : 0), 0)
    G.add(p)
    // side skirts
    for (const s of [-1, 1]) G.add(rbox(l * .9, .08, .025, .01, M.ceramic2, x, bodyY - .02, s * .245))
  })
  // front prow
  const prow = rbox(.2, .1, .36, .03, M.ceramic, .55, bodyY + .06, 0); prow.rotation.z = -.35; G.add(prow)
  // belly battery pod
  G.add(rbox(.62, .12, .3, .03, M.ceramic2, -.04, bodyY - .19, 0))
  G.add(rbox(.5, .025, .305, .008, M.stripe, -.04, bodyY - .15, 0))
  // vents
  for (let i = 0; i < 6; i++) G.add(rbox(.012, .05, .2, .004, M.tiDark, -.3 + i * .03, bodyY + .27, 0))
  // serial decals both sides
  const dt = decalTex([['守望者-07', 150], ['GUARDIAN-07 · 生态维护单元 · 2131', 40, 500], ['MARS-EARTH JOINT STEWARDSHIP 第七序列', 30, 500]], 1024, 300)
  for (const s of [-1, 1]) { const d = decal(dt, .52, .152); d.position.set(.02, bodyY + .1, s * .2605); if (s < 0) d.rotation.y = Math.PI; G.add(d) }
  // legs: 3 per side
  const hipX = [.36, 0, -.36]
  hipX.forEach((hx, i) => {
    for (const s of [-1, 1]) {
      const splay = (1 - i) * .32
      const grpA = ((i === 1) === (s < 0))
      let lift = opts.gait && (grpA !== !!opts.alt) ? 1 : 0, fw = opts.gait ? (lift ? .14 : -.06) : 0
      if (opts.phase !== undefined) { const sn = Math.sin(opts.phase), cs = Math.cos(opts.phase); lift = grpA ? Math.max(0, sn) : Math.max(0, -sn); lift = Math.pow(lift, .7); fw = (grpA ? -1 : 1) * .1 * cs + .04 }
      const hip = V(hx, bodyY - .04, s * .2)
      const knee = V(hx + splay * .7 + fw * .5, bodyY + .36 + lift * .06, s * .62)
      const ankle = V(hx + splay * 1.25 + fw, .16 + lift * .15, s * 1.02)
      const foot = V(hx + splay * 1.3 + fw * 1.05, .02 + lift * .13, s * 1.05)
      G.add(joint(hip, .055, V(1, 0, 0), M))
      G.add(cyl(.045, .12, M.tiDark, hx, bodyY - .04, s * .14, 'z'))
      // femur: carbon rod + ceramic sleeve
      G.add(rod(hip, knee, .028, M.carbon))
      const fm = boxAlong(hip.clone().lerp(knee, .18), hip.clone().lerp(knee, .82), .085, .06, M.ceramic, .025); G.add(fm)
      G.add(joint(knee, .045, V(1, 0, -splay * .5), M))
      // tibia: tapered titanium with piston
      G.add(rod(knee, ankle, .016, M.ti, 16, .03))
      G.add(rod(knee.clone().lerp(ankle, .05), knee.clone().lerp(ankle, .55), .036, M.ceramic2))
      G.add(rod(hip.clone().lerp(knee, .5).add(V(0, -.04, 0)), knee.clone().lerp(ankle, .3), .01, M.tiDark))
      G.add(joint(ankle, .028, V(1, 0, 0), M, false))
      // foot pad
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(.02, .045, .04, 20), M.rubber); pad.position.copy(foot); pad.castShadow = true; G.add(pad)
      G.add(rod(ankle, foot.clone().add(V(0, .02, 0)), .02, M.tiDark))
    }
  })
  // sensor mast + ring LiDAR
  const mastBase = V(.48, bodyY + .16, 0), mastTop = V(.6, 1.6, 0)
  G.add(rod(mastBase, mastTop, .03, M.carbon)); G.add(rod(mastBase, mastBase.clone().lerp(mastTop, .45), .05, M.ceramic2))
  G.add(joint(mastTop, .035, V(0, 0, 1), M))
  const head = new THREE.Group(); head.position.copy(mastTop).add(V(.06, 0, 0)); G.add(head)
  const pod = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .16, 8, 32), M.ceramic); pod.rotation.z = Math.PI / 2; pod.scale.set(1, 1, .8); pod.castShadow = true; head.add(pod)
  const slit = new THREE.Mesh(new THREE.CylinderGeometry(.079, .079, .012, 64, 1, true), M.lidar); slit.rotation.z = Math.PI / 2; slit.scale.set(1, 1, .8)
  const band = new THREE.Mesh(new THREE.TorusGeometry(.074, .006, 6, 96), M.lidar); band.scale.set(1.75, 1, .8); band.rotation.x = Math.PI / 2; head.add(band)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.074, .012, 8, 96), M.tiDark); collar.scale.set(1.75, 1, .8); collar.rotation.x = Math.PI / 2; collar.position.y = -.02; head.add(collar)
  // asymmetric lens cluster
  ;[[.146, -.012, .036, .015]].forEach(([x, y, z, r]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, .014, 24), M.lens); l.rotation.z = Math.PI / 2; l.position.set(x, y, z); head.add(l); const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.15, r * .18, 6, 24), M.tiDark); rim.rotation.y = Math.PI / 2; rim.position.set(x + .007, y, z); head.add(rim) })
  const fin = rbox(.12, .05, .012, .005, M.tiDark, -.05, .08, 0); head.add(fin)
  // whip antenna
  G.add(rod(V(-.5, bodyY + .2, -.16), V(-.6, 1.75, -.2), .004, M.tiDark)); const tip = new THREE.Mesh(new THREE.SphereGeometry(.01, 8, 8), M.orange); tip.position.set(-.6, 1.75, -.2); G.add(tip)
  // surgical arm (right side, +z)
  const a0 = V(.4, bodyY + .2, .14), a1 = V(.5, 1.38, .2), a2 = V(.92, 1.32, .22), a3 = V(1.18, 1.02, .2), a4 = V(1.27, .86, .18)
  G.add(joint(a0, .04, V(0, 1, 0), M))
  ;[[a0, a1, .022], [a1, a2, .018], [a2, a3, .014], [a3, a4, .011]].forEach(([p, q, r], k) => {
    G.add(rod(p, q, r, M.ti)); G.add(rod(p.clone().lerp(q, .15), p.clone().lerp(q, .7), r * 1.7, k % 2 ? M.ceramic2 : M.ceramic))
  })
  G.add(joint(a1, .03, V(0, 0, 1), M)); G.add(joint(a2, .024, V(0, 0, 1), M)); G.add(joint(a3, .018, V(0, 0, 1), M, false))
  // end effector: three fine fingers + micro shears
  const dir = new THREE.Vector3().subVectors(a4, a3).normalize()
  for (let k = 0; k < 3; k++) {
    const ang = k * 2.094, off = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang)).multiplyScalar(.016)
    const f0 = a4.clone().add(off), f1 = f0.clone().addScaledVector(dir, .08).addScaledVector(off, 1.2), f2 = f1.clone().addScaledVector(dir, .06).addScaledVector(off, -1.8)
    G.add(rod(f0, f1, .006, M.tiDark)); G.add(rod(f1, f2, .0045, M.ti)); G.add(joint(f1, .007, new THREE.Vector3(0, 0, 1), M, false))
  }
  const cam = new THREE.Mesh(new THREE.SphereGeometry(.007, 10, 10), M.lidar); cam.position.copy(a4).addScaledVector(dir, .01); G.add(cam)
  // solar fronds (leaf-like film) on rear back
  const fr = new THREE.Group(); fr.position.set(-.42, bodyY + .24, 0); G.add(fr)
  fr.add(cyl(.04, .1, M.tiDark, 0, 0, 0, 'z'))
  const cas = rbox(.46, .07, .3, .03, M.ceramic, .2, .02, 0); fr.add(cas); fr.add(rbox(.4, .02, .31, .006, M.tiDark, .2, .0, 0))
  const N = 7
  for (let k = 0; k < N; k++) {
    const t = (k / (N - 1)) - .5
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(.3, .7), M.solar); leaf.geometry.translate(0, .35, 0); leaf.castShadow = true
    const piv = new THREE.Group(); piv.add(leaf)
    // folded: lying flat back along -x; deployed: fanning up/back
    const foldRot = new THREE.Euler(-Math.PI / 2, 0, 0)
    piv.rotation.set(0, 0, 0)
    const lean = lerpN(-Math.PI / 2 + .06 + k * .006, .55, deploy) // around z: from lying back to raised
    const fan = lerpN(t * .5, t * 1.9, deploy)
    piv.rotation.order = 'YZX'
    piv.rotation.z = lean; piv.rotation.x = fan; piv.position.y = k * .004 * (1 - deploy)
    leaf.rotation.y = Math.PI / 2
    // stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.006, .009, .78, 8), M.ti); stem.position.y = .39; piv.add(stem)
    if (deploy < .05) piv.visible = false
    fr.add(piv)
  }
  // moss on front-left shoulder + a fern sprig
  const mp = mossPatch(4000, .12, 31, M, .6); mp.position.set(.3, bodyY + .225, -.14); mp.rotation.z = -.12; G.add(mp)
  const mp2 = mossPatch(900, .06, 33, M, .6); mp2.position.set(.36, bodyY + .18, -.245); mp2.rotation.x = -.9; G.add(mp2)
  const sprig = new THREE.Group(); sprig.position.set(.27, bodyY + .24, -.16)
  for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.018 - k * .0012, 8, 6), M.fern); l.scale.set(1, .2, .4); l.position.set(0, .015 + k * .012, (k % 2 ? 1 : -1) * .016); l.rotation.y = (k % 2 ? .4 : -.4); l.castShadow = true; sprig.add(l) }
  sprig.add(rod(V(0, 0, 0), V(0, .12, 0), .002, M.fern)); G.add(sprig)
  G.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  G.userData.head = head; return G
}
function lerpN(a, b, t) { return a + (b - a) * t }

// ======================= Canopy 林冠 (30 m) =======================
function truss(a, b, w, M, im) {
  // triangular lattice between a and b, returns meshes into group
  const g = new THREE.Group()
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), dn = d.clone().normalize()
  const side = new THREE.Vector3().crossVectors(dn, Math.abs(dn.y) > .9 ? new THREE.Vector3(1, 0, 0) : UP).normalize()
  const side2 = new THREE.Vector3().crossVectors(dn, side).normalize()
  const offs = [0, 1, 2].map(k => side.clone().multiplyScalar(Math.cos(k * 2.094) * w).addScaledVector(side2, Math.sin(k * 2.094) * w))
  offs.forEach(o => g.add(rod(a.clone().add(o), b.clone().add(o), w * .13, M.ceramic2, 10)))
  const n = Math.max(3, Math.round(L / (w * 1.6)))
  for (let i = 0; i < n; i++) {
    const p = a.clone().addScaledVector(d, i / n), q = a.clone().addScaledVector(d, (i + 1) / n)
    for (let k = 0; k < 3; k++) {
      const o1 = offs[k], o2 = offs[(k + 1) % 3]
      g.add(rod(p.clone().add(o1), q.clone().add(o2), w * .035, M.tiDark, 6))
      if (i % 2 == 0) g.add(rod(p.clone().add(o1), p.clone().add(o2), w * .035, M.tiDark, 6))
    }
  }
  return g
}
export function canopy(M, opts = {}) {
  const G = new THREE.Group(); G.name = 'canopy'
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const BY = 22
  // body: long hull with segmented ceramic panels
  G.add(rbox(16, 3.4, 8, 1.0, M.ceramic2, 0, BY, 0))
  for (let i = 0; i < 5; i++) G.add(rbox(3.0, .6, 8.3, .25, M.ceramic, -6 + i * 3.0, BY + 1.7, 0))
  G.add(rbox(14, 1.6, 6, .5, M.carbon, 0, BY - 2.2, 0))
  G.add(rbox(12, .3, 8.04, .05, M.stripe, 0, BY - 1.0, 0))
  // garden bed on top: soil + trees + shrubs (robot carries a living forest)
  G.add(rbox(14.6, .7, 7.6, .3, M.soil, 0, BY + 2.2, 0))
  const r = rng(77)
  for (let i = 0; i < 9; i++) {
    const x = -6.5 + r() * 13, z = -2.8 + r() * 5.6, h = 2.5 + r() * 4
    G.add(rod(V(x, BY + 2.4, z), V(x + r() * .4 - .2, BY + 2.4 + h, z), .12 + r() * .08, M.bark, 8, .06))
    const cl = 6 + (r() * 6 | 0)
    for (let k = 0; k < cl; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(.7 + r() * .9, 3), M.leaf.clone()); s.material.color.setHSL(.22 + r() * .06, .32, .2 + r() * .1); s.position.set(x + (r() - .5) * 2, BY + 2.4 + h + (r() - .3) * 1.4, z + (r() - .5) * 2); s.castShadow = true; G.add(s) }
  }
  const mp = mossPatch(3000, 3.8, 78, M, 14); mp.position.set(0, BY + 2.55, 0); G.add(mp)
  // decal
  const dt = decalTex([['林冠-02', 160], ['CANOPY-02 · 森林养护步行平台 · 30M', 40, 500]], 1024, 250)
  for (const s of [-1, 1]) { const d = decal(dt, 7, 1.7); d.position.set(-1, BY + .1, s * 4.02); if (s < 0) d.rotation.y = Math.PI; G.add(d) }
  // four lattice legs, knees high
  const hips = [[5.5, 1], [5.5, -1], [-5.5, 1], [-5.5, -1]]
  hips.forEach(([hx, s], i) => {
    const hip = V(hx, BY - .5, s * 4.1)
    const knee = V(hx * 1.3, BY + 6, s * 11)
    const foot = V(hx * 1.55, 1.2, s * 17)
    G.add(joint(hip, 1.6, V(1, 0, 0), M))
    G.add(truss(hip, knee, 1.3, M))
    G.add(joint(knee, 1.4, V(1, 0, 0), M))
    G.add(truss(knee, foot, 1.05, M))
    G.add(rod(hip.clone().lerp(knee, .4), knee.clone().lerp(foot, .25), .3, M.ti))
    G.add(rod(knee.clone().lerp(foot, .1), knee.clone().lerp(foot, .7), .55, M.ceramic2))
    // foot: broad soft hoof
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.9, 1.2, 28), M.rubber); hoof.position.copy(foot).setY(.6); hoof.castShadow = true; G.add(hoof)
    G.add(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, .35, 28), M.orange).translateX(foot.x).translateY(1.25).translateZ(foot.z))
  })
  // sensor head front
  const hd = new THREE.Group(); hd.position.set(9.2, BY + .6, 0); G.add(hd)
  hd.add(rbox(2.4, 1.6, 2.6, .5, M.ceramic))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.9, .2, 20, 64), M.ceramic); ring.rotation.y = Math.PI / 2; ring.position.x = 1.3; hd.add(ring)
  const band = new THREE.Mesh(new THREE.TorusGeometry(.9, .05, 8, 96), M.lidar); band.rotation.y = Math.PI / 2; band.position.x = 1.5; hd.add(band)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .2, 40), M.lens); disc.rotation.z = Math.PI / 2; disc.position.x = 1.35; hd.add(disc)
  // two pruning booms
  for (const s of [-1, 1]) {
    const b0 = V(7.5, BY + .5, s * 3.2), b1 = V(12, BY + 7, s * 4.5), b2 = V(17, BY + 5, s * 5)
    G.add(joint(b0, .5, V(0, 0, 1), M)); G.add(boxAlong(b0, b1, .5, .5, M.ceramic, .15)); G.add(joint(b1, .4, V(0, 0, 1), M))
    G.add(rod(b1, b2, .16, M.ti)); G.add(rod(b1, b1.clone().lerp(b2, .6), .26, M.ceramic2))
    const saw = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .06, 40), M.ti); saw.position.copy(b2); saw.rotation.x = Math.PI / 2; G.add(saw)
    G.add(new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .03, 40), M.orange).translateX(b2.x).translateY(b2.y).translateZ(b2.z - s * .05).rotateX(Math.PI / 2))
  }
  // water tanks + nest boxes
  for (const s of [-1, 1]) { G.add(cyl(1.1, 3.4, M.ceramic, -8.6, BY + .2, s * 2, 'x')); }
  G.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return G
}

// ======================= Mars harvester 丰收-11 (~9 m) =======================
export function harvester(M) {
  const G = new THREE.Group(); G.name = 'harvester'
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  // tracks
  for (const s of [-1, 1]) {
    G.add(rbox(5.2, 1.1, .8, .45, M.rubber, -.6, .55, s * 1.5))
    for (let i = 0; i < 5; i++) G.add(cyl(.32, .82, M.tiDark, -2.6 + i * 1, .5, s * 1.5, 'z'))
  }
  // hull
  G.add(rbox(5.6, 1.6, 2.4, .35, M.sand, -.5, 1.9, 0))
  G.add(rbox(3.4, 1.4, 2.6, .5, M.ceramic, -1.4, 3.2, 0)) // grain tank
  G.add(rbox(3.6, .08, 2.8, .02, M.solar.clone(), -1.4, 3.95, 0))
  G.children[G.children.length - 1].material = new THREE.MeshStandardMaterial({ color: '#16303d', metalness: .6, roughness: .25 })
  G.add(rbox(5.4, .2, 2.42, .05, M.stripe, -.5, 1.25, 0))
  // unloading auger
  G.add(rod(V(-2.6, 3.6, 1.0), V(-1.2, 4.4, 3.6), .2, M.ceramic2)); G.add(rod(V(-1.2, 4.4, 3.6), V(-.6, 4.1, 4.0), .16, M.tiDark))
  // sensor ring (no cab — unmanned)
  const hd = new THREE.Group(); hd.position.set(1.8, 3.0, 0); G.add(hd)
  hd.add(rod(V(0, -.9, 0), V(0, 0, 0), .12, M.carbon))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.35, .08, 16, 48), M.ceramic); ring.rotation.y = Math.PI / 2; hd.add(ring)
  const band = new THREE.Mesh(new THREE.TorusGeometry(.35, .02, 8, 64), M.lidar); band.rotation.y = Math.PI / 2; band.position.x = .085; hd.add(band)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .1, 32), M.lens); disc.rotation.z = Math.PI / 2; hd.add(disc)
  // header with reel
  G.add(rod(V(2.0, 1.4, -.6), V(3.2, .8, -.6), .14, M.tiDark)); G.add(rod(V(2.0, 1.4, .6), V(3.2, .8, .6), .14, M.tiDark))
  G.add(rbox(1.2, .6, 6.4, .12, M.sand, 3.6, .6, 0))
  for (let i = 0; i < 26; i++) { const k = new THREE.Mesh(new THREE.ConeGeometry(.06, .5, 6), M.ti); k.rotation.z = -Math.PI / 2; k.position.set(4.3, .38, -3 + i * .24); G.add(k) }
  G.add(cyl(.1, 6.4, M.ti, 3.9, 1.5, 0, 'z'))
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; G.add(cyl(.04, 6.2, M.orange, 3.9 + Math.cos(a) * .55, 1.5 + Math.sin(a) * .55, 0, 'z')) ; G.add(rod(V(3.9, 1.5, -3.1), V(3.9 + Math.cos(a) * .55, 1.5 + Math.sin(a) * .55, -3.1), .03, M.tiDark)); G.add(rod(V(3.9, 1.5, 3.1), V(3.9 + Math.cos(a) * .55, 1.5 + Math.sin(a) * .55, 3.1), .03, M.tiDark)) }
  for (const s of [-1, 1]) G.add(rbox(1.0, 1.6, .1, .04, M.sand, 3.7, 1.0, s * 3.2))
  const dt = decalTex([['丰收-11', 150], ['HARVEST-11 · 乌托邦平原第三农垦区', 40, 500]], 1024, 240)
  for (const s of [-1, 1]) { const d = decal(dt, 2.8, .66); d.position.set(-.8, 2.1, s * 1.205); if (s < 0) d.rotation.y = Math.PI; G.add(d) }
  G.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return G
}

// ======================= Printer arm 筑造臂 + printed house =======================
export function printer(M, progress = .7) {
  const G = new THREE.Group(); G.name = 'printer'
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  // printed dome house: stacked rings
  const house = new THREE.Group(); house.position.set(6, 0, 0); G.add(house)
  const R0 = 4, H0 = 4.2, layers = 60
  for (let i = 0; i < layers * progress; i++) {
    const y = i / layers * H0, rr = R0 * Math.sqrt(Math.max(0.02, 1 - (y / H0) ** 2.2))
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, .055, 6, 72, i > layers * progress - 2 ? Math.PI * 1.3 : Math.PI * 2 - .9), M.printed)
    ring.rotation.x = Math.PI / 2; ring.rotation.z = .45; ring.position.y = y + .05; ring.castShadow = ring.receiveShadow = true; house.add(ring)
  }
  // base vehicle
  for (const s of [-1, 1]) G.add(rbox(3.6, .8, .7, .3, M.rubber, 0, .4, s * 1.3))
  G.add(rbox(3.4, 1.2, 2.2, .3, M.sand, 0, 1.4, 0))
  G.add(rbox(1.4, 2.2, 1.6, .3, M.ceramic, -1.2, 2.6, 0)) // regolith hopper
  G.add(rbox(3.2, .18, 2.22, .05, M.stripe, 0, .9, 0))
  // turret + boom
  const b0 = V(.6, 2.2, 0), b1 = V(2.4, 6.5, 0), b2 = V(5.4, 6.8, 0), b3 = V(6, 4.6 * progress + .8, 0)
  G.add(cyl(.7, .5, M.tiDark, .6, 2.1, 0)); G.add(joint(b0, .45, V(0, 0, 1), M))
  G.add(boxAlong(b0, b1, .55, .55, M.ceramic, .15)); G.add(joint(b1, .38, V(0, 0, 1), M))
  G.add(boxAlong(b1, b2, .4, .4, M.ceramic2, .12)); G.add(joint(b2, .3, V(0, 0, 1), M))
  G.add(rod(b2, b3, .1, M.ti)); G.add(rod(b2, b2.clone().lerp(b3, .5), .18, M.ceramic))
  const noz = new THREE.Mesh(new THREE.ConeGeometry(.16, .4, 16), M.tiDark); noz.position.copy(b3).add(V(0, -.2, 0)); noz.rotation.x = Math.PI; G.add(noz)
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 12), M.lidar); glow.position.copy(b3).add(V(0, -.42, 0)); G.add(glow)
  // material hose
  const curve = new THREE.CatmullRomCurve3([V(-1.2, 3.6, .5), V(.8, 5.5, .5), b1.clone().add(V(0, .5, .4)), b2.clone().add(V(0, .4, .3)), b3.clone().add(V(0, .3, .2))])
  G.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, .06, 8), M.rubber))
  const dt = decalTex([['筑造-04', 150], ['BUILDER-04 · 火星土原位打印', 40, 500]], 1024, 240)
  for (const s of [-1, 1]) { const d = decal(dt, 2.4, .56); d.position.set(.2, 1.5, s * 1.105); if (s < 0) d.rotation.y = Math.PI; G.add(d) }
  G.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return G
}

// ======================= Atmosphere tower 大气塔 (model at 1:100, 12 m = 1.2 km) =======================
export function tower(M, steam = true) {
  const G = new THREE.Group(); G.name = 'tower'
  const prof = []
  for (let i = 0; i <= 40; i++) { const t = i / 40, y = t * 12; const r = 1.9 * Math.exp(-t * 7) + .38 + .18 * t * t * t + .1 * Math.exp(-((t - .985) ** 2) / .0004); prof.push(new THREE.Vector2(r, y)) }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), M.concrete); body.castShadow = body.receiveShadow = true; G.add(body)
  // ribs
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, pts = prof.filter((_, i) => i % 2 == 0).map(p => new THREE.Vector3(Math.cos(a) * (p.x + .06), p.y, Math.sin(a) * (p.x + .06)))
    G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .045, 6), M.ceramic2))
  }
  // rings / platforms
  for (const y of [2.5, 5, 7.5, 10]) { const p = prof[Math.round(y / 12 * 40)]; const t = new THREE.Mesh(new THREE.TorusGeometry(p.x + .1, .07, 8, 64), M.tiDark); t.rotation.x = Math.PI / 2; t.position.y = y; G.add(t); const s = new THREE.Mesh(new THREE.TorusGeometry(p.x + .12, .025, 6, 64), M.orange); s.rotation.x = Math.PI / 2; s.position.y = y + .1; G.add(s) }
  // base intake halls
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const h = new THREE.Mesh(new RoundedBoxGeometry(1.4, .6, .9, 3, .15), M.ceramic2); h.position.set(Math.cos(a) * 2.2, .3, Math.sin(a) * 2.2); h.rotation.y = -a; h.castShadow = true; G.add(h) }
  if (steam) {
    const r = rng(5)
    const sm = M.steam.clone(); sm.opacity = .07
    for (let i = 0; i < 160; i++) { const t = r(); const y = 12.3 + t * 14; const rad = .35 + t * t * 3.2; const s = new THREE.Mesh(new THREE.IcosahedronGeometry(rad * (.6 + r() * .6), 2), sm); s.position.set(t * t * 4 + (r() - .5) * rad, y, (r() - .5) * rad); G.add(s) }
    for (let i = 0; i < 60; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + r() * 3, 2), sm); s.position.set(4 + (r() - .3) * 16, 26 + r() * 2, (r() - .5) * 10); s.scale.y = .3; G.add(s) }
  }
  return G
}

// simple human scale silhouette (1.75 m) and plain tree
export function scaleFigure(M, h = 1.75) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#8b9096', roughness: .8 })
  const s = h / 1.75
  g.add(new THREE.Mesh(new THREE.CapsuleGeometry(.17 * s, .6 * s, 4, 12), mat).translateY(1.08 * s))
  g.add(new THREE.Mesh(new THREE.SphereGeometry(.11 * s, 16, 12), mat).translateY(1.62 * s))
  for (const z of [-.09, .09]) g.add(new THREE.Mesh(new THREE.CapsuleGeometry(.065 * s, .7 * s, 4, 8), mat).translateY(.42 * s).translateZ(z * s))
  g.traverse(o => { if (o.isMesh) o.castShadow = true })
  return g
}
