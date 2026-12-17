# debug: line up each Poly Haven plant object (as normalized in s10_scene) to see what they are
import bpy, sys, glob, math
import numpy as np
from mathutils import Matrix, Vector
argv = sys.argv[sys.argv.index('--') + 1:]; A, OUT = argv[0], argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
rows = [['grass_medium_01'], ['grass_medium_02'], ['grass_bermuda_01'], ['weed_plant_02', 'nettle_plant', 'dandelion_01'], ['fern_02', 'periwinkle_plant', 'shrub_02']]
for ri, aids in enumerate(rows):
    x = 0
    for aid in aids:
        f = glob.glob(f'{A}/{aid}/*.blend')[0]
        with bpy.data.libraries.load(f, link=False) as (s, d): d.objects = list(s.objects)
        for o in d.objects:
            if o is None or o.type != 'MESH' or ('LOD' in o.name and 'LOD0' not in o.name) or any(t in o.name.lower() for t in ('geometry', 'geonodes', '_geo')): continue
            mw = o.matrix_world.copy(); o.parent = None; me = o.data.copy(); me.transform(mw); o.data = me; o.matrix_world = Matrix.Identity(4)
            co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); mn, mx = co.min(0), co.max(0)
            ext = mx - mn; s = 1 / max(ext[2], .5 * max(ext[0], ext[1])); me.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2])))
            sc.collection.objects.link(o); o.location = (x, ri * 1.6, 0); x += 1.2; print(ri, o.name, ext)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.
sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 4; so = bpy.data.objects.new('s', sd); sc.collection.objects.link(so); so.rotation_euler = (.8, 0, .5)
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co
co.location = (8, -9, 6); co.rotation_euler = (Vector((8, 3.5, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cd.lens = 22
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 32
sc.render.resolution_x, sc.render.resolution_y = 1000, 600; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
