# blender -b --factory-startup -P ext_scene.py -- OUT.png   (needs ivygen + antlandscape extensions installed)
import bpy, sys, os, addon_utils
OUT = sys.argv[sys.argv.index("--")+1]
for m in ("bl_ext.user_default.ivygen", "bl_ext.user_default.antlandscape"):
    addon_utils.enable(m, default_set=True, persistent=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for m in ("bl_ext.user_default.ivygen", "bl_ext.user_default.antlandscape"):
    addon_utils.enable(m, default_set=True)
sc = bpy.context.scene
# 1) Terraced Mars-like hill: A.N.T. Landscape with Quantize strata (terraces)
bpy.ops.mesh.landscape_add(refresh=True, mesh_size_x=40, mesh_size_y=40, subdivision_x=256, subdivision_y=256,
                           height=6, strata_type='4', strata=8)   # '4' = Quantize -> stepped terraces
land = bpy.context.active_object; land.name = "terraces"
mat = bpy.data.materials.new("mars"); mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.45, 0.18, 0.08, 1)
land.data.materials.append(mat)
# 2) Ruin wall + ivy grown from the 3D cursor at its base
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -6, 2)); wall = bpy.context.active_object
wall.scale = (6, 0.4, 4); bpy.ops.object.transform_apply(scale=True)
sc.cursor.location = (0, -6.25, 0.05)
p = bpy.context.window_manager.ivy_gen_props
p.maxIvyLength = 6.0; p.ivySize = 0.03; p.ivyLeafSize = 0.06; p.randomSeed = 7; p.maxTime = 30
bpy.ops.curve.ivy_gen(updateIvy=True)   # updateIvy=True required, else execute() returns PASS_THROUGH
# light/camera
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN')); sun.data.energy = 4
sun.rotation_euler = (0.9, 0.2, 0.6); sc.collection.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
cam.location = (0, -16, 4); cam.rotation_euler = (1.35, 0, 0); sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
sc.render.resolution_x, sc.render.resolution_y = 480, 270
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend")
