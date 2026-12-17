# blender -b --factory-startup -P ph_scene.py -- ASSETDIR OUT.png
import bpy, sys, os, glob
A, OUT = sys.argv[sys.argv.index("--")+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def append_all(blend, kind):
    with bpy.data.libraries.load(blend, link=False) as (src, dst):
        setattr(dst, kind, list(getattr(src, kind)))
    return getattr(dst, kind)
# ground: mossy cobblestone material on a 20m plane
bpy.ops.mesh.primitive_plane_add(size=20)
ground = bpy.context.active_object
mats = append_all(glob.glob(f"{A}/mossy_cobblestone/*.blend")[0], "materials")
ground.data.materials.append(mats[0])
# grass + mossy rocks: append objects, keep in a hidden collection, scatter with a hair particle system
col = bpy.data.collections.new("scatter"); sc.collection.children.link(col)
for name in ("grass_medium_01", "rock_moss_set_01"):
    for ob in append_all(glob.glob(f"{A}/{name}/*.blend")[0], "objects"):
        if ob.type == 'MESH': col.objects.link(ob); ob.location = (0, 0, -100)
mod = ground.modifiers.new("scatter", 'PARTICLE_SYSTEM'); ps = mod.particle_system.settings
ps.type = 'HAIR'; ps.use_advanced_hair = True; ps.count = 3000; ps.hair_length = 1
ps.render_type = 'COLLECTION'; ps.instance_collection = col; ps.use_rotations = True
ps.rotation_mode = 'NOR'; ps.phase_factor_random = 2.0; ps.particle_size = 1; ps.size_random = 0.5
# HDRI world
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
env = w.node_tree.nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(glob.glob(f"{A}/forest_slope/*.hdr")[0])
w.node_tree.links.new(env.outputs[0], w.node_tree.nodes["Background"].inputs[0])
# camera low over the ground
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
cam.location = (0, -8, 1.2); cam.rotation_euler = (1.45, 0, 0); sc.camera = cam
# Cycles CPU, low-res test
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.render.resolution_x, sc.render.resolution_y = 480, 270; sc.render.threads_mode = 'AUTO'
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend")
