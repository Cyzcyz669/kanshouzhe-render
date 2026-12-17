// Stylized-real environment kit, ported from ideas in norio/tokyo-platform (MIT):
// Poly Haven CC0 surfaces + HDR sky, per-leaf foliage (overgrowth.ts), crack/patina breakup (patina.ts).
import * as THREE from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
const TL = new THREE.TextureLoader()
const tex = async (f, rep, srgb = true) => { const t = await TL.loadAsync('/tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
function R(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }

function leafTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d')
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(64, 250); x.bezierCurveTo(4, 190, 10, 60, 64, 4); x.bezierCurveTo(118, 60, 124, 190, 64, 250); x.fill()
  x.strokeStyle = 'rgba(150,150,120,.7)'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 250); x.lineTo(64, 10); x.stroke()
  x.lineWidth = 1.5; for (let i = 0; i < 7; i++) { const y = 220 - i * 28; x.beginPath(); x.moveTo(64, y); x.lineTo(24, y - 30); x.moveTo(64, y); x.lineTo(104, y - 30); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
const PAL = [0x89ad2b, 0x3b701d, 0x86ae26, 0xa6c639, 0x548e14, 0x639d2a, 0x287133, 0xc4c946, 0x4c8f23].map(c => new THREE.Color(c))

// many leaves as one InstancedMesh: bushes, ivy curtains, ground cover
function foliage(parts, r) {
  const n = parts.reduce((a, p) => a + p.n, 0)
  const geo = new THREE.PlaneGeometry(1, 2, 1, 2); geo.translate(0, 1, 0)
  const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, -y * y * .12) } geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: .5, side: THREE.DoubleSide, roughness: .7 })
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.18,.24,.08);') } // fake translucency
  const im = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), c = new THREE.Color(); let k = 0
  for (const p of parts) for (let i = 0; i < p.n; i++) {
    p.place(o, r); o.updateMatrix(); im.setMatrixAt(k, o.matrix)
    c.copy(PAL[Math.floor(r() * PAL.length)]).multiplyScalar(.3 + r() * .45); if (p.dry && r() < .25) c.setHex(0xb89a5c).multiplyScalar(.7)
    im.setColorAt(k++, c)
  }
  im.castShadow = true; im.receiveShadow = true; im.userData.noLine = true; return im
}

export async function buildStreet(renderer, M) {
  const r = R(91), g = new THREE.Group()
  const [ff, cm, cw, cwn, cwr, rust] = await Promise.all([tex('forest_floor_diff_2k.jpg', 7), tex('concrete_moss_diff_2k.jpg', 3), tex('concrete_floor_worn_001_diff_2k.jpg', 1), tex('concrete_floor_worn_001_nor_gl_2k.jpg', 1, false), tex('concrete_floor_worn_001_rough_2k.jpg', 1, false), tex('rusty_metal_04_diff_2k.jpg', 1)])
  const hdr = await new RGBELoader().loadAsync('/tex/qwantani_sunrise_puresky.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromEquirectangular(hdr).texture
  // ground: forest floor with a mossy concrete road strip
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ map: ff, roughness: 1 })); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; g.add(gnd)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 70), new THREE.MeshStandardMaterial({ map: cm, roughness: .95 })); road.rotation.x = -Math.PI / 2; road.rotation.z = .35; road.position.y = .005; road.receiveShadow = true; g.add(road)
  // buildings: worn concrete with window recesses, rust shutters
  const wallMat = new THREE.MeshStandardMaterial({ map: cw, normalMap: cwn, roughnessMap: cwr, color: '#d8d2c6' })
  const rustMat = new THREE.MeshStandardMaterial({ map: rust, roughness: .85, metalness: .3 })
  const blds = []
  for (let k = 0; k < 6; k++) {
    const w = 5 + r() * 3, h = 8 + r() * 10, d = 5
    const b = new THREE.Group(); b.position.set(-15 + k * 6.2, 0, -9 - r() * 4); b.rotation.y = (r() - .5) * .08
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); body.position.y = h / 2; b.add(body)
    for (let fy = 1.2; fy < h - 1; fy += 2.6) for (let fx = -w / 2 + 1; fx < w / 2 - .6; fx += 1.6) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.3, .1), r() < .35 ? rustMat : new THREE.MeshStandardMaterial({ color: '#15181a', roughness: .3, metalness: .1 })); win.position.set(fx + .4, fy + .6, d / 2 + .01); b.add(win)
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.1, .08, .25), wallMat); sill.position.set(fx + .4, fy - .1, d / 2 + .1); b.add(sill)
    }
    b.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true } }); g.add(b); blds.push({ b, w, h, d })
  }
  // foliage: ivy curtains on facades, bushes along the street, ground cover
  const parts = []
  for (const { b, w, h, d } of blds) {
    const strands = 10 + Math.floor(r() * 10)
    parts.push({ n: strands * 220, place: (o, r) => { const sx = b.position.x + (Math.floor(r() * strands) / strands - .5) * w, top = h * (.55 + r() * .45), t = Math.pow(r(), .8); o.position.set(sx + Math.sin(t * 9) * .3 + (r() - .5) * .5, top - t * top * .9, b.position.z + d / 2 + .06 + r() * .14); o.rotation.set(-.3 + (r() - .5) * 1.2, (r() - .5) * 1.4, Math.PI + (r() - .5) * 1.8); const s = .06 + r() * .05; o.scale.set(s, s, s) } })
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, dd = 4 + r() * 10, cx = Math.cos(a) * dd, cz = Math.sin(a) * dd * .8 - 2, R0 = .4 + r() * 1.1
    if (Math.abs(cx * Math.cos(.35) + cz * Math.sin(.35)) < 2.4 && dd < 7) continue
    parts.push({ n: 700, place: (o, r) => { const u = r() * 6.28, v = Math.acos(2 * r() - 1) * .55; const rr = R0 * Math.cbrt(.4 + r() * .6); o.position.set(cx + Math.sin(v) * Math.cos(u) * rr, R0 * .7 + Math.cos(v) * rr * .9 - .2, cz + Math.sin(v) * Math.sin(u) * rr); o.lookAt(cx, -R0, cz); o.rotateX(-1.2 + r() * .6); o.rotateZ(r() * 6.28); const s = .08 + r() * .06; o.scale.set(s, s, s) } })
  }
  parts.push({ n: 60000, dry: true, place: (o, r) => { const a = r() * 6.28, dd = 1.3 + Math.pow(r(), .6) * 14; o.position.set(Math.cos(a) * dd, 0, Math.sin(a) * dd - 1); o.rotation.set((r() - .5) * .9, r() * 6.28, (r() - .5) * .5); const s = .025 + r() * .03; o.scale.set(s * .6, s * (1 + r() * 1.4), s) } })
  g.add(foliage(parts, r))
  return { group: g, env, hdr }
}
