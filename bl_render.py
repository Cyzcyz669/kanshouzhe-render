# blender -b -P bl_render.py -- scene.glb meta.json out.png samples W H
import bpy, sys, json, math, mathutils
a = sys.argv[sys.argv.index('--')+1:]
glb, metaf, out = a[0], a[1], a[2]; spp = int(a[3]); W, H = int(a[4]), int(a[5])
meta = json.load(open(metaf))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
for o in list(bpy.data.objects):
    if 'FAKE_RAY' in o.name: bpy.data.objects.remove(o)
sc = bpy.context.scene
R = mathutils.Matrix.Rotation(math.radians(90), 4, 'X')
def cv(p): return mathutils.Vector((p[0], -p[2], p[1]))
# camera
c = meta['cam']; cd = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
co.location = cv(c['pos'])
q = mathutils.Quaternion((c['quat'][3], c['quat'][0], c['quat'][1], c['quat'][2]))
co.rotation_mode = 'QUATERNION'; co.rotation_quaternion = R.to_quaternion() @ q
cd.sensor_fit = 'VERTICAL'; cd.angle_y = math.radians(c['fov']); cd.clip_start = .02; cd.clip_end = 2000
if meta.get('dof'):
    cd.dof.use_dof = True; cd.dof.focus_distance = meta['dof']['focus']; cd.dof.aperture_fstop = 2.8
# sun
k = meta['key']; d = cv(k['target']) - cv(k['pos'])
sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); sc.collection.objects.link(so)
so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
col = k['color'].lstrip('#'); sd.color = tuple(int(col[i:i+2], 16)/255 for i in (0, 2, 4)); sd.energy = 4.5; sd.angle = math.radians(1.5)
# world HDR
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(bpy.path.abspath('//tex/qwantani_sunrise_puresky.hdr') if False else 'tex/qwantani_sunrise_puresky.hdr')
bg = nt.nodes['Background'] if 'Background' in nt.nodes else nt.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value = .8
nt.links.new(env.outputs[0], bg.inputs[0])
outn = nt.nodes.get('World Output') or nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], outn.inputs[0])
# volumetric morning haze in a bounded box around the camera (world volume would block the sun)
if meta.get('fog') and len(a) > 6 and a[6] == 'fog':
    f = meta['fog']; col = f['color'].lstrip('#'); fc = tuple(int(col[i:i+2], 16)/255 for i in (0, 2, 4))
    bpy.ops.mesh.primitive_cube_add(size=1, location=co.location); vb = bpy.context.active_object; vb.scale = (60, 60, 20)
    vm = bpy.data.materials.new('haze'); vm.use_nodes = True; vn = vm.node_tree; vn.nodes.remove(vn.nodes['Principled BSDF'])
    vs = vn.nodes.new('ShaderNodeVolumePrincipled'); vs.inputs['Color'].default_value = (*fc, 1); vs.inputs['Density'].default_value = f['density'] * .25; vs.inputs['Anisotropy'].default_value = .6
    vn.links.new(vs.outputs[0], vn.nodes['Material Output'].inputs['Volume']); vb.data.materials.append(vm)
# render
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_denoising = True
try: cy.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.max_bounces = 6; cy.volume_bounces = 1; cy.volume_step_rate = 4
cy.caustics_reflective = cy.caustics_refractive = False; cy.blur_glossy = 1.0
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = -0.3
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('DONE', out)
