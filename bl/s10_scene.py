# 看守者 shot 10 — native Blender 4.3 scene (Cycles CPU). Overgrown 2150 street, morning fog, Guardian-07.
# blender -b --factory-startup -P bl/s10_scene.py -- ASSETS GUARDIAN.glb OUT.png W H SPP
# Blender coords: Z up. three.js (x,y,z) -> Blender (x,-z,y). Street runs along +Y, camera at y=-7.07 looking down the street.
import bpy, sys, os, math, glob, time
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
A, GLB, OUT = argv[0], argv[1], argv[2]
W, H, SPP = int(argv[3]), int(argv[4]), int(argv[5])
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
rng = np.random.default_rng(2150)
UP = np.array([0., 0., 1.])

# ------------------------------------------------------------------ helpers
def link_ob(ob, coll=None): (coll or sc.collection).objects.link(ob); return ob
def node(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items(): setattr(n, k, v)
    return n
def L(nt, a, b): nt.links.new(a, b)
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = node(nt, 'ShaderNodeOutputMaterial'); return m, nt, out
_img = {}
def load_img(path, srgb=True):
    if path in _img: return _img[path]
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; _img[path] = im; return im
def tfile(aid, kind):
    f = glob.glob(f'{A}/{aid}/{aid}_{kind}_2k.*'); return f[0] if f else None
def texset(nt, aid, vec, proj='BOX'):
    o = {}
    for kind, srgb in (('diff', True), ('rough', False), ('disp', False)):
        f = tfile(aid, kind)
        if not f: print('MISSING tex', aid, kind); continue
        n = node(nt, 'ShaderNodeTexImage'); n.image = load_img(f, srgb); n.projection = proj
        if proj == 'BOX': n.projection_blend = .3
        L(nt, vec, n.inputs['Vector']); o[kind] = n.outputs['Color']
    return o
def mix(nt, fac, a, b, blend='MIX'):
    n = node(nt, 'ShaderNodeMixRGB', blend_type=blend); n.inputs[0].default_value = fac if isinstance(fac, float) else 0
    if not isinstance(fac, float): L(nt, fac, n.inputs[0])
    for i, s in ((1, a), (2, b)):
        if isinstance(s, tuple): n.inputs[i].default_value = (*s, 1) if len(s) == 3 else s
        else: L(nt, s, n.inputs[i])
    return n.outputs[0]
def math_(nt, op, a, b=None, clamp=False):
    n = node(nt, 'ShaderNodeMath', operation=op, use_clamp=clamp)
    for i, s in ((0, a), (1, b)):
        if s is None: continue
        if isinstance(s, (int, float)): n.inputs[i].default_value = s
        else: L(nt, s, n.inputs[i])
    return n.outputs[0]
def maprange(nt, x, a, b, c=0., d=1., smooth=True):
    n = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR', clamp=True)
    L(nt, x, n.inputs['Value']); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
    n.inputs['To Min'].default_value = c; n.inputs['To Max'].default_value = d; return n.outputs[0]
def noise(nt, vec, scale, detail=3., rough=.55):
    n = node(nt, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    if vec is not None: L(nt, vec, n.inputs['Vector'])
    return n.outputs['Fac']
def vscale(nt, vec, s):
    n = node(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); L(nt, vec, n.inputs[0]); n.inputs[1].default_value = s; return n.outputs[0]
def objcoord(nt, s):
    tc = node(nt, 'ShaderNodeTexCoord'); return vscale(nt, tc.outputs['Object'], (s, s, s))
def bump(nt, h, strength=.4, dist=.02):
    b = node(nt, 'ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    L(nt, h, b.inputs['Height']); return b.outputs['Normal']
def principled(nt, out, col=None, rough=None, nrm=None, **kw):
    p = node(nt, 'ShaderNodeBsdfPrincipled')
    for k, v in kw.items(): p.inputs[k].default_value = v
    for k, s in (('Base Color', col), ('Roughness', rough), ('Normal', nrm)):
        if s is None: continue
        if isinstance(s, (tuple, float)): p.inputs[k].default_value = (*s, 1) if isinstance(s, tuple) and len(s) == 3 else s
        else: L(nt, s, p.inputs[k])
    if out is not None: L(nt, p.outputs[0], out.inputs['Surface'])
    return p
def lin(hexc):
    h = hexc.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

def mesh_from(name, V, F, uv=None, face_attrs=None):
    """V (n,3) float, F (m,k) int fixed-size polys; uv (m*k,2); face_attrs {name:(type,arr)}"""
    me = bpy.data.meshes.new(name); V = np.asarray(V, np.float32); F = np.asarray(F, np.int32)
    k = F.shape[1]; me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    for an, (typ, arr) in (face_attrs or {}).items():
        a = me.attributes.new(an, typ, 'FACE'); a.data.foreach_set('color' if typ == 'FLOAT_COLOR' else 'value', np.asarray(arr, np.float32).ravel())
    me.validate(); return me
def box_mesh(name, x0, x1, y0, y1, z0, z1):
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh_from(name, V, F)
def add_box(name, b, mat, coll=None):
    ob = bpy.data.objects.new(name, box_mesh(name, *b)); ob.data.materials.append(mat); return link_ob(ob, coll)

def vnoise2(x, y, seed, scale):
    """cheap smooth 2D noise in [0,1] from summed sines (for scatter masks)"""
    r = np.random.default_rng(seed); v = np.zeros_like(x)
    for o in range(5):
        a, ph1, ph2 = r.uniform(0, 6.28), r.uniform(0, 6.28), r.uniform(0, 6.28); f = scale * (1.7 ** o) * r.uniform(.8, 1.2)
        u = x * math.cos(a) + y * math.sin(a); w = -x * math.sin(a) + y * math.cos(a)
        v += (np.sin(u * f + ph1) * np.cos(w * f * .9 + ph2)) / (1.6 ** o)
    return np.clip(.5 + v * .45, 0, 1)

# ------------------------------------------------------------------ materials
def facade_mat(name, aid, tint, s=.4, moss=.5):
    m, nt, out = newmat(name)
    T = texset(nt, aid, objcoord(nt, s))
    geo = node(nt, 'ShaderNodeNewGeometry'); pos = geo.outputs['Position']
    sep = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, pos, sep.inputs[0]); z = sep.outputs['Z']
    col = mix(nt, 1., T['diff'], tint, 'MULTIPLY')
    big = noise(nt, vscale(nt, pos, (.25, .25, .25)), 1., 3)                     # large weather blotches
    col = mix(nt, maprange(nt, big, .45, .75, 0, .35), col, (.20, .20, .16))
    streak = maprange(nt, noise(nt, vscale(nt, pos, (4.5, 4.5, .11)), 1., 4), .5, .74)  # vertical rain streaks
    col = mix(nt, math_(nt, 'MULTIPLY', streak, .55), col, (.06, .06, .05))
    base = maprange(nt, math_(nt, 'ADD', z, math_(nt, 'MULTIPLY', big, 1.2)), .2, 2.4, 1, 0)   # damp dark base
    col = mix(nt, math_(nt, 'MULTIPLY', base, .55), col, (.07, .065, .045))
    mn = noise(nt, vscale(nt, pos, (1.3, 1.3, 1.3)), 1., 5)
    mossF = math_(nt, 'MULTIPLY', maprange(nt, mn, .52, .66), math_(nt, 'ADD', math_(nt, 'MULTIPLY', base, .9), .25 * moss), True)
    mossC = mix(nt, noise(nt, vscale(nt, pos, (9, 9, 9)), 1., 3), (.035, .05, .012), (.10, .13, .03))
    col = mix(nt, mossF, col, mossC)
    rgh = math_(nt, 'ADD', T['rough'], .08, True)
    principled(nt, out, col, rgh, bump(nt, T['disp'], .35, .03))
    return m
def simple_tex_mat(name, aid, s=1., tint=(1, 1, 1), proj='BOX', rough_add=0., bstr=.3):
    m, nt, out = newmat(name); T = texset(nt, aid, objcoord(nt, s), proj)
    principled(nt, out, mix(nt, 1., T['diff'], tint, 'MULTIPLY'), math_(nt, 'ADD', T['rough'], rough_add, True), bump(nt, T['disp'], bstr, .02))
    return m

# ------------------------------------------------------------------ world, sun, camera
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
tc = node(nt, 'ShaderNodeTexCoord'); mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(44.6))
env = node(nt, 'ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(glob.glob(f'{A}/qwantani_sunrise_puresky/*.hdr')[0])
bg = node(nt, 'ShaderNodeBackground'); bg.inputs['Strength'].default_value = 1.3; wo = node(nt, 'ShaderNodeOutputWorld')
L(nt, tc.outputs['Generated'], mp.inputs[0]); L(nt, mp.outputs[0], env.inputs[0]); L(nt, env.outputs[0], bg.inputs[0]); L(nt, bg.outputs[0], wo.inputs[0])

key_from = Vector((10., 20., 6.)).normalized()   # three key light (10,6,-22) -> target (0,0,-2)
sd = bpy.data.lights.new('sun', 'SUN'); sd.color = lin('#ffcf8f'); sd.energy = 7.0; sd.angle = math.radians(1.2)
so = link_ob(bpy.data.objects.new('sun', sd)); so.rotation_euler = (-key_from).to_track_quat('-Z', 'Y').to_euler()

cd = bpy.data.cameras.new('cam'); co = link_ob(bpy.data.objects.new('cam', cd)); sc.camera = co
co.location = (0.9, -7.0667, 0.42)
co.rotation_euler = (Vector((-0.3, 6.0, 0.85)) - co.location).to_track_quat('-Z', 'Y').to_euler()
cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24; cd.angle_y = math.radians(36); cd.clip_start = .02; cd.clip_end = 500
cd.dof.use_dof = True; cd.dof.focus_distance = 7.6; cd.dof.aperture_fstop = 2.8

# ------------------------------------------------------------------ ground
def ground_mat():
    m, nt, out = newmat('ground')
    tcn = node(nt, 'ShaderNodeTexCoord'); pos = tcn.outputs['Object']
    sep = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, pos, sep.inputs[0])
    R_ = texset(nt, 'cracked_concrete', vscale(nt, pos, (.33, .33, .33)), 'FLAT')
    G_ = texset(nt, 'leafy_grass', vscale(nt, pos, (.45, .45, .45)), 'FLAT')
    F_ = texset(nt, 'forest_ground_04', vscale(nt, pos, (.4, .4, .4)), 'FLAT')
    M_ = texset(nt, 'brown_mud_02', vscale(nt, pos, (.5, .5, .5)), 'FLAT')
    V_ = texset(nt, 'gravel_floor', vscale(nt, pos, (.6, .6, .6)), 'FLAT')
    n1 = noise(nt, vscale(nt, pos, (.5, .5, .5)), 1., 4); n2 = noise(nt, vscale(nt, pos, (.17, .17, .17)), 1., 3)
    dx = math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', sep.outputs['X'], .5))
    road = maprange(nt, math_(nt, 'ADD', dx, math_(nt, 'MULTIPLY', n1, 1.6)), 3.2, 2.3)
    vergeC = mix(nt, maprange(nt, n2, .4, .6), G_['diff'], F_['diff'])
    vergeH = mix(nt, maprange(nt, n2, .4, .6), G_['disp'], F_['disp'])
    roadC = mix(nt, 1., mix(nt, maprange(nt, n1, .55, .68), R_['diff'], V_['diff']), (.72, .72, .66), 'MULTIPLY')
    roadC = mix(nt, math_(nt, 'MULTIPLY', maprange(nt, n2, .5, .62), .7), roadC, mix(nt, .5, G_['diff'], (.08, .1, .03), 'MULTIPLY'))  # moss film on road
    roadH = mix(nt, maprange(nt, n1, .55, .68), R_['disp'], V_['disp'])
    col = mix(nt, road, vergeC, roadC); hh = mix(nt, road, vergeH, roadH)
    mud = maprange(nt, noise(nt, vscale(nt, pos, (.3, .3, .3)), 1., 4), .62, .7)
    col = mix(nt, mud, col, mix(nt, .55, M_['diff'], (.5, .45, .4), 'MULTIPLY'))
    rgh = mix(nt, mud, mix(nt, road, G_['rough'], R_['rough']), (.45, .45, .45))
    col = mix(nt, 1., col, (.92, .9, .84), 'MULTIPLY')
    principled(nt, out, col, rgh, bump(nt, hh, .6, .05))
    return m
gm = ground_mat()
gob = link_ob(bpy.data.objects.new('ground', mesh_from('ground', [(-16, -14, 0), (18, -14, 0), (18, 90, 0), (-16, 90, 0)], [(0, 1, 2, 3)])))
gob.data.materials.append(gm)

# puddles: water + wet mud rim (fading alpha via 'edge' attribute)
def water_mat():
    m, nt, out = newmat('water')
    tcn = node(nt, 'ShaderNodeTexCoord')
    principled(nt, out, (.012, .014, .012), .025, bump(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (3, 3, 3)), 1., 2), .04, .01), IOR=1.33)
    return m
def rim_mat():
    m, nt, out = newmat('mudrim'); tcn = node(nt, 'ShaderNodeTexCoord')
    T = texset(nt, 'brown_mud_02', vscale(nt, tcn.outputs['Object'], (.8, .8, .8)), 'FLAT')
    at = node(nt, 'ShaderNodeAttribute', attribute_name='edge')
    a = maprange(nt, math_(nt, 'ADD', at.outputs['Fac'], math_(nt, 'MULTIPLY', noise(nt, tcn.outputs['Object'], 6., 3), .5)), .45, .8)
    p = principled(nt, None, mix(nt, 1., T['diff'], (.42, .36, .3), 'MULTIPLY'), math_(nt, 'MULTIPLY', T['rough'], .55), bump(nt, T['disp'], .5, .03))
    tr = node(nt, 'ShaderNodeBsdfTransparent'); ms = node(nt, 'ShaderNodeMixShader')
    L(nt, a, ms.inputs[0]); L(nt, tr.outputs[0], ms.inputs[1]); L(nt, p.outputs[0], ms.inputs[2]); L(nt, ms.outputs[0], out.inputs['Surface'])
    m.blend_method = 'HASHED' if hasattr(m, 'blend_method') else None
    return m
wmat, rmat = water_mat(), rim_mat()
PUDDLES = [(-0.2, -3.6, 1.0, .55), (1.9, -0.4, .7, .45), (2.4, 8.0, 1.6, .9), (-1.2, 15.0, 2.0, 1.1), (1.0, 26.0, 2.6, 1.3)]
for i, (px, py, rx, ry) in enumerate(PUDDLES):
    n = 48; a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rr = .78 + .16 * np.sin(a * 3 + px * 2) + .08 * np.sin(a * 7 + py)
    inner = np.stack([px + np.cos(a) * rx * rr, py + np.sin(a) * ry * rr, np.full(n, .006)], 1)
    ob = link_ob(bpy.data.objects.new(f'puddle{i}', mesh_from(f'puddle{i}', np.vstack([inner, [[px, py, .006]]]), [(j, (j + 1) % n, n) for j in range(n)])))
    ob.data.materials.append(wmat)
    rr2 = rr * (1.28 + .12 * np.sin(a * 5 + 1.3))
    outer = np.stack([px + np.cos(a) * rx * rr2, py + np.sin(a) * ry * rr2, np.full(n, .003)], 1)
    rim_in = inner.copy(); rim_in[:, 2] = .004
    me = mesh_from(f'rim{i}', np.vstack([rim_in, outer]), [(j, n + j, n + (j + 1) % n, (j + 1) % n) for j in range(n)])
    ea = me.attributes.new('edge', 'FLOAT', 'POINT'); ea.data.foreach_set('value', np.r_[np.ones(n), np.zeros(n)].astype(np.float32))
    rob = link_ob(bpy.data.objects.new(f'rim{i}', me)); rob.data.materials.append(rmat)
def in_puddle(x, y, pad=1.25):  # pad scales the puddle ellipse
    m = np.zeros(x.shape, bool)
    for px, py, rx, ry in PUDDLES: m |= ((x - px) / (rx * pad)) ** 2 + ((y - py) / (ry * pad)) ** 2 < 1
    return m

# ------------------------------------------------------------------ leaf image (ivy) + leaf material
S = 128; yy, xx = np.mgrid[0:S, 0:S] / (S - 1); cx, cy = .5, .40
dx, dy = xx - cx, yy - cy; r = np.hypot(dx, dy); th = np.arctan2(dy, dx)
pos_ = lambda a, p: np.maximum(0, np.cos(th - a)) ** p
lobe = .22 + .36 * pos_(np.pi / 2, 3) + .2 * (pos_(np.radians(158), 5) + pos_(np.radians(22), 5)) + .06 * (pos_(np.radians(215), 6) + pos_(np.radians(-35), 6))
mask = (r < lobe * .98).astype(np.float32)
vein = np.zeros_like(r)
for ang in (90, 158, 22, 215, -35):
    a = np.radians(ang); vein = np.maximum(vein, (np.abs(np.sin(th - a)) * r < .007) * (np.cos(th - a) > 0) * (r < lobe * .9))
edge = np.clip((lobe - r) / .06, 0, 1)
shade = (.72 + .28 * edge) * (1 + .55 * vein)
pet = (np.abs(xx - .5) < .012) & (yy < cy) & (yy > 0)
alpha = np.maximum(mask, pet.astype(np.float32))
img = bpy.data.images.new('ivyleaf', S, S, alpha=True, float_buffer=True)
img.pixels.foreach_set(np.dstack([shade, shade, shade, alpha]).astype(np.float32).ravel()); img.colorspace_settings.name = 'Non-Color'; img.pack()

def leaf_mat():
    # geometric leaf outline (no alpha image); colour from per-leaf random stored in UV map 'rnd'
    m, nt, out = newmat('ivy_leaf'); tcn = node(nt, 'ShaderNodeTexCoord')
    uvr = node(nt, 'ShaderNodeUVMap', uv_map='rnd'); sp = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, uvr.outputs[0], sp.inputs[0])
    cr = node(nt, 'ShaderNodeValToRGB'); L(nt, sp.outputs['X'], cr.inputs[0]); el = cr.color_ramp.elements
    el[0].position, el[0].color = 0., (*lin('#2f5e1c'), 1); el[1].position, el[1].color = .8, (*lin('#7aa83c'), 1)
    e = el.new(.93); e.color = (*lin('#9a9a3a'), 1); e = el.new(1.); e.color = (*lin('#7a5a26'), 1)
    col = mix(nt, maprange(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (30, 30, 30)), 1., 2), .3, .7, 0, .25), cr.outputs['Color'], (.02, .03, .01))
    p = principled(nt, None, col, .42, None, **{'Specular IOR Level': .45})
    tl = node(nt, 'ShaderNodeBsdfTranslucent'); L(nt, mix(nt, 1., col, (1.4, 1.6, .7), 'MULTIPLY'), tl.inputs['Color'])
    m1 = node(nt, 'ShaderNodeMixShader'); m1.inputs[0].default_value = .28; L(nt, p.outputs[0], m1.inputs[1]); L(nt, tl.outputs[0], m1.inputs[2])
    L(nt, m1.outputs[0], out.inputs['Surface']); return m
LEAF = leaf_mat()
IVY_PAL = np.array([lin(c) for c in ('#46802a', '#55902c', '#64a034', '#3d7226', '#74a83a', '#4f8a2e', '#355f1e', '#86b048')])
_ta = np.linspace(0, 2 * np.pi, 14, endpoint=False)
_lob = lambda t: .22 + .36 * np.maximum(0, np.cos(t - np.pi / 2)) ** 3 + .2 * (np.maximum(0, np.cos(t - np.radians(158))) ** 5 + np.maximum(0, np.cos(t - np.radians(22))) ** 5) + .06 * (np.maximum(0, np.cos(t - np.radians(215))) ** 6 + np.maximum(0, np.cos(t + np.radians(35))) ** 6)
LEAF_T = np.c_[np.cos(_ta) * _lob(_ta), .40 + np.sin(_ta) * _lob(_ta)]          # outline in (right, up) leaf units
def leaves_mesh(name, P, Nrm, size):
    n = len(P); Nn = Nrm + rng.normal(0, .45, (n, 3)) + np.array([0, 0, .25]); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    U = UP - (Nn @ UP)[:, None] * Nn; U /= np.linalg.norm(U, axis=1, keepdims=True) + 1e-9
    ang = rng.normal(0, .7, n)[:, None]; X = np.cross(Nn, U); U = np.cos(ang) * U + np.sin(ang) * X; Rt = np.cross(U, Nn)
    s = size[:, None]; base = P - U * s * .15; k = len(LEAF_T)
    ring = base[:, None, :] + (LEAF_T[None, :, 0:1] * Rt[:, None, :] + LEAF_T[None, :, 1:2] * U[:, None, :]) * s[:, None, :]
    ring = ring + Nn[:, None, :] * (s[:, None, :] * .12 * (LEAF_T[None, :, 0:1] ** 2) * 4)      # slight cup
    ctr = base + U * s * .40 - Nn * s * .03
    V = np.concatenate([ring, ctr[:, None, :]], 1).reshape(-1, 3)
    o = (np.arange(n) * (k + 1))[:, None]; j = np.arange(k)[None, :]
    F = np.stack([o + j, o + (j + 1) % k, o + k + 0 * j], -1).reshape(-1, 3)
    me = mesh_from(name, V, F); me.materials.append(LEAF)
    ru = np.repeat(rng.random(n) * .97, 3 * k); me.uv_layers.new(name='rnd').data.foreach_set('uv', np.c_[ru, ru].astype(np.float32).ravel())
    for pg in me.polygons: pg.use_smooth = False
    return link_ob(bpy.data.objects.new(name, me))

# ------------------------------------------------------------------ buildings
mats_fac = [facade_mat('fac_mossy', 'worn_mossy_plasterwall', lin('#f2ecdf'), .35, .8), facade_mat('fac_dirty', 'dirty_concrete', lin('#f0e8d6'), .3, .5),
            facade_mat('fac_conc', 'concrete_wall_006', lin('#fbf3e2'), .32, .6), facade_mat('fac_plaster', 'grey_plaster_02', lin('#f4e9d4'), .35, .6)]
cap_mat = simple_tex_mat('cap', 'concrete_moss', .5)
rust_mat = simple_tex_mat('rust', 'rusty_metal_04', .8, (1, 1, 1), 'BOX', 0., .4)
bark_mat = simple_tex_mat('bark', 'bark_brown_02', 2.5, lin('#8a7a66'), 'BOX', 0., .6)
def interior_mat():
    m, nt, out = newmat('interior'); tcn = node(nt, 'ShaderNodeTexCoord')
    principled(nt, out, mix(nt, noise(nt, tcn.outputs['Object'], 2., 3), (.012, .011, .009), (.035, .03, .022)), .95); return m
INT = interior_mat()
def glass_mat():
    m, nt, out = newmat('dirty_glass'); tcn = node(nt, 'ShaderNodeTexCoord')
    d = noise(nt, vscale(nt, tcn.outputs['Object'], (3, 3, 3)), 1., 5)
    principled(nt, out, mix(nt, d, (.02, .025, .025), (.09, .085, .07)), maprange(nt, d, .3, .7, .04, .5), None, IOR=1.5); return m
GLASS = glass_mat()
def frame_mat():
    m, nt, out = newmat('frame'); principled(nt, out, (.05, .05, .045), .6, None, Metallic=.3); return m
FRAME = frame_mat()
def streak_mat():
    m, nt, out = newmat('rust_streak'); tcn = node(nt, 'ShaderNodeTexCoord'); uvv = tcn.outputs['UV']
    sep = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, uvv, sep.inputs[0])
    st = maprange(nt, noise(nt, vscale(nt, uvv, (9, .35, 1)), 1., 3), .45, .7)
    fade = math_(nt, 'POWER', sep.outputs['Y'], 1.6)
    edge = math_(nt, 'MULTIPLY', maprange(nt, sep.outputs['X'], 0, .15), maprange(nt, sep.outputs['X'], 1, .85))
    a = math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', st, fade), math_(nt, 'MULTIPLY', edge, .85))
    p = principled(nt, None, mix(nt, st, lin('#6b3518'), lin('#3a1e0e')), .8)
    tr = node(nt, 'ShaderNodeBsdfTransparent'); ms = node(nt, 'ShaderNodeMixShader')
    L(nt, a, ms.inputs[0]); L(nt, tr.outputs[0], ms.inputs[1]); L(nt, p.outputs[0], ms.inputs[2]); L(nt, ms.outputs[0], out.inputs['Surface']); return m
STREAK = streak_mat()
def shutter_mat():
    m, nt, out = newmat('shutter'); tcn = node(nt, 'ShaderNodeTexCoord')
    T = texset(nt, 'rusted_shutter', vscale(nt, tcn.outputs['UV'], (2.2, 2.0, 1)), 'FLAT')
    principled(nt, out, T['diff'], T['rough'], bump(nt, T['disp'], .8, .03), Metallic=.25); return m
SHUT = shutter_mat()
def paint_mat():
    m, nt, out = newmat('sign_paint'); tcn = node(nt, 'ShaderNodeTexCoord')
    T = texset(nt, 'rusty_metal_04', vscale(nt, tcn.outputs['Object'], (1.2, 1.2, 1.2)))
    k = maprange(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (3, 3, 3)), 1., 5), .42, .6)
    principled(nt, out, mix(nt, k, mix(nt, .5, lin('#9a3a24'), T['diff'], 'MULTIPLY'), T['diff']), .7); return m
PAINT = paint_mat()

def plane_on_wall(name, fx, side, ya, yb, za, zb, off, mat):
    nx = -side; x = fx + nx * off
    V = [(x, ya, za), (x, yb, za), (x, yb, zb), (x, ya, zb)] if nx > 0 else [(x, yb, za), (x, ya, za), (x, ya, zb), (x, yb, zb)]
    me = mesh_from(name, V, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]); me.materials.append(mat)
    return link_ob(bpy.data.objects.new(name, me))

# collect ivy for each facade
leafP, leafN, leafS = [], [], []
trunks = bpy.data.curves.new('ivy_trunks', 'CURVE'); trunks.dimensions = '3D'; trunks.bevel_depth = 1.; trunks.bevel_resolution = 2; trunks.use_fill_caps = True
def add_spline(cu, pts, rad):
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    sp.points.foreach_set('co', np.c_[pts, np.ones(len(pts))].astype(np.float32).ravel()); sp.points.foreach_set('radius', np.asarray(rad, np.float32))
def wallpt(fx, side, y, z, off): return np.stack([np.full_like(y, fx) + (-side) * off, y, z], -1)
def ivy_facade(fx, side, y0, y1, h, dens):
    n = np.array([-side, 0., 0.]); r = rng
    def leaves_along(pts, spread, k):
        m = len(pts) * k; idx = np.repeat(np.arange(len(pts)), k)
        P = pts[idx].copy(); sp = spread[idx] if np.ndim(spread) else np.full(m, spread)
        P[:, 1] += r.normal(0, 1, m) * sp; P[:, 2] += r.normal(0, .6, m) * sp; P[:, 0] += (-side) * r.uniform(.02, .16, m)
        leafP.append(P); leafN.append(np.tile(n, (m, 1))); leafS.append(r.uniform(.11, .2, m))
    nv = int(r.integers(3, 7))
    for v in range(nv):                                   # climbing trunks from the ground
        y = r.uniform(y0 + .4, y1 - .4); hv = h * r.uniform(.35, .95); steps = int(hv / .12)
        ys = y + np.cumsum(r.normal(0, .035, steps)) + .25 * np.sin(np.linspace(0, r.uniform(3, 9), steps))
        zs = np.linspace(0, hv, steps); pts = wallpt(fx, side, ys, zs, .035)
        add_spline(trunks, pts, np.linspace(r.uniform(.035, .055), .01, steps))
        leaves_along(pts[::1], np.linspace(.14, .4, steps), max(2, int(7 * dens)))
        for b in range(int(hv / .9)):                     # side branches
            i0 = int(r.integers(2, steps - 1)); L_ = r.uniform(.5, 2.0); bs = int(L_ / .1); d = r.choice([-1, 1])
            by = pts[i0, 1] + d * np.cumsum(np.abs(r.normal(.08, .03, bs))); bz = pts[i0, 2] + np.cumsum(r.normal(.03, .04, bs))
            bp = wallpt(fx, side, by, np.clip(bz, 0, h), .03); bp[0] = pts[i0]
            add_spline(trunks, bp, np.linspace(.015, .006, bs)); leaves_along(bp, .14, int(4 * dens))
    for v in range(int(r.integers(2, 6))):               # cascades hanging from the roof edge
        y = r.uniform(y0 + .3, y1 - .3); Lc = r.uniform(1., min(5.5, h * .5)); steps = int(Lc / .1)
        ys = y + np.cumsum(r.normal(0, .03, steps)); zs = h + .2 - np.linspace(0, Lc, steps)
        pts = wallpt(fx, side, ys, zs, .05); add_spline(trunks, pts, np.linspace(.025, .008, steps))
        leaves_along(pts, np.linspace(.4, .15, steps), int(7 * dens))
    m = int((y1 - y0) * 260 * dens)                       # roof-edge mat
    P = wallpt(fx, side, r.uniform(y0, y1, m), h + .25 - np.abs(r.normal(0, .6, m)), r.uniform(.05, .3, m))
    keep = vnoise2(P[:, 1], P[:, 2], abs(int(fx * 10 + y0)), .6) > .35; P = P[keep]
    leafP.append(P); leafN.append(np.tile(n + [0, 0, .7], (len(P), 1))); leafS.append(r.uniform(.08, .15, len(P)))
    m = int((y1 - y0) * 380 * dens)                       # ground-level carpet
    P = wallpt(fx, side, r.uniform(y0, y1, m), np.abs(r.normal(0, .8, m)) ** 1.3, r.uniform(.03, .45, m))
    keep = vnoise2(P[:, 1], P[:, 2], abs(int(fx * 7 + y0)) + 1, .5) > .3; P = P[keep]
    leafP.append(P); leafN.append(np.tile(n + [0, 0, .9], (len(P), 1))); leafS.append(r.uniform(.08, .16, len(P)))

AC = []; pipes = bpy.data.curves.new('pipes', 'CURVE'); pipes.dimensions = '3D'; pipes.bevel_depth = 1.; pipes.bevel_resolution = 3
drains = bpy.data.curves.new('drains', 'CURVE'); drains.dimensions = '3D'; drains.bevel_depth = 1.; drains.bevel_resolution = 4
SHOP_Y = (4.6, 7.8)
rows = [dict(side=-1, fx=-5.2, tall=[14, 19, 11, 16, 22, 13, 18, 12]), dict(side=1, fx=6.2, tall=[7, 9, 6, 12, 8, 10, 9, 13])]
rr = np.random.default_rng(4)
bi = 0
for row in rows:
    side, fx = row['side'], row['fx']; y = -7.
    for k, h0 in enumerate(row['tall']):
        w = 7 + rr.random() * 3; h = h0 + rr.random() * 2; d = 6; y0, y1 = y, y + w; y = y1 + .4 + rr.random() * 1.5
        far = y0 > 42
        xa, xb = (fx - d, fx) if side < 0 else (fx, fx + d)
        mat = mats_fac[bi % 4]; bi += 1
        bob = add_box(f'bld{side}_{k}', (xa, xb, y0, y1, 0, h), mat)
        add_box(f'cap{side}_{k}', (xa - .15, xb + .15, y0 - .15, y1 + .15, h, h + .35), cap_mat)
        if far: continue
        # window cutters + contents
        cut = []; shop = side < 0 and y0 < SHOP_Y[0] and y1 > SHOP_Y[1]
        fy = 1.4
        while fy < h - 1.2:
            u = 1.1
            while u < w - .8:
                cy_ = y0 + u + .45; wa, wb = cy_ - .5, cy_ + .5; za, zb = fy, fy + 1.5
                if not (shop and fy < 2.5):
                    cut.append((wa, wb, za, zb)); typ = rr.random()
                    plane_on_wall('int', fx, side, wa - .05, wb + .05, za - .05, zb + .05, -.5, INT)
                    add_box('sill', (fx - .16, fx + .16, wa - .12, wb + .12, za - .1, za), cap_mat)
                    if typ < .32:
                        plane_on_wall('glass', fx, side, wa, wb, za, zb, -.1, GLASS)
                        add_box('mul', (fx - .14, fx - .06, cy_ - .025, cy_ + .025, za, zb), FRAME) if side < 0 else add_box('mul', (fx + .06, fx + .14, cy_ - .025, cy_ + .025, za, zb), FRAME)
                    elif typ < .52:
                        plane_on_wall('plate', fx, side, wa, wb, za, zb, -.08, rust_mat)
                    if typ > .32 and typ < .75 and rr.random() < .7:
                        plane_on_wall('streak', fx, side, wa + .05, wb - .05, za - rr.uniform(.8, 2.6), za - .08, .006, STREAK)
                    if rr.random() < .1 and fy > 3 and len(AC) < 14: AC.append((fx, side, cy_ + .2, za - .62))
                u += 1.9
            fy += 3
        if shop:
            ya, yb = SHOP_Y; cut.append((ya, yb, 0, 2.7))
            plane_on_wall('shutter', fx, side, ya, yb, 0, 2.7, -.14, SHUT)
            sx = fx + (-side) * .04; add_box('sign', (sx - .04, sx + .04, ya - .15, yb + .15, 2.85, 3.45), PAINT)
            add_box('hood', (fx, fx + .5, ya - .1, yb + .1, 2.72, 2.8), rust_mat)
        if cut:
            # join cutters into one mesh
            V, F = [], []
            for i, (a, b, za, zb) in enumerate(cut):
                x0, x1 = (fx - .55, fx + .3) if side < 0 else (fx - .3, fx + .55)
                V += [(x0, a, za), (x1, a, za), (x1, b, za), (x0, b, za), (x0, a, zb), (x1, a, zb), (x1, b, zb), (x0, b, zb)]
                o = 8 * i; F += [(o, o + 3, o + 2, o + 1), (o + 4, o + 5, o + 6, o + 7), (o, o + 1, o + 5, o + 4), (o + 1, o + 2, o + 6, o + 5), (o + 2, o + 3, o + 7, o + 6), (o + 3, o, o + 4, o + 7)]
            cob = link_ob(bpy.data.objects.new('cutter', mesh_from('cutter', V, F))); cob.hide_render = True
            bm = bob.modifiers.new('win', 'BOOLEAN'); bm.operation = 'DIFFERENCE'; bm.object = cob; bm.solver = 'EXACT'
        # drain pipe
        dy_ = y0 + .25; add_spline(drains, np.array([[fx + (-side) * .12, dy_, h + .1], [fx + (-side) * .12, dy_, .05]]), [.055, .055])
        dist = max(1., y0 + 7.)
        ivy_facade(fx, side, y0, y1, h, dens=min(1.3, 18 / dist))
bpy.context.view_layer.update()
t_bld = time.time()
for ob in list(sc.objects):
    if ob.type == 'MESH' and any(m.type == 'BOOLEAN' for m in ob.modifiers):
        bpy.context.view_layer.objects.active = ob
        for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
for ob in [o for o in sc.objects if o.name.startswith('cutter')]: bpy.data.objects.remove(ob)
print('BOOLEANS_S %.1f' % (time.time() - t_bld))
tob = link_ob(bpy.data.objects.new('ivy_trunks', trunks)); trunks.materials.append(bark_mat)
P = np.vstack(leafP); Nn = np.vstack(leafN).astype(float); Ss = np.concatenate(leafS)
leaves_mesh('ivy_leaves', P, Nn, Ss); print('IVY_LEAVES', len(P))
pm_ = bpy.data.materials.new('pipe'); pm_.use_nodes = True; pm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin('#b9b3a4'), 1); pm_.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
dob = link_ob(bpy.data.objects.new('drains', drains)); drains.materials.append(rust_mat)

# ------------------------------------------------------------------ Poly Haven models
def append_objects(aid):
    f = glob.glob(f'{A}/{aid}/*.blend')
    if not f: print('MISSING model', aid); return []
    with bpy.data.libraries.load(f[0], link=False) as (src, dst): dst.objects = list(src.objects)
    obs = [o for o in dst.objects if o is not None and o.type == 'MESH']
    out = []
    for o in obs:
        mw = o.matrix_world.copy(); o.parent = None
        me = o.data.copy(); me.transform(mw); o.data = me; o.matrix_world = Matrix.Identity(4)
        out.append(o)
    return out
def normalize(o, mode='h'):
    co = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mn, mx = co.min(0), co.max(0); c = (mn + mx) / 2; ext = mx - mn
    s = 1. if mode == 'n' else 1 / max(max(ext[2], .5 * max(ext[0], ext[1])) if mode == 'h' else max(ext[0], ext[1]), 1e-4)
    o.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-c[0], -c[1], -mn[2])))
LIB = bpy.data.collections.new('LIB'); sc.collection.children.link(LIB)
def make_coll(name, objs):
    c = bpy.data.collections.new(name); LIB.children.link(c)
    for o in sorted(objs, key=lambda o: o.name): c.objects.link(o)
    return c
def ph_coll(name, aids, mode='h', filt=None):
    objs = []
    for a in aids:
        for o in append_objects(a):
            if filt and not filt(o): continue
            normalize(o, mode); objs.append(o)
    print('COLL', name, [o.name for o in objs]); return make_coll(name, objs)
NOLOD = lambda o: ('LOD' not in o.name or 'LOD0' in o.name) and not any(t in o.name.lower() for t in ('geometry', 'geonodes', '_geo'))
C_grass = ph_coll('grass', ['grass_medium_01', 'grass_medium_02'], 'n', NOLOD)
C_bermuda = ph_coll('bermuda', ['grass_bermuda_01'], 'n', NOLOD)
C_moss = ph_coll('moss', ['moss_01'], 'n', NOLOD)
C_rock = ph_coll('rocks', ['rock_moss_set_01'], 'w', NOLOD)
C_weed = ph_coll('weeds', ['weed_plant_02', 'nettle_plant', 'dandelion_01'], 'n', NOLOD)
C_fern = ph_coll('ferns', ['fern_02', 'periwinkle_plant'], 'n', NOLOD)
C_shrub = ph_coll('shrubs', ['shrub_02', 'shrub_04'], 'n', NOLOD)
import bmesh
def join_meshes(name, objs):
    bm = bmesh.new(); mats = []
    for o in objs:
        me = o.data.copy(); off = len(mats); mats += list(me.materials)
        for p in me.polygons: p.material_index += off
        bm.from_mesh(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    return bpy.data.objects.new(name, me)
_aco = [o for o in append_objects('exterior_aircon_unit') if 'rusted' in o.name]; print('AC parts', [o.name for o in _aco])
acs = [join_meshes('acunit', _aco)] if _aco else []
for o in acs: normalize(o, 'w')
C_ac = make_coll('ac', acs)

# procedural clover, white flowers, pebbles (Blender-native, coloured)
def disc_fan(cx, cy, rx, ry, rot, z, n=10, cup=.25):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); x = np.cos(a) * rx; y = np.sin(a) * ry
    X = cx + x * math.cos(rot) - y * math.sin(rot); Y = cy + x * math.sin(rot) + y * math.cos(rot)
    Z = z + cup * (x ** 2 / max(rx, 1e-4) ** 2) * rx * .6 + cup * (y ** 2 / max(ry, 1e-4) ** 2) * ry * .6
    return np.c_[X, Y, Z], np.r_[cx, cy, z]
def fan_mesh(parts):
    V, F = [], []
    for ring, ctr in parts:
        o = len(V); n = len(ring); V += list(ring) + [ctr]; F += [(o + j, o + (j + 1) % n, o + n) for j in range(n)]
    return np.array(V), np.array(F)
def stem(V, F, h, r=.06, n=5):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); o = len(V)
    ring0 = np.c_[np.cos(a) * r, np.sin(a) * r, np.zeros(n)]; ring1 = np.c_[np.cos(a) * r * .7, np.sin(a) * r * .7, np.full(n, h)]
    V = np.vstack([V, ring0, ring1]) if len(V) else np.vstack([ring0, ring1])
    F2 = [(o + j, o + (j + 1) % n, o + n + (j + 1) % n) for j in range(n)] + [(o + j, o + n + (j + 1) % n, o + n + j) for j in range(n)]
    return V, (np.vstack([F, F2]) if len(F) else np.array(F2))
def mk_obj(name, V, F, mat):
    me = mesh_from(name, V, F); me.materials.append(mat); 
    for p in me.polygons: p.use_smooth = True
    return bpy.data.objects.new(name, me)
def clover_mat():
    m, nt, out = newmat('clover'); oi = node(nt, 'ShaderNodeObjectInfo'); tcn = node(nt, 'ShaderNodeTexCoord')
    base = mix(nt, oi.outputs['Random'], lin('#2c5a1a'), lin('#4f7d26'))
    col = mix(nt, maprange(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (25, 25, 25)), 1., 2), .5, .7, 0, .35), base, lin('#9fb67a'))
    p = principled(nt, None, col, .5); tl = node(nt, 'ShaderNodeBsdfTranslucent'); L(nt, col, tl.inputs['Color'])
    ms = node(nt, 'ShaderNodeMixShader'); ms.inputs[0].default_value = .25; L(nt, p.outputs[0], ms.inputs[1]); L(nt, tl.outputs[0], ms.inputs[2]); L(nt, ms.outputs[0], out.inputs['Surface']); return m
CLM = clover_mat()
petal_m, nt_, out_ = newmat('petal'); p_ = principled(nt_, None, lin('#f2f0e6'), .45); t_ = node(nt_, 'ShaderNodeBsdfTranslucent'); t_.inputs['Color'].default_value = (*lin('#ffffff'), 1)
ms_ = node(nt_, 'ShaderNodeMixShader'); ms_.inputs[0].default_value = .3; L(nt_, p_.outputs[0], ms_.inputs[1]); L(nt_, t_.outputs[0], ms_.inputs[2]); L(nt_, ms_.outputs[0], out_.inputs['Surface'])
eye_m, nt_, out_ = newmat('flower_eye'); principled(nt_, out_, lin('#e0b02a'), .6)
stem_m, nt_, out_ = newmat('stem'); principled(nt_, out_, lin('#3f6a22'), .6)
clovers = []
for v in range(3):
    parts = []
    for k in range(3):
        a = k * 2.094 + v * .3; parts.append(disc_fan(math.cos(a) * .42, math.sin(a) * .42, .42, .34, a, .9 + .05 * k, 12, .35))
    V, F = fan_mesh(parts); V, F = stem(V, F, .9, .03); clovers.append(mk_obj(f'clover{v}', V, F, CLM))
C_clover = make_coll('clover', clovers)
flowers = []
for v in range(3):
    parts = [disc_fan(math.cos(k * 1.047 + v) * .3, math.sin(k * 1.047 + v) * .3, .3, .13, k * 1.047 + v, 1., 8, .4) for k in range(6)]
    V, F = fan_mesh(parts); fo = mk_obj(f'flower{v}', V, F, petal_m)
    eV, eF = fan_mesh([disc_fan(0, 0, .14, .14, 0, 1.03, 10, -.6)]); eo = mk_obj(f'eye{v}', eV, eF, eye_m)
    sV, sF = stem(np.zeros((0, 3)), np.zeros((0, 3), int), 1., .03); so_ = mk_obj(f'fstem{v}', sV, sF, stem_m)
    # merge three parts into one object
    me = bpy.data.meshes.new(f'flowerm{v}'); import bmesh; bm = bmesh.new()
    for i, ob in enumerate((fo, eo, so_)):
        tmp = ob.data.copy(); 
        for p in tmp.polygons: p.material_index = i
        bm.from_mesh(tmp)
    bm.to_mesh(me); bm.free(); me.materials.append(petal_m); me.materials.append(eye_m); me.materials.append(stem_m)
    # material indices: faces were appended in order fo, eo, so_
    nf = [len(fo.data.polygons), len(eo.data.polygons), len(so_.data.polygons)]
    me.polygons.foreach_set('material_index', np.repeat([0, 1, 2], nf).astype(np.int32))
    flowers.append(bpy.data.objects.new(f'flower{v}', me))
C_flower = make_coll('flowers', flowers)
def pebble_mat():
    m, nt, out = newmat('pebble'); oi = node(nt, 'ShaderNodeObjectInfo'); tcn = node(nt, 'ShaderNodeTexCoord')
    T = texset(nt, 'gravel_floor', vscale(nt, tcn.outputs['Object'], (.3, .3, .3)))
    base = mix(nt, oi.outputs['Random'], lin('#5d564c'), lin('#8a8276'))
    col = mix(nt, maprange(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (4, 4, 4)), 1., 4), .3, .8), mix(nt, .7, base, (.4, .37, .33), 'MULTIPLY'), base)
    principled(nt, out, col, .75, bump(nt, noise(nt, vscale(nt, tcn.outputs['Object'], (12, 12, 12)), 1., 5), .5, .01)); return m
PBM = pebble_mat(); pebbles = []
import bmesh
for v in range(6):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.5)
    rr2 = np.random.default_rng(100 + v)
    for vt in bm.verts:
        q = vt.co; f = 1 + .18 * rr2.normal(); vt.co = Vector((q.x * f * rr2.uniform(.9, 1.4), q.y * f, q.z * f * .55 + .27))
    me = bpy.data.meshes.new(f'peb{v}'); bm.to_mesh(me); bm.free(); me.materials.append(PBM)
    for p in me.polygons: p.use_smooth = True
    pebbles.append(bpy.data.objects.new(f'peb{v}', me))
C_peb = make_coll('pebbles', pebbles)
def lift_green(m, sat=1.45, val=1.1):
    if not m or not m.use_nodes or m.get('lifted'): return
    nt = m.node_tree; p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p is None or not p.inputs['Base Color'].links: return
    src = p.inputs['Base Color'].links[0].from_socket; hs = nt.nodes.new('ShaderNodeHueSaturation')
    hs.inputs['Saturation'].default_value = sat; hs.inputs['Value'].default_value = val; hs.inputs['Hue'].default_value = .505
    nt.links.new(src, hs.inputs['Color']); nt.links.new(hs.outputs[0], p.inputs['Base Color']); m['lifted'] = 1
for c in (C_grass, C_bermuda, C_moss, C_weed, C_fern, C_shrub):
    for o in c.objects:
        for sl in o.material_slots: lift_green(sl.material)
bpy.context.view_layer.layer_collection.children['LIB'].exclude = True

# ------------------------------------------------------------------ geometry-nodes scatter
def gn_group(coll):
    ng = bpy.data.node_groups.new('gn_' + coll.name, 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi = ng.nodes.new('NodeGroupInput'); go = ng.nodes.new('NodeGroupOutput')
    ci = ng.nodes.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll
    ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    iop = ng.nodes.new('GeometryNodeInstanceOnPoints'); iop.inputs['Pick Instance'].default_value = True
    def attr(name, typ):
        n = ng.nodes.new('GeometryNodeInputNamedAttribute'); n.data_type = typ; n.inputs['Name'].default_value = name; return n.outputs['Attribute']
    e2r = ng.nodes.new('FunctionNodeEulerToRotation')
    ng.links.new(gi.outputs[0], iop.inputs['Points']); ng.links.new(ci.outputs[0], iop.inputs['Instance'])
    ng.links.new(attr('idx', 'INT'), iop.inputs['Instance Index']); ng.links.new(attr('rot', 'FLOAT_VECTOR'), e2r.inputs[0])
    ng.links.new(e2r.outputs[0], iop.inputs['Rotation']); ng.links.new(attr('scl', 'FLOAT_VECTOR'), iop.inputs['Scale'])
    ng.links.new(iop.outputs[0], go.inputs[0]); return ng
def scatter(name, coll, P, size, tilt=.15, aspect=None):
    d = np.hypot(P[:, 0] - CAM[0], P[:, 1] - CAM[1]); keep = d > 1.1; P, size = P[keep], np.asarray(size)[keep]; d = d[keep]
    if aspect is not None: aspect = np.asarray(aspect)[keep]
    size = size * np.clip((d - .5) / 2.5, .55, 1.)            # keep the lens clear: shorter plants right in front of the camera
    n = len(P)
    if n == 0: return
    me = bpy.data.meshes.new(name); me.vertices.add(n); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    rot = np.c_[rng.normal(0, tilt, n), rng.normal(0, tilt, n), rng.uniform(0, 6.283, n)]
    sx = size * (aspect if aspect is not None else 1)
    scl = np.c_[sx * rng.uniform(.85, 1.15, n), sx * rng.uniform(.85, 1.15, n), size]
    for an, typ, arr, f in (('rot', 'FLOAT_VECTOR', rot, 'vector'), ('scl', 'FLOAT_VECTOR', scl, 'vector'), ('idx', 'INT', rng.integers(0, 1 << 20, n), 'value')):
        a = me.attributes.new(an, typ, 'POINT'); a.data.foreach_set(f, np.asarray(arr, np.int32 if typ == 'INT' else np.float32).ravel())
    ob = link_ob(bpy.data.objects.new(name, me)); md = ob.modifiers.new('scatter', 'NODES'); md.node_group = gn_group(coll)
    print('SCATTER', name, n)
CAM = np.array([0.9, -7.07])
def sample(n, x0=-5.15, x1=6.15, y0=-6.5, y1=48., near_bias=1.6, accept=None, seed=0):
    """points with density falling off with distance from the camera"""
    r = np.random.default_rng(seed); out = []
    while sum(len(o) for o in out) < n:
        m = n * 3; u = r.random(m); y = y0 + (y1 - y0) * u ** near_bias; x = r.uniform(x0, x1, m)
        ok = ~in_puddle(x, y)
        if accept is not None: ok &= r.random(m) < accept(x, y)
        out.append(np.c_[x[ok], y[ok]])
    P = np.vstack(out)[:n]; return np.c_[P, np.zeros(len(P))]
def road(x, y): return np.clip((2.4 - np.abs(x - .5) + (vnoise2(x, y, 5, .5) - .5) * 1.6) / .6, 0, 1)  # 1 on road, 0 on verge
cracks = []
for i in range(14):
    x = rng.uniform(-2, 3); y = rng.uniform(-6, 40); ang = rng.uniform(0, 6.28); seg = []
    for s in range(int(rng.integers(20, 60))):
        ang += rng.normal(0, .35); x += math.cos(ang) * .12; y += math.sin(ang) * .12; seg.append((x, y))
    cracks += seg
cracks = np.array(cracks)
def crackpts(n, jit, seed):
    r = np.random.default_rng(seed); c = cracks[r.integers(0, len(cracks), n)] + r.normal(0, jit, (n, 2))
    c = c[~in_puddle(c[:, 0], c[:, 1])]; return np.c_[c, np.zeros(len(c))]
def walls(x, y): return np.clip(1 - np.minimum(x + 5.2, 6.2 - x) / 1.4, 0, 1)
gpatch = lambda x, y: vnoise2(x, y, 11, .9)
# grass: native Poly Haven scale, very dense; foreground fully overgrown, road patchy further away
def wild(x, y): rd = road(x, y); return (1 - rd) + rd * np.maximum(np.clip((1.5 - y) / 5, 0, 1) * .9, .12 + .6 * (gpatch(x, y) > .5))
def tall_ok(x, y):   # keep a lower, flowery foreground lane and the robot's feet readable
    fg = (np.abs(x - .5) < 2.3) & (y < -1.2); rb = np.hypot(x + 1.25, y - .6) < 1.6
    return wild(x, y) * np.where(fg, .22 * (gpatch(x, y) > .45) + .05, 1.) * np.where(rb, .3, 1.) * ~in_puddle(x, y, 1.7)
Pg = sample(90000, y1=40., near_bias=2.2, accept=tall_ok, seed=1)
Pg = np.vstack([Pg, crackpts(4000, .06, 2)])
scatter('sc_grass', C_grass, Pg, rng.uniform(.9, 1.6, len(Pg)) * (1 + .3 * (1 - road(Pg[:, 0], Pg[:, 1]))), .15)
Pb = sample(110000, y1=30., near_bias=2.4, accept=lambda x, y: (.3 + .7 * wild(x, y)) * ~in_puddle(x, y, 1.45), seed=3)
scatter('sc_bermuda', C_bermuda, Pb, rng.uniform(.9, 1.5, len(Pb)), .15)
Pm = np.vstack([sample(9000, accept=lambda x, y: .2 + .8 * (vnoise2(x, y, 21, .7) > .5), seed=4), crackpts(1200, .1, 5)])
scatter('sc_moss', C_moss, Pm, rng.uniform(1., 2.5, len(Pm)), .05)
Pc = sample(34000, y1=30., near_bias=2.4, accept=lambda x, y: np.maximum(vnoise2(x, y, 31, 1.3) > .5, (np.abs(x - .5) < 2.3) & (y < -1.2)) * (.5 + .5 * (1 - road(x, y)) + .3), seed=6)
Pc[:, 2] = rng.uniform(0, .03, len(Pc)); scatter('sc_clover', C_clover, Pc, rng.uniform(.035, .06, len(Pc)), .25)
Pf = sample(4200, y1=30., near_bias=2.3, accept=lambda x, y: (vnoise2(x, y, 41, 1.1) > .45) * (1 - .7 * road(x, y)), seed=7)
scatter('sc_flowers', C_flower, Pf, rng.uniform(.09, .2, len(Pf)), .25, aspect=np.full(len(Pf), .25))
Pp = sample(7000, x0=-3, x1=4, y1=35., near_bias=2.0, accept=lambda x, y: road(x, y) * (.3 + .7 * (vnoise2(x, y, 51, .8) > .45)), seed=8)
scatter('sc_pebbles', C_peb, Pp, rng.uniform(.015, .06, len(Pp)) * (1 + 2 * (rng.random(len(Pp)) < .05)), .5)
Pr = sample(70, accept=lambda x, y: .2 + .8 * walls(x, y), seed=9)
scatter('sc_rocks', C_rock, Pr, rng.uniform(.12, .4, len(Pr)), .1)
Pw = sample(420, y1=40., accept=lambda x, y: .1 + .9 * walls(x, y) + .2 * (1 - road(x, y)), seed=10)
scatter('sc_weeds', C_weed, Pw, rng.uniform(1., 2.2, len(Pw)), .1)
Pn = sample(160, y1=45., accept=lambda x, y: walls(x, y), seed=11)
scatter('sc_ferns', C_fern, Pn, rng.uniform(.8, 1.4, len(Pn)), .08)
Ps = sample(36, y1=46., near_bias=1., accept=lambda x, y: walls(x, y) ** 2, seed=12)
scatter('sc_shrubs', C_shrub, Ps, rng.uniform(.6, 1.1, len(Ps)), .05)
# AC units on facades (Poly Haven model, front assumed -Y in its file)
for i, (fx, side, yy_, zz) in enumerate(AC):
    src = acs[i % len(acs)]; o = bpy.data.objects.new(f'ac{i}', src.data); link_ob(o)
    o.scale = (.82, .82, .82); o.rotation_euler = (0, 0, math.radians(90 if side < 0 else -90)); o.location = (fx + (-side) * .2, yy_, zz)
    add_spline(pipes, np.array([[fx + (-side) * .06, yy_ + .48, zz + .3], [fx + (-side) * .06, yy_ + .55, zz + .2], [fx + (-side) * .06, yy_ + .55, max(0.05, zz - 2.5)]]), [.018] * 3)
pob = link_ob(bpy.data.objects.new('pipes', pipes)); pipes.materials.append(pm_)

# far street end: plain blocks in the fog
for side, fx in ((-1, -5.2), (1, 6.2)):
    y = 72.
    for k in range(4):
        w = 9; h = 10 + rng.random() * 14; xa, xb = (fx - 6, fx) if side < 0 else (fx, fx + 6)
        add_box('farb', (xa, xb, y, y + w, 0, h), mats_fac[k % 4]); y += w + 1

# ------------------------------------------------------------------ Guardian-07 (glTF from three.js) + Blender grime
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GLB)
robot = [o for o in bpy.data.objects if o not in before]
print('ROBOT objects', len(robot))
def grime_robot(m):
    nt = m.node_tree; p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p is None: return
    bc = p.inputs['Base Color']
    src = bc.links[0].from_socket if bc.links else None
    if src is None:
        rgb = node(nt, 'ShaderNodeRGB'); rgb.outputs[0].default_value = bc.default_value; src = rgb.outputs[0]
    geo = node(nt, 'ShaderNodeNewGeometry'); pos = geo.outputs['Position']; sep = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, pos, sep.inputs[0]); z = sep.outputs['Z']
    gn = math_(nt, 'ADD', math_(nt, 'MULTIPLY', noise(nt, vscale(nt, pos, (14, 14, 14)), 1., 3), .6), math_(nt, 'MULTIPLY', noise(nt, vscale(nt, pos, (55, 55, 55)), 1., 2), .4))
    mud = maprange(nt, math_(nt, 'ADD', z, math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', gn, .5), .4)), .8, .05)
    splash = math_(nt, 'MULTIPLY', maprange(nt, noise(nt, vscale(nt, pos, (26, 26, 26)), 1., 2), .62, .78), maprange(nt, z, .95, .3))
    mudF = math_(nt, 'ADD', math_(nt, 'MULTIPLY', mud, .92), math_(nt, 'MULTIPLY', splash, .6), True)
    mudC = mix(nt, noise(nt, vscale(nt, pos, (90, 90, 90)), 1., 2), lin('#33261a'), lin('#55463a'))
    col = mix(nt, mudF, src, mudC)
    oil = math_(nt, 'MULTIPLY', maprange(nt, noise(nt, vscale(nt, pos, (30, 30, 2.5)), 1., 3), .62, .8), maprange(nt, z, .3, .9))
    col = mix(nt, math_(nt, 'MULTIPLY', oil, .6), col, (.015, .013, .01))
    dust = maprange(nt, noise(nt, vscale(nt, pos, (6, 6, 6)), 1., 3), .35, .8)
    col = mix(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', dust, .3), .12), col, lin('#8c846f'))
    L(nt, col, bc)
    rr_ = p.inputs['Roughness']; rsrc = rr_.links[0].from_socket if rr_.links else None
    rv = node(nt, 'ShaderNodeValue'); rv.outputs[0].default_value = rr_.default_value
    rmix = node(nt, 'ShaderNodeMix'); rmix.data_type = 'FLOAT'; L(nt, mudF, rmix.inputs[0]); L(nt, rsrc or rv.outputs[0], rmix.inputs[2]); rmix.inputs[3].default_value = .95
    L(nt, rmix.outputs[0], rr_)
    mt = p.inputs['Metallic']
    if not mt.links and mt.default_value > 0:
        L(nt, math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', 1., mudF), mt.default_value), mt)
def moss_material(m):
    nt = m.node_tree; nt.nodes.clear(); out = node(nt, 'ShaderNodeOutputMaterial'); geo = node(nt, 'ShaderNodeNewGeometry')
    col = mix(nt, noise(nt, vscale(nt, geo.outputs['Position'], (120, 120, 120)), 1., 2), lin('#2b4a14'), lin('#6c8a2a'))
    principled(nt, out, col, 1.)
for m in bpy.data.materials:
    base = m.name.split('.')[0]
    if base in ('ceramic', 'ceramic2', 'ti', 'tiDark', 'carbon', 'rubber', 'orange', 'stripe', 'sand'): grime_robot(m)
    if base in ('mossI', 'moss'): moss_material(m)
for o in robot:
    if o.type == 'MESH':
        for s in o.material_slots:
            if s.material and s.material.name.split('.')[0] == 'solar': s.material.blend_method = 'CLIP' if hasattr(s.material, 'blend_method') else None

# ------------------------------------------------------------------ morning fog (bounded volume; a world volume would block the sun)
fog_m, nt, out = newmat('fog')
geo = node(nt, 'ShaderNodeNewGeometry'); sep = node(nt, 'ShaderNodeSeparateXYZ'); L(nt, geo.outputs['Position'], sep.inputs[0])
dens = math_(nt, 'ADD', math_(nt, 'MULTIPLY', math_(nt, 'EXPONENT', math_(nt, 'MULTIPLY', sep.outputs['Z'], -1 / 6.)), .036), .008)
pv = node(nt, 'ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value = (*lin('#f0e9d4'), 1); pv.inputs['Anisotropy'].default_value = .55
L(nt, dens, pv.inputs['Density']); L(nt, pv.outputs[0], out.inputs['Volume'])
fob = add_box('fogbox', (-15, 17, -13, 88, -.1, 30), fog_m)

print('SCENE_BUILD_S %.1f' % (time.time() - T0))
# ------------------------------------------------------------------ render
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.adaptive_min_samples = 0
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
try: cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; cy.denoising_prefilter = 'ACCURATE'
except Exception as e: print('denoise opt', e)
cy.use_light_tree = True; cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transmission_bounces = 4
cy.transparent_max_bounces = 32; cy.volume_bounces = 0; cy.volume_step_rate = 2.; cy.volume_max_steps = 256
cy.caustics_reflective = cy.caustics_refractive = False; cy.blur_glossy = 1.
cy.sample_clamp_indirect = 8.
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.45
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = OUT
t1 = time.time(); bpy.ops.render.render(write_still=True)
print('RENDER_WALL_S %.1f' % (time.time() - t1)); print('TOTAL_S %.1f' % (time.time() - T0)); print('DONE', OUT)
