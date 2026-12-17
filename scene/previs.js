// 《看守者》灰模预演 — 35 shots, 4:50, 12 fps. window.renderFrame(f) -> jpeg dataURL
import * as THREE from 'three'
import { makeMats, guardian, canopy, harvester, printer, tower, rng } from './models.js'

const W = innerWidth, H = innerHeight, FPS = 12
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H); renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out)
const ctx = out.getContext('2d')

const CLAY = new THREE.MeshStandardMaterial({ color: '#b9b7b2', roughness: .85 })
const CLAYD = new THREE.MeshStandardMaterial({ color: '#7d7b77', roughness: .9 })
const CLAYL = new THREE.MeshStandardMaterial({ color: '#d6d3cc', roughness: .8 })
const ACC = new THREE.MeshStandardMaterial({ color: '#c4682c', roughness: .6 })
const M = makeMats()
function clay(g, keepLidar = true) {
  g.traverse(o => {
    if (!o.isMesh) return
    if (keepLidar && o.material === M.lidar) { o.material = o.material.clone(); o.userData.lidar = true; return }
    const c = o.material && o.material.color ? o.material.color.getHSL({}).l : .6
    o.material = c < .25 ? CLAYD : CLAY; o.castShadow = o.receiveShadow = true
  })
  return g
}
const lidars = g => { const a = []; g.traverse(o => { if (o.userData.lidar) a.push(o.material) }); return a }

// ---------- robot stock: two gait poses per guardian, swapped to read as stepping ----------
function walker(opts = {}) {
  const g = new THREE.Group()
  const a = clay(guardian(M, { deploy: opts.deploy ?? 0, gait: true })), b = clay(guardian(M, { deploy: opts.deploy ?? 0, gait: true, alt: true })), s = clay(guardian(M, { deploy: opts.deploy ?? 0 }))
  g.add(a, b, s); g.userData = { a, b, s, heads: [a, b, s].map(x => x.userData.head) }
  g.pose = (mode, t) => { const st = Math.floor(t / .45) % 2; a.visible = mode === 'walk' && st === 0; b.visible = mode === 'walk' && st === 1; s.visible = mode !== 'walk'; g.children.forEach(c => c.position.y = mode === 'walk' ? Math.abs(Math.sin(t / .45 * Math.PI)) * .02 : 0) }
  g.head = (pitch, yaw = 0) => g.userData.heads.forEach(h => { h.rotation.z = pitch; h.rotation.y = yaw })
  g.lidar = (col, k = 1) => [a, b, s].forEach(x => lidars(x).forEach(m => { m.emissive.set(col); m.emissiveIntensity = 3.2 * k }))
  g.pose('stand', 0); return g
}

// ---------- scene plumbing ----------
let scene, cam, sun, hemi, root
function fresh(bg = '#9aa0a3', fog = null) {
  scene = new THREE.Scene(); scene.background = new THREE.Color(bg)
  if (fog) scene.fog = new THREE.FogExp2(bg, fog)
  hemi = new THREE.HemisphereLight('#e8ecef', '#55524c', 1.1); scene.add(hemi)
  sun = new THREE.DirectionalLight('#fff4e6', 2.2); sun.position.set(30, 40, 20); sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.far = 200; scene.add(sun, sun.target)
  root = new THREE.Group(); scene.add(root)
  cam = new THREE.PerspectiveCamera(40, W / H, .05, 4000)
}
const sunAt = (x, y, z, w = 40) => { sun.position.set(x, y, z); const sc = sun.shadow.camera; sc.left = sc.bottom = -w; sc.right = sc.top = w; sc.far = Math.hypot(x, y, z) * 3; sc.updateProjectionMatrix() }
const add = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); root.add(o); return o }
const box = (w, h, d, mat = CLAY) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = m.receiveShadow = true; return m }
const cylm = (r1, r2, h, mat = CLAY, seg = 24) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.castShadow = m.receiveShadow = true; return m }
const sph = (r, mat = CLAY, d = 2) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, d), mat); m.castShadow = m.receiveShadow = true; return m }
const ground = (s = 400, mat = CLAY) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; root.add(g); return g }
const tree = (h = 6) => { const g = new THREE.Group(); g.add(cylm(h * .03, h * .045, h * .5, CLAYD, 8).translateY(h * .25)); const c = sph(h * .28, CLAYL, 1); c.position.y = h * .7; c.scale.y = 1.2; g.add(c); return g }
const ease = u => u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u)
const lerp3 = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u)
function camMove(p0, t0, p1, t1, u, fov = 40) { u = ease(u); cam.position.set(...lerp3(p0, p1, u)); cam.lookAt(...lerp3(t0, t1, u)); cam.fov = fov; cam.updateProjectionMatrix() }
function city(r, n = 60, spread = 160, opts = {}) {
  for (let i = 0; i < n; i++) {
    const x = (r() - .5) * spread, z = (r() - .5) * spread; if (opts.clear && Math.abs(x) < opts.clear) continue
    if (opts.zmax != null && z > opts.zmax) continue
    const h = 8 + r() * (opts.tall ?? 40), w = 8 + r() * 10; add(box(w, h, w), x, h / 2, z)
    for (let k = 0; k < (opts.trees ?? 4); k++) { const t = tree(4 + r() * 8); add(t, x + (r() - .5) * w * 1.4, k === 0 && r() < .4 ? h : 0, z + (r() - .5) * w * 1.4) }
  }
}
function rocket(h = 40) { const g = new THREE.Group(); g.add(cylm(h * .06, h * .06, h * .85, CLAYL, 32).translateY(h * .425)); g.add(new THREE.Mesh(new THREE.ConeGeometry(h * .06, h * .15, 32), CLAYL).translateY(h * .925)); for (let k = 0; k < 4; k++) { const f = box(.4, h * .12, h * .06); f.position.set(Math.cos(k * 1.57) * h * .07, h * .06, Math.sin(k * 1.57) * h * .07); f.rotation.y = -k * 1.57; g.add(f) } g.traverse(o => o.castShadow = true); return g }
function launchTower(h = 70) { const g = new THREE.Group(); for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) g.add(cylm(.4, .4, h, CLAYD, 6).translateX(x).translateY(h / 2).translateZ(z)); for (let y = 4; y < h; y += 6) g.add(box(7, .4, 7, CLAYD).translateY(y)); g.add(box(10, 1, 2, CLAYD).translateY(h * .7).translateX(-6)); return g }

