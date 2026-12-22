"""Shared Blender/Cycles helpers for the Yeezus book renders (bpy as a module)."""
import bpy, math, os, sys, time, json
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'r')
W, H = 1360, 1920          # 170 x 240 mm trim
PREVIEW = '--final' not in sys.argv


def reset(world=(0, 0, 0), strength=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    out = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld')
    w.node_tree.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[0].default_value = (*lin(world), 1); bg.inputs[1].default_value = strength
    return sc


def lin(c):
    """hex or srgb tuple -> linear rgb"""
    if isinstance(c, str):
        c = c.lstrip('#'); c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c)


# ---------------------------------------------------------------- materials
def mat(name='m', color='#888888', rough=.5, metal=0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(color), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    names = dict(trans='Transmission Weight', ior='IOR', coat='Coat Weight', coat_rough='Coat Roughness', sheen='Sheen Weight', sheen_rough='Sheen Roughness',
                 sss='Subsurface Weight', sss_scale='Subsurface Scale', spec='Specular IOR Level', film='Thin Film Thickness', film_ior='Thin Film IOR', aniso='Anisotropic', alpha='Alpha')
    for k, v in kw.items():
        if k == 'emit': b.inputs['Emission Color'].default_value = (*lin(v[0]), 1); b.inputs['Emission Strength'].default_value = v[1]
        elif k == 'sss_radius': b.inputs['Subsurface Radius'].default_value = v
        elif k == 'sheen_tint': b.inputs['Sheen Tint'].default_value = (*lin(v), 1)
        else: b.inputs[names[k]].default_value = v
    return m


def bsdf(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def N(m, kind, **inputs):
    n = m.node_tree.nodes.new(kind)
    for k, v in inputs.items():
        k = k.replace('_', ' ')
        if k in n.inputs: n.inputs[k].default_value = v
    return n


def L(m, a, b): m.node_tree.links.new(a, b)


def bump(m, scale=20, strength=.2, dist=.02, detail=8, kind='noise', coord='Object', stretch=(1, 1, 1)):
    """procedural bump on a principled material"""
    tc = N(m, 'ShaderNodeTexCoord'); mp = N(m, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    L(m, tc.outputs[coord], mp.inputs['Vector'])
    if kind == 'noise': t = N(m, 'ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=.6)
    elif kind == 'voronoi': t = N(m, 'ShaderNodeTexVoronoi', Scale=scale)
    L(m, mp.outputs[0], t.inputs['Vector'])
    bp = N(m, 'ShaderNodeBump', Strength=strength, Distance=dist); L(m, t.outputs[0], bp.inputs['Height'])
    L(m, bp.outputs[0], bsdf(m).inputs['Normal'])
    return t


def vary(m, stops, scale=6, detail=8, socket='Base Color', coord='Object', stretch=(1, 1, 1), rough=.6):
    """noise -> color ramp -> socket. stops: [(pos,'#hex' or float)]"""
    tc = N(m, 'ShaderNodeTexCoord'); mp = N(m, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    L(m, tc.outputs[coord], mp.inputs['Vector'])
    t = N(m, 'ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=rough); L(m, mp.outputs[0], t.inputs['Vector'])
    r = N(m, 'ShaderNodeValToRGB'); cr = r.color_ramp
    while len(cr.elements) < len(stops): cr.elements.new(.5)
    for e, (p, c) in zip(cr.elements, stops):
        e.position = p; e.color = (*lin(c), 1) if isinstance(c, str) else (c, c, c, 1)
    L(m, t.outputs[0], r.inputs[0]); L(m, r.outputs[0], bsdf(m).inputs[socket])
    return r


def emission(color, strength, name='e'):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    e.inputs[0].default_value = (*lin(color), 1); e.inputs[1].default_value = strength; nt.links.new(e.outputs[0], o.inputs[0])
    return m


def fog(size=(20, 20, 10), loc=(0, 0, 0), density=.03, color='#ffffff', aniso=.35, noise=0, nscale=.4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size
    m = bpy.data.materials.new('fog'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    v = nt.nodes.new('ShaderNodeVolumeScatter'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    v.inputs['Color'].default_value = (*lin(color), 1); v.inputs['Density'].default_value = density; v.inputs['Anisotropy'].default_value = aniso
    if noise:
        tc = nt.nodes.new('ShaderNodeTexCoord'); ge = nt.nodes.new('ShaderNodeNewGeometry'); t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = nscale; t.inputs['Detail'].default_value = 3
        nt.links.new(ge.outputs['Position'], t.inputs['Vector'])
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .35; mr.inputs['From Max'].default_value = .7
        mr.inputs['To Min'].default_value = density * (1 - noise); mr.inputs['To Max'].default_value = density * (1 + noise)
        nt.links.new(t.outputs[0], mr.inputs['Value']); nt.links.new(mr.outputs[0], v.inputs['Density'])
    nt.links.new(v.outputs[0], out.inputs['Volume']); o.data.materials.append(m); o.visible_shadow = True
    return o


# ---------------------------------------------------------------- geometry
def mesh(verts, faces, m=None, name='mesh', smooth=False, mats=None, midx=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(verts).tolist() if len(verts) < 5 else [tuple(v) for v in np.asarray(verts, float)], [], [tuple(int(i) for i in f) for f in faces]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for x in (mats or ([m] if m else [])): me.materials.append(x)
    if midx is not None: me.polygons.foreach_set('material_index', np.asarray(midx, np.int32))
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.update(); return o


def big_mesh(verts, faces, m=None, name='big', smooth=False, mats=None, midx=None):
    """fast mesh from numpy arrays; all faces have the same vertex count"""
    verts = np.asarray(verts, np.float32); faces = np.asarray(faces, np.int32); k = faces.shape[1]
    me = bpy.data.meshes.new(name); me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(faces.size); me.loops.foreach_set('vertex_index', faces.ravel())
    me.polygons.add(len(faces)); me.polygons.foreach_set('loop_start', np.arange(0, faces.size, k, dtype=np.int32))
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    for x in (mats or ([m] if m else [])): me.materials.append(x)
    if midx is not None: me.polygons.foreach_set('material_index', np.asarray(midx, np.int32))
    me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


def frames(normals, spin=None):
    """orthonormal frames (n,3,3) with z = normal"""
    n = normals / np.linalg.norm(normals, axis=1, keepdims=True)
    up = np.where(np.abs(n[:, 2:3]) > .95, np.array([[1., 0, 0]]), np.array([[0, 0, 1.]]))
    x = np.cross(up, n); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(n, x)
    if spin is not None:
        c, s = np.cos(spin)[:, None], np.sin(spin)[:, None]; x, y = x * c + y * s, -x * s + y * c
    return np.stack([x, y, n], axis=2)


def scatter(tv, tf, pts, F, scale, m=None, name='sc', mats=None, midx=None, smooth=False):
    """merge copies of template (tv,tf triangles/quads) at pts with frames F"""
    tv = np.asarray(tv, float); tf = np.asarray(tf); n = len(pts); s = np.broadcast_to(np.asarray(scale, float).reshape(-1, 1, 1) if np.ndim(scale) else np.full((1, 1, 1), scale), (n, 1, 1))
    V = np.einsum('nij,vj->nvi', F, tv) * s + pts[:, None, :]
    FA = tf[None] + (np.arange(n) * len(tv))[:, None, None]
    mi = None if midx is None else np.repeat(midx, len(tf))
    return big_mesh(V.reshape(-1, 3), FA.reshape(-1, tf.shape[1]), m, name, smooth, mats, mi)


def prim(kind, m=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=False, bevel=0, seg=3, **kw):
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(location=loc, rotation=rot, **kw); o = bpy.context.object; o.scale = scale
    if m: o.data.materials.append(m)
    if bevel:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; smooth = True
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
        if bevel:
            try: o.modifiers.new('w', 'WEIGHTED_NORMAL')
            except Exception: pass
    return o


def curve(points, radius=.02, m=None, cyclic=False, res=4, name='c', radii=None, bezier=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = True
    sp = cu.splines.new('POLY' if not bezier else 'NURBS'); sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (*[float(x) for x in p], 1)
        if radii is not None: sp.points[i].radius = float(radii[i])
    sp.use_cyclic_u = cyclic
    if bezier: sp.order_u = 4; sp.use_endpoint_u = True; cu.resolution_u = 8
    sp.use_smooth = True
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o)
    if m: cu.materials.append(m)
    return o


def text(body, font, size=1, m=None, loc=(0, 0, 0), rot=(0, 0, 0), extrude=0, align='CENTER', valign='CENTER', bevel=0, spacing=1):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = body; cu.font = bpy.data.fonts.load(font); cu.size = size; cu.extrude = extrude; cu.align_x = align; cu.align_y = valign; cu.bevel_depth = bevel; cu.space_character = spacing
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: cu.materials.append(m)
    return o


# ---------------------------------------------------------------- light & camera
def look(o, target):
    d = Vector(target) - Vector(o.location); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); return o


def area(loc, target, size, power, color='#ffffff', size_y=None, spread=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = lin(color); l.size = size
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    if spread: l.spread = math.radians(spread)
    o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = loc; look(o, target); return o


def spot(loc, target, power, angle=30, color='#ffffff', blend=.3, radius=.05):
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = power; l.color = lin(color); l.spot_size = math.radians(angle); l.spot_blend = blend; l.shadow_soft_size = radius
    o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o); o.location = loc; look(o, target); return o


def point(loc, power, color='#ffffff', radius=.05):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = lin(color); l.shadow_soft_size = radius
    o = bpy.data.objects.new('p', l); bpy.context.collection.objects.link(o); o.location = loc; return o


def sun(rot, power, color='#ffffff', angle=.5):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.color = lin(color); l.angle = math.radians(angle)
    o = bpy.data.objects.new('sun', l); bpy.context.collection.objects.link(o); o.rotation_euler = rot; return o


def camera(loc, target, lens=50, fstop=None, focus=None, ortho=None, shift=(0, 0), roll=0):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o); o.location = loc; look(o, target)
    if roll: o.rotation_euler = (o.rotation_euler.to_matrix() @ Matrix.Rotation(math.radians(roll), 3, 'Z')).to_euler()
    c.lens = lens; c.sensor_fit = 'VERTICAL'; c.sensor_height = 36; c.shift_x, c.shift_y = shift; c.clip_end = 1000
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    if fstop:
        c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = (Vector(focus if focus else target) - Vector(loc)).length; c.dof.aperture_blades = 0
    bpy.context.scene.camera = o; return o


def project(points, w=W, h=H):
    """3D points -> page millimetres (170 x 240)"""
    from bpy_extras.object_utils import world_to_camera_view
    bpy.context.view_layer.update(); sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    r = {}
    for k, p in points.items():
        v = world_to_camera_view(sc, sc.camera, Vector(p)); r[k] = [round(v.x * w / 8, 2), round((1 - v.y) * h / 8, 2)]
    return r


FG = set(); _snap = None


def fg_start():
    global _snap; _snap = set(o.name for o in bpy.data.objects)


def fg_end(): FG.update(o.name for o in bpy.data.objects if o.name not in _snap)


# ---------------------------------------------------------------- render
def render(name, samples=128, w=W, h=H, look_='AgX - Medium High Contrast', exposure=0, bounces=8, trans_bounces=12, vol=0, alpha=False, scale=None, clamp=6, caustics=False, noise=.02, limit=100):
    sc = bpy.context.scene; r = sc.render; r.engine = 'CYCLES'; cy = sc.cycles
    if '--mask' in sys.argv:      # white silhouette of the foreground on black, same camera
        em = emission('#ffffff', 1)
        for o in list(bpy.data.objects):
            if o.type == 'CAMERA': o.data.dof.use_dof = False; continue
            if o.name not in FG or o.type in ('LIGHT',): o.hide_render = True; continue
            if hasattr(o.data, 'materials') and o.data is not None and not isinstance(o.data, bpy.types.Light):
                n_ = max(1, len(o.data.materials)); o.data.materials.clear(); [o.data.materials.append(em) for _ in range(n_)]
        sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0; samples = 16; bounces = trans_bounces = 0; limit = 60; exposure = 0; name += '.mask'; look_ = 'None'
    pv = PREVIEW; k = scale or (.3 if pv else 1)
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, int(100 * k)
    cy.device = 'CPU'; cy.samples = max(16, samples // 4) if pv else samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = noise * (3 if pv else 1)
    cy.time_limit = 0 if pv else limit
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces = bounces + trans_bounces; cy.diffuse_bounces = 3; cy.glossy_bounces = bounces; cy.transmission_bounces = trans_bounces; cy.transparent_max_bounces = 24; cy.volume_bounces = vol
    cy.sample_clamp_indirect = clamp; cy.caustics_refractive = caustics; cy.caustics_reflective = caustics; cy.blur_glossy = .4
    sc.view_settings.view_transform = 'AgX'
    try: sc.view_settings.look = look_
    except Exception as e: print('look', e)
    sc.view_settings.exposure = exposure; r.film_transparent = alpha
    out = os.path.join(OUT if not pv else os.path.join(os.environ.get('PV', '/tmp'), 'pv'), name + '.png'); os.makedirs(os.path.dirname(out), exist_ok=True)
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA' if alpha else 'RGB'; r.image_settings.color_depth = '8' if alpha else '16'
    r.filepath = out; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('THREADS', '4'))
    t = time.time(); bpy.ops.render.render(write_still=True); print(f'>> {name} {time.time() - t:.0f}s {out}', flush=True); return out
