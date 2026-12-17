// Export Guardian-07 alone (shot S10 pose, t=0) as GLB for Blender. Materials named by key; instanced moss baked to plain mesh.
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeMats, guardian } from './models.js'
window.exportGuardian = async (opts) => {
  const M = makeMats(); for (const k in M) M[k].name = k
  const gd = guardian(M, opts.g)
  gd.userData.head.rotation.z = opts.headZ
  gd.position.set(...opts.pos); gd.rotation.y = opts.rotY
  gd.updateMatrixWorld(true)
  const ims = []; gd.traverse(o => { if (o.isInstancedMesh) ims.push(o) })
  for (const im of ims) {
    const gs = [], m = new THREE.Matrix4()
    for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const g = im.geometry.clone(); g.applyMatrix4(m); gs.push(g.toNonIndexed ? g.toNonIndexed() : g) }
    const mesh = new THREE.Mesh(mergeGeometries(gs), im.material); mesh.name = 'moss'
    mesh.position.copy(im.position); mesh.rotation.copy(im.rotation); mesh.scale.copy(im.scale)
    im.parent.add(mesh); im.parent.remove(im)
  }
  const root = new THREE.Scene(); root.add(gd)
  const glb = await new Promise((res, rej) => new GLTFExporter().parse(root, res, rej, { binary: true, maxTextureSize: 1024 }))
  return btoa(new Uint8Array(glb).reduce((s, x) => s + String.fromCharCode(x), ''))
}
window.ready = true