// ---------- overlay text ----------
let OV = {}
function overlay(s, t) {
  ctx.drawImage(renderer.domElement, 0, 0)
  if (OV.black != null) { ctx.fillStyle = `rgba(0,0,0,${OV.black})`; ctx.fillRect(0, 0, W, H) }
  if (OV.hud) { ctx.fillStyle = 'rgba(8,14,18,.55)'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#a6ecff'; ctx.lineWidth = 1.5; ctx.strokeRect(40, 40, W - 80, H - 80); OV.hud(ctx) }
  if (OV.sub) { ctx.font = `${OV.subSize || 26}px "Noto Sans CJK SC", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = OV.subCol || 'rgba(240,238,232,.95)'; ctx.fillText(OV.sub, W / 2, OV.subY || H - 52) }
  if (OV.title) { ctx.globalAlpha = OV.titleA ?? 1; ctx.font = `600 64px "Noto Serif CJK SC", "Noto Sans CJK SC", serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#f0ede6'; ctx.fillText(OV.title, W / 2, H / 2 - 90); ctx.globalAlpha = 1 }
  // slate
  ctx.textAlign = 'left'; ctx.font = '600 18px "Noto Sans CJK SC", sans-serif'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(14, 12, 212, 50)
  ctx.fillStyle = '#ffd38a'; ctx.fillText(`镜 ${String(s.n).padStart(2, '0')} · ${s.d.toFixed(0)} 秒`, 24, 33)
  ctx.font = '13px "Noto Sans CJK SC", sans-serif'; ctx.fillStyle = '#ddd'; ctx.fillText(`${s.act}  ${(t).toFixed(1)}s`, 24, 53)
}

// ---------- the 35 shots ----------
const S = []
const shot = (d, act, build) => S.push({ n: S.length + 1, d, act, build })
const BLACK = (txt, sub) => () => { fresh('#000'); cam.position.set(0, 0, 5); return t => { OV.black = 1; OV.sub = txt ? txt : null; OV.subY = H / 2 + 10; OV.subSize = 30 } }

// 冷开场
shot(6, '冷开场', () => { fresh('#000'); cam.position.set(0, 0, 5); return t => { OV.black = 1; OV.sub = t > 1.5 ? '塔台：“方舟十七号，最终检查完毕。”' : null; OV.subSize = 24 } })
let LAUNCH = () => { const r = rng(3); ground(1200, CLAYD); const sea = new THREE.Mesh(new THREE.PlaneGeometry(2000, 800), new THREE.MeshStandardMaterial({ color: '#3d4247', roughness: .25, metalness: .3 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, .05, -500); root.add(sea); add(launchTower(), 0, 0, -120); const rk = add(rocket(55), -7, 0, -120); const steam = []; for (let i = 0; i < 26; i++) { const s = sph(6 + r() * 6, CLAYL, 1); s.material = CLAYL; add(s, (r() - .5) * 60, 3, -110 + (r() - .5) * 30); s.scale.setScalar(.01); steam.push(s) } return { rk, steam } }
shot(6, '冷开场', () => { fresh('#2b3440', .0016); sunAt(-200, 30, -300, 200); sun.intensity = .8; sun.color.set('#e9c9a0'); hemi.intensity = .5; const L = LAUNCH(); const sp = new THREE.SpotLight('#fff', 4e4, 400, .18, .5); sp.position.set(60, 40, -40); sp.target = L.rk; root.add(sp); camMove([40, 8, 120], [-5, 30, -120], [40, 8, 120], [-5, 30, -120], 0, 32); return t => { L.steam.forEach((s, i) => { s.scale.setScalar(.4 + .1 * Math.sin(t + i)) }); OV.sub = ['十', '九', '八', '七', '六', '五'][Math.min(5, Math.floor(t))] + '……' } })
shot(4, '冷开场', () => { fresh('#2b3440', .02); sunAt(-30, 6, -60, 10); sun.intensity = 1; sun.color.set('#e08a3c'); hemi.intensity = .5; ground(200, new THREE.MeshStandardMaterial({ color: '#555', roughness: .15, metalness: .2 })); for (let i = 0; i < 4; i++) { const w = walker(); w.rotation.y = Math.PI / 2; add(w, i * 2.4 - 1.2, 0, 0) } return t => { camMove([4.2, .35, 3.4], [0, .25, 0], [3.8, .3, 3.0], [0, .25, 0], t / 4, 34); OV.sub = ['三', '二', '一', ''][Math.min(3, Math.floor(t * .9))] } })
shot(8, '冷开场', () => { fresh('#2b3440', .0016); sunAt(-200, 30, -300, 200); sun.intensity = .8; hemi.intensity = .5; const L = LAUNCH(); const fire = new THREE.PointLight('#e08a3c', 0, 600, 1.2); root.add(fire); camMove([45, 5, -10], [-5, 30, -120], [45, 5, -10], [-5, 30, -120], 0, 40); return t => { const up = Math.max(0, t - 1.6); fire.intensity = t > 1 ? 4e4 : 0; fire.position.set(-7, L.rk.position.y + 2, -118); L.rk.position.y = up * up * 1.6; L.steam.forEach((s, i) => { const k = Math.max(0, t - 1) * (1 + (i % 5) * .3); s.scale.set(Math.min(2.6, .3 + k * .9), Math.min(1.4, .3 + k * .4), Math.min(1.6, .3 + k * .6)); s.position.x += (s.position.x > 0 ? 1 : -1) * .3 * (t > 1) }); OV.black = t < 1.6 && t > 1 ? .5 : null } })
shot(6, '冷开场', () => { fresh('#2b3440', .002); sunAt(-30, 20, -200, 20); sun.color.set('#e08a3c'); sun.intensity = 2.5; hemi.intensity = .3; ground(600, CLAYD); const ws = []; for (let i = 0; i < 6; i++) { const w = walker(); w.rotation.y = Math.PI / 2; w.head(.35); w.lidar('#000', 0); ws.push(add(w, i * 2.6 - 6.5, 0, 0)) } const pt = sph(.8, new THREE.MeshBasicMaterial({ color: '#ffc27a' })); add(pt, 0, 30, -200); return t => { camMove([0, 2.0, 12], [0, 2.5, -10], [0, 1.8, 11], [0, 4, -10], t / 6, 40); ws.forEach((w, i) => { if (t > .6 + i * .45) w.lidar('#a6ecff', 1) }); pt.position.y = 30 + t * 16; pt.scale.setScalar(1 - t * .12); if (t > 4) { OV.black = Math.min(1, (t - 4) / .5); OV.sub = '2138 年，最后一批人类离开地球。'; OV.subY = H / 2 + 10 } } })
// 第一幕
shot(6, '第一幕 还给自然', () => { fresh('#000'); cam.position.set(0, 0, 5); return t => { OV.black = 1; OV.sub = '12 年后'; OV.subY = H / 2 + 10; OV.subSize = 30 } })
const GREEN = (fog = .006) => { fresh('#c9d3c6', fog); sunAt(80, 50, -60, 120); sun.color.set('#ffe7c4'); hemi.intensity = 1.2 }
shot(10, '第一幕 还给自然', () => { GREEN(.004); const r = rng(7); ground(1200); city(r, 140, 420, { trees: 6, tall: 60 }); const river = new THREE.Mesh(new THREE.PlaneGeometry(30, 900), new THREE.MeshStandardMaterial({ color: '#8b9497', roughness: .2 })); river.rotation.x = -Math.PI / 2; river.rotation.z = .4; river.position.y = .1; root.add(river); for (let i = 0; i < 14; i++) { add(box(4, 1, 30), -40 + i * 2, 14, -60 + i * 28).rotation.y = .1; add(cylm(1, 1, 14), -40 + i * 2, 7, -60 + i * 28); add(tree(6 + r() * 4), -40 + i * 2, 14.5, -60 + i * 28) } return t => camMove([0, 120, 260], [0, 0, 0], [0, 95, 180], [0, 0, -20], t / 10, 40) })
shot(10, '第一幕 还给自然', () => { GREEN(.006); const r = rng(8); ground(800); city(r, 40, 240, { clear: 30, trees: 3, zmax: -25 }); for (let i = 0; i < 14; i++) add(tree(8 + r() * 6), (r() - .5) * 50, 0, (r() - .5) * 40); const c = add(clay(canopy(M)), -10, 0, 0); c.rotation.y = .3; const birds = []; for (let i = 0; i < 40; i++) birds.push(add(new THREE.Mesh(new THREE.TetrahedronGeometry(.4), CLAYD), -6 + (r() - .5) * 8, 26 + r() * 3, (r() - .5) * 8)); return t => { camMove([60, 12, 90], [0, 16, 0], [60, 12, 90], [0, 16, 0], 0, 38); c.position.x = -10 + ease(t / 6) * 6; birds.forEach((b, i) => { const k = Math.max(0, t - 2 - i * .02); b.position.y = 26 + k * k * .8 + (i % 7) * .1; b.position.x += k > 0 ? .08 : 0; b.rotation.y = t * 3 + i }) } })
shot(4, '第一幕 还给自然', () => { GREEN(.02); const r = rng(9); ground(200, CLAYL); for (let i = 0; i < 60; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(.1 + r() * .15, .2 + r() * .3, 5), CLAY); add(f, (r() - .5) * 8, .3, (r() - .5) * 8).castShadow = true } const c = add(clay(canopy(M)), -8.5, 0, -17); return t => { camMove([4.5, .8, 6], [0, 1.2, 0], [4.5, .8, 6], [0, 1.2, 0], 0, 34); c.position.y = .8 * (1 - ease(t / 2.5)) } })
shot(8, '第一幕 还给自然', () => { GREEN(.04); const r = rng(10); ground(200); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const h = 10 + r() * 12; add(box(7, h, 6), s * 7.5, h / 2, -k * 8 - 4) } for (let i = 0; i < 30; i++) add(sph(.06, ACC, 1), (r() - .5) * 5, .06, -r() * 12 + 2); const w = add(walker({ deploy: .3 })); w.head(-.35); return t => { camMove([1.3, .5, 6.5], [0, 1.2, -6], [1.2, .5, 6.3], [0, 1.2, -6], t / 8, 36); w.position.set(-3 + ease(t / 7) * 3.2, 0, 1.4); w.rotation.y = -.25; w.pose(t < 7 ? 'walk' : 'stand', t) } })
shot(6, '第一幕 还给自然', () => { GREEN(.03); ground(100); const w = add(walker({ deploy: .3 }), -2.1, 0, -.7); w.head(-.15); const br = add(cylm(.04, .06, 2, CLAYD, 8), .5, 1.25, -.1); br.rotation.z = 1.3; const nest = add(new THREE.Mesh(new THREE.TorusGeometry(.13, .05, 8, 20), CLAYD), 0, 1.2, 0); for (let i = 0; i < 3; i++) add(sph(.035, CLAYL, 1), -.04 + i * .04, 1.25, 0); return t => { camMove([1.1, 1.35, 1.9], [-.4, 1.15, -.1], [.9, 1.3, 1.7], [-.3, 1.18, -.1], t / 6, 36); nest.rotation.x = Math.PI / 2 + .6 * (1 - ease((t - 2) / 2)) } })
shot(6, '第一幕 还给自然', () => { GREEN(.03); ground(100); const w = add(walker({ deploy: .5 }), 0, 0, 0); const fr = add(box(.35, .03, .25, CLAYL), 0, 1.0, 0); const bees = []; const r = rng(12); for (let i = 0; i < 24; i++) bees.push(add(sph(.025, i % 3 ? CLAYD : ACC, 0), (r() - .5) * .4, 1.1, (r() - .5) * .4)); return t => { camMove([2.2, 1.2, 2.6], [0, 1.1, 0], [2.2, 1.2, 2.6], [0, 1.2, 0], 0, 36); fr.position.y = 1.0 + ease(t / 2) * .35; bees.forEach((b, i) => { const k = Math.max(0, t - 1.5 - i * .1); b.position.y = 1.1 + k * .4 + Math.sin(t * 7 + i) * .05; b.position.x += Math.sin(t * 2 + i) * .006 }) } })
shot(10, '第一幕 还给自然', () => { GREEN(.03); ground(100); const shop = add(box(6, 4, .4), 0, 2, -2); for (let i = 0; i < 18; i++) add(box(4.2, .08, .05, CLAYD), 0, .5 + i * .17, -1.78); add(box(2.6, .45, .05, ACC), 0, 3.6, -1.76); for (let i = 0; i < 6; i++) { add(cylm(.14, .1, .25), -1.6 + i * .64, .125, -1.4); add(sph(.13, CLAYL, 1), -1.6 + i * .64, .35, -1.4) } const w = add(walker({ deploy: .3 })); return t => { camMove([0, 1.1, 5.2], [0, 1.4, -2], [0, 1.1, 5.2], [0, 1.4, -2], 0, 40); if (t < 6) { w.position.set(-1.0 + t * .3, 0, -.4); w.rotation.y = 0; w.head(-.4 + (t > 4 ? .4 : 0), t > 4 ? -1.2 : 0); w.pose(t < 1 ? 'stand' : t < 3 ? 'walk' : 'stand', t) } else { const k = t - 6; w.position.set(.8 + k * 1.1, 0, -.4); w.head(0); w.pose('walk', t) } } })
// 第二幕 火星
const MARS = (fog = .004) => { fresh('#c7a98d', fog); sunAt(-80, 40, -40, 120); sun.color.set('#ffd9b0'); hemi.color.set('#f0dccb'); hemi.intensity = 1.1 }
shot(8, '第二幕 新家园', () => { fresh('#050607'); sun.position.set(-100, 20, 60); hemi.intensity = .05; const pl = add(new THREE.Mesh(new THREE.SphereGeometry(10, 96, 64), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))); const p = pl.geometry.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const g = x + .3 * Math.sin(y * 1.3) > 1 ? .45 : .7; c.push(g, g * .98, g * .94) } pl.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const r = rng(14); for (let i = 0; i < 300; i++) add(sph(.05, new THREE.MeshBasicMaterial({ color: '#fff' }), 0), (r() - .5) * 400, (r() - .5) * 250, -200); return t => { camMove([0, 0, 58], [0, 0, 0], [0, 0, 50], [0, 0, 0], t / 8, 40); pl.rotation.y = t * .03; OV.sub = t > 2 ? '火星' : null } })
shot(10, '第二幕 新家园', () => { MARS(.0011); ground(3000); const tw = add(clay(tower(M, true)), 0, 0, -400); tw.scale.setScalar(30); for (let i = 0; i < 8; i++) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(160 - i * 14, 166 - i * 14, 3, 64), i % 2 ? CLAY : CLAYL); add(ring, 0, i * 3, -60) } return t => camMove([0, 30, 220], [0, 150, -400], [0, 36, 200], [0, 190, -400], t / 10, 42) })
shot(8, '第二幕 新家园', () => { MARS(.004); ground(2000); for (let i = 0; i < 40; i++) add(box(400, .6, 6, i % 2 ? CLAYL : CLAY), 0, .3, -i * 7); const hs = []; for (let i = 0; i < 8; i++) { const h = add(clay(harvester(M)), -i * 9, 0, -i * 12); hs.push(h) } return t => { camMove([60, 70, 70], [-20, 0, -40], [50, 62, 40], [-20, 0, -60], t / 8, 40); hs.forEach((h, i) => h.position.x = -i * 9 + t * 2.5) } })
shot(8, '第二幕 新家园', () => { MARS(.006); ground(800); const p = add(clay(printer(M, .6)), 0, 0, 0); const wall = add(box(5, 1, .4, CLAY), 1, .5, 0); const r = rng(17); for (let i = 0; i < 18; i++) { add(new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12, 0, 6.3, 0, 1.6), CLAYL), -40 + (r() - .2) * 90, 0, -40 - r() * 60) } const mills = []; for (let i = 0; i < 4; i++) { add(cylm(.4, .6, 18), 30 + i * 12, 9, -70); const bl = add(new THREE.Group(), 30 + i * 12, 18, -69); for (let k = 0; k < 3; k++) bl.add(box(.5, 8, .2).translateY(0).rotateZ(k * 2.09).translateY(4)); mills.push(bl) } return t => { camMove([9, 4, 14], [0, 2, 0], [8, 4.5, 12], [0, 2, 0], t / 8, 40); wall.scale.y = 1 + t * .2; wall.position.y = (1 + t * .2) / 2; mills.forEach(m => m.rotation.z = t * .6) } })
shot(6, '第二幕 新家园', () => { MARS(.02); ground(100); for (let i = 0; i < 8; i++) { add(cylm(.03, .03, 1.2, CLAYD, 6), -2 + i * .6, .6, 0); add(sph(.08, CLAYL, 1), -2 + i * .6, 1.25, 0) } const d = add(new THREE.Group(), .4, 1.5, 0); d.add(box(.18, .06, .18, CLAYL)); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) d.add(cylm(.07, .07, .01, CLAYD, 16).translateX(x * .14).translateZ(z * .14).translateY(.04)); return t => { camMove([1.4, 1.55, 2.2], [.3, 1.4, 0], [1.2, 1.55, 1.9], [.3, 1.4, 0], t / 6, 34); d.position.y = 1.5 + Math.sin(t * 2) * .03 } })
shot(8, '第二幕 新家园', () => { MARS(.02); ground(100); add(cylm(.04, .04, 2.2), -2, 1.1, 0); add(cylm(.04, .04, 2.2), 2, 1.1, 0); const cl = new THREE.Mesh(new THREE.PlaneGeometry(.7, .8, 10, 10), new THREE.MeshStandardMaterial({ color: '#d6d3cc', side: THREE.DoubleSide })); cl.castShadow = true; add(cl, 0, 1.75, 0); const base = cl.geometry.attributes.position.array.slice(); add(box(.12, .18, .22, ACC), 1.0, .09, .6); add(box(.12, .18, .22, ACC), 1.18, .09, .6); return t => { camMove([0, 1.2, 4], [0, 1.3, 0], [.4, 1.1, 3.4], [0, 1.0, 0], t / 8, 40); const p = cl.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = base[i * 3 + 1], x = base[i * 3]; p.setZ(i, Math.sin(t * 3 + x * 4) * .12 * (.4 - y)) } p.needsUpdate = true; cl.geometry.computeVertexNormals() } })
shot(12, '第二幕 新家园', () => { MARS(.01); ground(100); add(box(3, .1, .5, CLAYL), 0, 1, 0); add(box(3, 2, .1), 0, 2.05, -.3); add(cylm(.1, .07, .18), -.2, 1.14, 0); const pl = add(new THREE.Group(), -.2, 1.23, 0); for (let i = 0; i < 5; i++) { const l = box(.02, .14, .05, CLAYD); l.position.set((i - 2) * .02, .05, 0); l.rotation.z = (i - 2) * .5 + .3; pl.add(l) } const pic = add(box(.22, .3, .005, CLAYL), .3, 1.16, .05); pic.rotation.x = -.3; add(new THREE.Mesh(new THREE.CircleGeometry(.07, 32), CLAYD), .3, 1.17, .07).rotation.x = -.3; return t => camMove([1.6, 1.4, 2.4], [0, 1.15, 0], [.3, 1.25, .8], [0, 1.15, 0], t / 12, 36) })
// 第三幕 种子
const COLD = () => { fresh('#5c6a73', .03); sunAt(0, 30, 10, 20); sun.color.set('#d6ecff'); sun.intensity = 1.4; hemi.color.set('#cfe2ee'); hemi.intensity = .7 }
shot(10, '第三幕 种子', () => { COLD(); ground(100); for (let k = 0; k < 3; k++) for (let y = 0; y < 5; y++) add(box(1.4, .05, .5), -2 + k * 2, .4 + y * .45, -2.4); const w = add(walker(), -.5, 0, -.6); w.rotation.y = Math.PI / 2; w.head(-.4); const caps = []; for (let i = 0; i < 12; i++) caps.push(add(new THREE.Mesh(new THREE.CapsuleGeometry(.04, .1, 4, 12), CLAYL), -.7 + i * .12, .9, .2)); return t => { camMove([1.8, 1.5, 3], [-.3, .9, -.3], [1.6, 1.4, 2.6], [-.3, .9, -.3], t / 10, 38); caps.forEach((c, i) => c.visible = t > i * .7) } })
shot(8, '第三幕 种子', () => { COLD(); add(box(4, 3, .1, CLAYL), 0, 1.5, 0); const marks = []; for (let i = 0; i < 12; i++) marks.push(add(box(.025, .4, .02, CLAYD), -.8 + i * .14, 1.5, .06)); return t => { camMove([0, 1.5, 1.6], [0, 1.5, 0], [.2, 1.5, 1.3], [.4, 1.5, 0], t / 8, 40); marks[11].scale.y = Math.max(.001, ease((t - 3) / 3)); OV.sub = '2139 — 2149'; OV.subY = H - 90 } })
shot(10, '第三幕 种子', () => { GREEN(.004); ground(1200); const tw = add(launchTower(), 0, 0, -120); const r = rng(23); for (let i = 0; i < 60; i++) add(tree(6 + r() * 14), (r() - .5) * 70, r() < .3 ? r() * 60 : 0, -120 + (r() - .5) * 40); add(rocket(14), 16, 0, -116); return t => camMove([40, 8, 120], [-5, 30, -120], [40, 8, 116], [-5, 30, -120], t / 10, 32) })
shot(10, '第三幕 种子', () => { fresh('#9aa7ad', .002); sunAt(-30, 20, -200, 20); sun.intensity = 1.6; ground(600, CLAYD); const w = add(walker()); w.rotation.y = Math.PI / 2; w.head(.35); const rk = add(rocket(14), 30, 0, -200); return t => { camMove([0, 1.2, 7], [0, 2.5, -10], [0, 1.0, 6], [0, 3.5, -10], t / 10, 40); const k = Math.max(0, t - 2); rk.position.y = k * k * 1.2 } })
shot(8, '第三幕 种子', () => { fresh('#030405'); sun.position.set(-50, 10, 40); hemi.intensity = .15; add(new THREE.Mesh(new THREE.SphereGeometry(6, 64, 48), CLAY), -6, -2, -10); add(sph(.12, new THREE.MeshBasicMaterial({ color: '#c46a4a' }), 1), 30, 6, -120); const c = add(new THREE.Mesh(new THREE.CapsuleGeometry(.2, .5, 4, 12), CLAYL)); c.rotation.z = 1.3; return t => { camMove([0, 0, 14], [-3, -1, -8], [0, 0, 14], [6, 1, -20], t / 8, 40); c.position.set(-10 + t * 3, 3 - t * .3, -2) } })
shot(10, '第三幕 种子', () => { MARS(.008); ground(800); for (let i = 0; i < 30; i++) add(box(200, .6, 6, i % 2 ? CLAYL : CLAY), 0, .3, -i * 7); const hs = []; for (let i = 0; i < 5; i++) hs.push(add(clay(harvester(M)), -18 + i * 9, 0, -20 - i * 4)); const cap = add(new THREE.Mesh(new THREE.CapsuleGeometry(.3, .7, 4, 12), CLAYL)); const chute = add(new THREE.Mesh(new THREE.SphereGeometry(2, 24, 8, 0, 6.3, 0, 1.3), CLAYL)); const dust = add(sph(1, CLAYL, 1), 6, 0, -6); dust.scale.setScalar(.01); return t => { camMove([18, 4, 20], [0, 4, -12], [18, 4, 20], [2, 3, -12], t / 10, 40); const k = ease(t / 4); cap.position.set(6, 30 * (1 - k) + .4, -6); chute.position.set(6, 30 * (1 - k) + 4, -6); chute.visible = t < 4.3; const d = Math.max(0, t - 4); dust.scale.set(d * 1.5, d * .6, d * 1.5); dust.visible = d > 0 && d < 4; hs.forEach((h, i) => { h.position.x = -18 + i * 9 + Math.min(t, 4.5) * 2; if (i === 0 && t > 6) h.rotation.y = -ease((t - 6) / 3) * .8 }) } })
shot(14, '第三幕 种子', () => { MARS(.03); ground(100); add(clay(printer(M, .2)), -3, 0, -1); const a = add(new THREE.Mesh(new THREE.CapsuleGeometry(.3, .7, 4, 12, ), CLAYL), 0, .4, 0); a.rotation.z = Math.PI / 2; const bag = add(box(.3, .05, .2, ACC), 0, .4, 0); return t => { camMove([1.8, 1.3, 2.2], [0, .4, 0], [1.2, 1.0, 1.4], [0, .45, 0], t / 14, 36); const k = ease((t - 3) / 3); a.scale.y = 1 - k * .5; a.position.y = .4 + k * .2; bag.position.y = .4 + ease((t - 6) / 3) * .5; if (t > 8) { OV.sub = '地球 · 守望者-07 · 第 12 批'; OV.subY = H - 90 } } })
// 第四幕 回信
const NIGHT = () => { fresh('#0e1620', .006); sunAt(-40, 60, -30, 40); sun.color.set('#9dbad8'); sun.intensity = .9; hemi.color.set('#22364a'); hemi.intensity = .6 }
const fireflies = (r, n, cx, cz, s) => { const a = []; for (let i = 0; i < n; i++) a.push(add(sph(.05, new THREE.MeshBasicMaterial({ color: '#f2d27a' }), 0), cx + (r() - .5) * s, .5 + r() * 4, cz + (r() - .5) * s)); return a }
shot(10, '第四幕 回信', () => { NIGHT(); ground(1200); const r = rng(28); city(r, 40, 300, { clear: 16, trees: 4 }); add(box(16, 20, 16), 0, 10, 0); const w = add(walker({ deploy: 0 }), 0, 20, 0); w.head(.4); const ff = fireflies(r, 200, 0, 0, 60); return t => { camMove([10, 22, 12], [0, 21, 0], [9, 21.5, 11], [0, 21.5, 0], t / 10, 40); ff.forEach((f, i) => f.position.y += Math.sin(t * 2 + i) * .01) } })
shot(10, '第四幕 回信', () => { NIGHT(); cam.position.set(0, 0, 5); return t => { OV.black = .85; OV.hud = c => { c.font = '22px "Noto Sans CJK SC", sans-serif'; c.fillStyle = '#a6ecff'; c.textAlign = 'left'; c.fillText('接收中' + '.'.repeat(1 + Math.floor(t * 2) % 3) + '  火星 → 地球  延迟 14 分 22 秒', 70, 90); const k = ease((t - 2) / 2); if (k > 0) { const w = 420 * k, h = 300 * k, x = W / 2 - w / 2, y = H / 2 - h / 2 + 20; c.fillStyle = '#c9c4ba'; c.fillRect(x, y, w, h); if (k > .9) { c.fillStyle = '#6b6e66'; c.fillRect(x + 120, y + 190, 70, 60); c.fillStyle = '#f2f0ea'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(x + 130 + (i * 37) % 55, y + 140 + (i * 23) % 50, 9, 0, 7); c.fill() } c.fillStyle = '#fff'; c.fillRect(x + 250, y + 120, 110, 140); c.fillStyle = '#4a7aa8'; c.beginPath(); c.arc(x + 305, y + 190, 40, 0, 7); c.fill() } } } } })
shot(6, '第四幕 回信', () => { NIGHT(); cam.position.set(0, 0, 5); return t => { OV.black = .85; OV.hud = c => { const s = '地球还好吗？', n = Math.min(s.length, Math.floor(t * 3)); c.font = '40px "Noto Sans CJK SC", sans-serif'; c.fillStyle = '#f2efe8'; c.textAlign = 'center'; c.fillText(s.slice(0, n), W / 2, H / 2 + 14); c.font = '16px "Noto Sans CJK SC", sans-serif'; c.fillStyle = '#a6ecff'; c.fillText(t > 4 ? '（全静音）' : '', W / 2, H - 70) } } })
shot(8, '第四幕 回信', () => { NIGHT(); ground(200); add(box(16, 20, 16), 0, 10, 0); const w = add(walker(), 0, 20, 0); w.head(.4); return t => { camMove([1.6, 21.6, 1.4], [0, 21.5, 0], [1.5, 21.6, 1.3], [0, 21.5, 0], t / 8, 34); const k = ease((t - 1) / 6); w.lidar(new THREE.Color('#a6ecff').lerp(new THREE.Color('#f2b066'), k), 1) } })
shot(10, '第四幕 回信', () => { NIGHT(); ground(1200); const r = rng(32); city(r, 60, 400, { clear: 16, trees: 4 }); add(box(16, 20, 16), 0, 10, 0); const c = add(clay(canopy(M)), -120, 0, -160); const ff = fireflies(r, 300, 0, -40, 120); const poses = [0, .25, .5, .75, 1].map(d => { const g = clay(guardian(M, { deploy: d })); g.visible = false; return add(g, 0, 20, 0) }); return t => { camMove([4, 21.5, 5], [0, 21, 0], [40, 60, 60], [-30, 10, -80], ease((t - 3) / 7), 40); const k = Math.min(4, Math.floor(ease(t / 3) * 4.99)); poses.forEach((p, i) => { p.visible = i === k; p.rotation.y = -ease((t - 2) / 3) * 2.2 }) } })
shot(6, '第四幕 回信', () => { NIGHT(); cam.position.set(0, 0, 5); return t => { OV.black = .85; OV.hud = c => { const s = '发送中——地球很好。', n = Math.min(s.length, Math.floor(t * 3)); c.font = '30px "Noto Sans CJK SC", sans-serif'; c.fillStyle = '#a6ecff'; c.textAlign = 'center'; c.fillText(s.slice(0, n), W / 2, H / 2 + 10); c.fillRect(W / 2 - 200, H / 2 + 40, 400 * Math.min(1, t / 5), 3) } } })
// 尾声
shot(12, '尾声', () => { fresh('#5a6e9a', .01); sunAt(-60, 3, -80, 10); sun.color.set('#9db7d8'); sun.intensity = 1.2; hemi.color.set('#9db7d8'); hemi.intensity = .5; add(box(3, .1, .5, CLAYD), 0, 1, 0); add(cylm(.1, .07, .18, CLAYD), -.2, 1.14, 0); for (let i = 0; i < 9; i++) add(sph(.04, CLAYD, 1), -.2 + Math.sin(i) * .08, 1.32 + (i % 3) * .04, Math.cos(i) * .05); add(sph(.025, new THREE.MeshBasicMaterial({ color: '#cfe4ff' }), 1), .6, 1.75, -1); return t => camMove([0, 1.25, 1.6], [0, 1.35, 0], [0, 1.23, 1.45], [0, 1.37, 0], t / 12, 38) })
shot(8, '尾声', () => { fresh('#5a6e9a', .01); sunAt(-60, 3, -80, 10); sun.color.set('#9db7d8'); sun.intensity = 1.2; hemi.color.set('#9db7d8'); hemi.intensity = .5; add(box(3, .1, .5, CLAYD), 0, 1, 0); add(cylm(.1, .07, .18, CLAYD), -.2, 1.14, 0); for (let i = 0; i < 9; i++) add(sph(.04, CLAYD, 1), -.2 + Math.sin(i) * .08, 1.32 + (i % 3) * .04, Math.cos(i) * .05); add(sph(.025, new THREE.MeshBasicMaterial({ color: '#cfe4ff' }), 1), .6, 1.75, -1); camMove([0, 1.23, 1.45], [0, 1.37, 0], [0, 1.23, 1.45], [0, 1.37, 0], 0, 38); return t => { OV.title = '看守者'; OV.titleA = ease((t - 1.5) / 3) } })

// ---------- timeline ----------
const starts = []; let acc = 0; for (const s of S) { starts.push(acc); acc += s.d }
window.TOTAL = acc; window.FRAMES = Math.round(acc * FPS)
let cur = -1, upd = null
window.renderFrame = f => {
  const t = f / FPS; let i = starts.findLastIndex(s => s <= t + 1e-6); i = Math.min(i, S.length - 1)
  if (i !== cur) { cur = i; OV = {}; upd = S[i].build() }
  OV = {}; upd(t - starts[i]); renderer.render(scene, cam); overlay(S[i], t - starts[i])
  return out.toDataURL('image/jpeg', .85)
}
window.shotStarts = starts.map((s, i) => [S[i].n, s, S[i].d])
window.ready = true
