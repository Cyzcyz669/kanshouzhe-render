// Props for shots 11–13: shrub with dead twig + nest, honey frame + bees, breakfast-shop shutter + flower pots
import * as THREE from 'three'
import { leafMesh, leafTex, PAL } from './street10.js'
function R(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const bark = new THREE.MeshStandardMaterial({ color: '#5a4a38', roughness: .95 })
const dead = new THREE.MeshStandardMaterial({ color: '#4a3d30', roughness: 1 })
const tube = (pts, r, m) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 6), m); t.castShadow = t.receiveShadow = true; return t }

export function shrubNest(nestPos) {
  const g = new THREE.Group(), r = R(11), O = new THREE.Object3D(), col = new THREE.Color(), leaves = []
  const base = V(nestPos.x + .5, 0, nestPos.z - .55)
  // main limbs rising and arching over toward the nest
  const limbs = []
  for (let k = 0; k < 7; k++) {
    const a = r() * 6.28, h = .9 + r() * .7, pts = []
    for (let t = 0; t <= 1; t += .125) pts.push(V(base.x + Math.cos(a) * t * .5 + (r() - .5) * .05, t * h, base.z + Math.sin(a) * t * .5))
    limbs.push(pts); g.add(tube(pts, .025 * (1 - .3 * k / 7), bark))
  }
  // the branch that carries the nest
  const nb = [V(base.x, .55, base.z), V(base.x - .15, .66, base.z + .25), V(nestPos.x + .12, nestPos.y - .04, nestPos.z + .05), V(nestPos.x - .3, nestPos.y + .02, nestPos.z + .12)]
  g.add(tube(nb, .01, bark)); limbs.push(nb)
  // dead twig sticking out toward the camera (to be cut)
  const tw = [V(nestPos.x - .1, nestPos.y + .14, nestPos.z - .02), V(nestPos.x - .22, nestPos.y + .22, nestPos.z + .12), V(nestPos.x - .38, nestPos.y + .26, nestPos.z + .2), V(nestPos.x - .48, nestPos.y + .33, nestPos.z + .22)]
  g.add(tube(tw, .007, dead))
  for (let i = 0; i < 4; i++) g.add(tube([tw[2], tw[2].clone().add(V(-.05 - r() * .05, .03 + r() * .05, (r() - .5) * .08))], .003, dead))
  // leaves along limbs
  for (const pts of limbs) { const c = new THREE.CatmullRomCurve3(pts); for (let i = 0; i < 420; i++) { const t = .25 + r() * .75, p = c.getPointAt(t).add(V((r() - .5) * .3, (r() - .5) * .2, (r() - .5) * .3)); if (p.distanceTo(nestPos) < .2 || p.z > nestPos.z - .08) continue; O.position.copy(p); O.rotation.set(r() * 6, r() * 6, r() * 6); O.scale.setScalar(.035 + r() * .03); O.updateMatrix(); col.copy(PAL[Math.floor(r() * PAL.length)]).multiplyScalar(.4 + r() * .35).offsetHSL(.01, -.22, 0); leaves.push({ m: O.matrix.clone(), c: col.clone() }) } }
  g.add(leafMesh(leaves, leafTex()))
  // nest: woven ring of twigs, cup, three chicks with open beaks
  const nest = new THREE.Group(); nest.position.copy(nestPos); g.add(nest)
  for (let i = 0; i < 140; i++) { const a = r() * 6.28, rr = .075 + r() * .03, y = (r() - .5) * .05; const p0 = V(Math.cos(a) * rr, y, Math.sin(a) * rr), a2 = a + .5 + r() * .6, p1 = V(Math.cos(a2) * (rr + (r() - .5) * .02), y + (r() - .5) * .02, Math.sin(a2) * rr); nest.add(tube([p0, p0.clone().lerp(p1, .5).multiplyScalar(1.04), p1], .0025 + r() * .002, r() < .5 ? bark : dead)) }
  const cup = new THREE.Mesh(new THREE.SphereGeometry(.075, 24, 12, 0, 6.3, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6b5a43', roughness: 1, side: THREE.DoubleSide })); cup.position.y = .025; cup.scale.y = .5; nest.add(cup)
  const down = new THREE.MeshStandardMaterial({ color: '#8d8478', roughness: 1 }), beak = new THREE.MeshStandardMaterial({ color: '#e2b84a', roughness: .5 })
  for (let k = 0; k < 3; k++) {
    const ch = new THREE.Group(); ch.position.set((k - 1) * .035, .02, (k % 2) * .015); ch.rotation.z = (k - 1) * .25; nest.add(ch)
    const b = new THREE.Mesh(new THREE.SphereGeometry(.022, 16, 12), down); ch.add(b)
    const hd = new THREE.Mesh(new THREE.SphereGeometry(.015, 16, 12), down); hd.position.y = .03; ch.add(hd)
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ConeGeometry(.009, .022, 10), beak); m.position.set(0, .048, s * .004); m.rotation.x = s * .45; ch.add(m) }
  }
  nest.rotation.z = .18 // tilted by the wind
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
  return { group: g, nest }
}

function combTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384; const x = c.getContext('2d'), r = R(5)
  x.fillStyle = '#6b4a1c'; x.fillRect(0, 0, 512, 384)
  const s = 9
  for (let row = 0; row < 384 / (s * 1.5) + 1; row++) for (let col = 0; col < 512 / (s * 1.73) + 1; col++) {
    const cx = col * s * 1.73 + (row % 2) * s * .866, cy = row * s * 1.5, capped = r() < .7
    x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.047 + .52; x.lineTo(cx + Math.cos(a) * s * .92, cy + Math.sin(a) * s * .92) } x.closePath()
    x.fillStyle = capped ? `hsl(42,${55 + r() * 15}%,${62 + r() * 12}%)` : `hsl(34,${80}%,${30 + r() * 12}%)`; x.fill(); x.strokeStyle = '#4a3214'; x.lineWidth = 1.2; x.stroke()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
export function honeyFrame() {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: '#b39a72', roughness: .8 })
  const comb = new THREE.Mesh(new THREE.BoxGeometry(.4, .28, .022), [wood, wood, wood, wood, new THREE.MeshPhysicalMaterial({ map: combTex(), roughness: .25, clearcoat: .8, clearcoatRoughness: .2 }), new THREE.MeshPhysicalMaterial({ map: combTex(), roughness: .25, clearcoat: .8 })]); g.add(comb)
  for (const [w, h, x, y] of [[.46, .02, 0, .15], [.4, .015, 0, -.148], [.015, .3, -.205, 0], [.015, .3, .205, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .03), wood); b.position.set(x, y, 0); g.add(b) }
  // honey drip
  const drip = new THREE.Mesh(new THREE.CapsuleGeometry(.004, .03, 4, 8), new THREE.MeshPhysicalMaterial({ color: '#d79a2a', roughness: .1, transmission: .3, clearcoat: 1 })); drip.position.set(.06, -.17, .012); g.add(drip)
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true }); return g
}
export function bees(n, center, spread, mech, seed = 3) {
  const g = new THREE.Group(), r = R(seed)
  const body = new THREE.MeshStandardMaterial({ color: '#c08a2a', roughness: .6 }), stripe = new THREE.MeshStandardMaterial({ color: '#1e1a14', roughness: .7 })
  const cer = new THREE.MeshPhysicalMaterial({ color: '#e7e2d8', roughness: .35, clearcoat: .6 }), ti = new THREE.MeshStandardMaterial({ color: '#5b6066', metalness: 1, roughness: .35 })
  const wing = new THREE.MeshPhysicalMaterial({ color: '#dfe8ee', roughness: .1, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false })
  const glow = new THREE.MeshStandardMaterial({ color: '#05080a', emissive: '#a6ecff', emissiveIntensity: 2.5 })
  for (let i = 0; i < n; i++) {
    const m = mech && i % 3 === 0, b = new THREE.Group()
    b.position.set(center.x + (r() - .5) * spread.x, center.y + (r() - .5) * spread.y, center.z + (r() - .5) * spread.z); b.rotation.set((r() - .5) * .6, r() * 6.28, (r() - .5) * .4)
    b.scale.setScalar(1.6); const ab = new THREE.Mesh(new THREE.SphereGeometry(.006, 12, 8), m ? cer : body); ab.scale.set(1.6, 1, 1); ab.position.x = -.006; b.add(ab)
    const th = new THREE.Mesh(new THREE.SphereGeometry(.0045, 10, 8), m ? ti : stripe); th.position.x = .004; b.add(th)
    if (!m) for (let k = 0; k < 2; k++) { const s = new THREE.Mesh(new THREE.TorusGeometry(.0058, .0012, 4, 16), stripe); s.rotation.y = Math.PI / 2; s.position.x = -.004 - k * .005; b.add(s) }
    else { const e = new THREE.Mesh(new THREE.SphereGeometry(.0018, 8, 6), glow); e.position.x = .008; b.add(e) }
    for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.008, 12), wing); w.scale.set(1.3, .6, 1); w.position.set(.001, .004, s * .006); w.rotation.set(Math.PI / 2 - s * .6, 0, s * .2); b.add(w) }
    g.add(b)
  }
  return g
}

function shutterTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), r = R(9)
  for (let y = 0; y < 512; y += 12) { const g = x.createLinearGradient(0, y, 0, y + 12); g.addColorStop(0, '#9aa0a0'); g.addColorStop(.5, '#c4c6c0'); g.addColorStop(1, '#5d6260'); x.fillStyle = g; x.fillRect(0, y, 512, 12) }
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${110 + r() * 40},${60 + r() * 20},30,${.15 + r() * .3})`; const xx = r() * 512, yy = r() * 512; x.fillRect(xx, yy, 2 + r() * 6, 10 + r() * 80) }
  const g2 = x.createLinearGradient(0, 380, 0, 512); g2.addColorStop(0, 'rgba(60,45,30,0)'); g2.addColorStop(1, 'rgba(60,45,30,.6)'); x.fillStyle = g2; x.fillRect(0, 380, 512, 132)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
function signTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), r = R(4)
  x.fillStyle = '#d8d1c0'; x.fillRect(0, 0, 1024, 256)
  x.font = '600 150px "Noto Sans CJK SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = 'rgba(146,84,70,.5)'; x.fillText('营业中', 512, 180)
  x.font = '36px "Noto Sans CJK SC", sans-serif'; x.fillStyle = 'rgba(80,70,60,.6)'; x.fillText('早 餐 · 豆 浆 · 油 条 · 6:00', 512, 236)
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${200 + r() * 40},${195 + r() * 40},${180 + r() * 40},${r() * .5})`; x.fillRect(r() * 1024, r() * 256, 1 + r() * 8, 1 + r() * 3) }
  for (let i = 0; i < 25; i++) { x.fillStyle = `rgba(90,70,40,${.15 + r() * .2})`; x.fillRect(r() * 1024, r() * 100, 3 + r() * 5, 60 + r() * 150) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
export function shopfront(wallMat) {
  const g = new THREE.Group(), r = R(13), O = new THREE.Object3D(), col = new THREE.Color(), leaves = []
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 5.5, .5), wallMat); wall.position.set(0, 2.75, -.25); g.add(wall)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), new THREE.MeshStandardMaterial({ map: shutterTex(), roughness: .55, metalness: .5 })); sh.position.set(0, 1.4, .02); g.add(sh)
  const box = new THREE.Mesh(new THREE.BoxGeometry(4.5, .35, .35), new THREE.MeshStandardMaterial({ color: '#7e817e', metalness: .6, roughness: .5 })); box.position.set(0, 2.98, .15); g.add(box)
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.0, .08), [wallMat, wallMat, wallMat, wallMat, new THREE.MeshStandardMaterial({ map: signTex(), roughness: .85 }), wallMat]); sign.position.set(0, 3.75, .06); g.add(sign)
  const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, .14, .7), wallMat); step.position.set(0, .07, .35); g.add(step)
  // a row of flower pots in front of the shutter
  const terra = new THREE.MeshStandardMaterial({ color: '#9a6a4c', roughness: .9 })
  const fl = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: .6 }), fc = new THREE.MeshStandardMaterial({ color: '#e0b64a', roughness: .6 })
  // air-con unit + downspout: lived-in traces
  const acM = new THREE.MeshStandardMaterial({ color: '#b9b6ad', roughness: .7, metalness: .2 }), dk = new THREE.MeshStandardMaterial({ color: '#3a3c3b', roughness: .8 })
  const ac = new THREE.Mesh(new THREE.BoxGeometry(.85, .6, .32), acM); ac.position.set(2.9, 2.2, .16); g.add(ac)
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, .02, 32), dk); fan.rotation.x = Math.PI / 2; fan.position.set(2.75, 2.2, .33); g.add(fan)
  for (let k = -3; k <= 3; k++) { const gr = new THREE.Mesh(new THREE.BoxGeometry(.44, .008, .01), acM); gr.position.set(2.75, 2.2 + k * .055, .345); g.add(gr) }
  const br = new THREE.Mesh(new THREE.BoxGeometry(.9, .03, .3), dk); br.position.set(2.9, 1.88, .16); g.add(br)
  const rustStain = new THREE.Mesh(new THREE.PlaneGeometry(.5, 1.4), new THREE.MeshStandardMaterial({ color: '#6b4a32', transparent: true, opacity: .35, roughness: 1, depthWrite: false })); rustStain.position.set(2.9, 1.15, .012); g.add(rustStain)
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 5.3, 16), new THREE.MeshStandardMaterial({ color: '#6f746f', roughness: .6, metalness: .4 })); pipe.position.set(-3.6, 2.65, .1); g.add(pipe)
  for (const y of [1, 2.4, 3.8]) { const c = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 6, 16), dk); c.rotation.x = Math.PI / 2; c.position.set(-3.6, y, .1); g.add(c) }
  const elbow = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .3, 16), pipe.material); elbow.rotation.x = Math.PI / 2.6; elbow.position.set(-3.6, .1, .22); g.add(elbow)
  const potsDef = [[-1.8, .5, 0, 0], [-1.05, .38, .08, 0], [-.5, .55, 0, 1], [.35, .42, 0, 0], [.85, .5, -.12, 0], [1.75, .36, 0, 0]]
  for (const [px, pz, tilt, empty] of potsDef) {
    const h = .22 + r() * .08, pot = new THREE.Mesh(new THREE.CylinderGeometry(.13, .09, h, 24), terra); pot.position.set(px, .14 + h / 2, pz); pot.rotation.z = tilt; g.add(pot)
    if (empty) { const crack = new THREE.Mesh(new THREE.BoxGeometry(.008, h * .7, .01), dk); crack.position.set(px + .05, .14 + h * .55, pz + .12); crack.rotation.z = .3; g.add(crack); continue }
    const soil = new THREE.Mesh(new THREE.CircleGeometry(.12, 20), new THREE.MeshStandardMaterial({ color: '#3a2c20', roughness: 1 })); soil.rotation.x = -Math.PI / 2; soil.position.set(px, .14 + h - .02, pz); g.add(soil)
    for (let k = 0; k < 90; k++) { O.position.set(px + (r() - .5) * .26, .14 + h + r() * .3, pz + (r() - .5) * .26); O.rotation.set(r() * 6, r() * 6, r() * 6); O.scale.setScalar(.05 + r() * .04); O.updateMatrix(); col.copy(PAL[Math.floor(r() * PAL.length)]).multiplyScalar(.4 + r() * .4); leaves.push({ m: O.matrix.clone(), c: col.clone() }) }
    for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), fl); f.position.set(px + (r() - .5) * .22, .14 + h + .2 + r() * .14, pz + (r() - .5) * .22); f.scale.y = .5; g.add(f); const c = new THREE.Mesh(new THREE.SphereGeometry(.008, 8, 6), fc); c.position.copy(f.position).add(V(0, .01, 0)); g.add(c) }
  }
  g.add(leafMesh(leaves, leafTex()))
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
  return g
}
