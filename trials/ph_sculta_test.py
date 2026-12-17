# Blender 4.3 headless test: import a Sculta-made GLB, apply Poly Haven CC0 rusty metal
# (box-projected, so UVs are not required), light with a Poly Haven HDRI, render 480x270 Cycles CPU.
# Usage: blender -b --factory-startup --python ph_sculta_test.py -- part.glb tex_dir hdri.hdr out.png
import bpy, sys, os
argv = sys.argv[sys.argv.index("--") + 1:]
glb, tex, hdri, out = argv

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# --- material from Poly Haven maps
m = bpy.data.materials.new("rusty_metal_02"); m.use_nodes = True
nt = m.node_tree; n = nt.nodes; l = nt.links
bsdf = n["Principled BSDF"]
tc = n.new("ShaderNodeTexCoord")
def img(name, noncolor):
    t = n.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(tex, name))
    if noncolor: t.image.colorspace_settings.name = "Non-Color"
    t.projection = "BOX"; t.projection_blend = 0.2
    l.new(tc.outputs["Object"], t.inputs["Vector"]); return t
d = img("rusty_metal_02_diff_1k.jpg", False)
r = img("rusty_metal_02_rough_1k.jpg", True)
a = img("rusty_metal_02_arm_1k.jpg", True)   # AO/Rough/Metal packed
nm = img("rusty_metal_02_nor_gl_1k.jpg", True)
sep = n.new("ShaderNodeSeparateColor"); l.new(a.outputs["Color"], sep.inputs["Color"])
nmap = n.new("ShaderNodeNormalMap")
l.new(d.outputs["Color"], bsdf.inputs["Base Color"])
l.new(r.outputs["Color"], bsdf.inputs["Roughness"])
l.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
l.new(nm.outputs["Color"], nmap.inputs["Color"]); l.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
for o in objs:
    o.data.materials.clear(); o.data.materials.append(m)

# --- world HDRI
w = bpy.data.worlds.new("W"); bpy.context.scene.world = w; w.use_nodes = True
env = w.node_tree.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(hdri)
w.node_tree.links.new(env.outputs["Color"], w.node_tree.nodes["Background"].inputs["Color"])

# --- camera framing all meshes
bpy.ops.object.camera_add(location=(6, -6, 4)); cam = bpy.context.object
bpy.context.scene.camera = cam
tgt = bpy.data.objects.new("tgt", None); bpy.context.scene.collection.objects.link(tgt)
c = cam.constraints.new("TRACK_TO"); c.target = tgt; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"

s = bpy.context.scene
s.render.engine = "CYCLES"; s.cycles.device = "CPU"
s.cycles.samples = 32; s.cycles.use_denoising = True   # OpenImageDenoise runs on CPU
s.render.resolution_x, s.render.resolution_y = 480, 270
s.render.filepath = out
bpy.ops.render.render(write_still=True)
print("WROTE", out)
