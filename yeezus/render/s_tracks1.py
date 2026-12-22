"""Track still lifes 1-5. usage: s_tracks1.py <t1|t1b|t2|t2b|t3|t3b|t4|t4b|t5|t5b> [--final]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
k = sys.argv[1]; R = np.random.default_rng(13)

def lathe(prof, m, loc=(0, 0, 0), seg=64, smooth=True, name='lathe'):
    prof = np.array(prof, float); a = np.linspace(0, 2 * math.pi, seg, endpoint=False); n = len(prof)
    V = np.stack([np.outer(prof[:, 0], np.cos(a)), np.outer(prof[:, 0], np.sin(a)), np.repeat(prof[:, 1:2], seg, 1)], -1).reshape(-1, 3)
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    o = big_mesh(V, F, m, name, smooth); o.location = loc; return o

# ============================================================= 01 ON SIGHT — the wall of sound and the slit
if k in ('t1', 't1b'):
    reset()
    cone = mat('cone', '#0c0c0d', .55); bump(cone, 140, .12, .004); sur = mat('rubber', '#050505', .35); cab = mat('cab', '#0a0a0a', .6); bump(cab, 220, .25, .004); ring = mat('ring', '#1b1b1c', .28, .9); cap = mat('cap', '#161617', .3)
    gold = mat('gold', '#e7b768', .55)
    prof_s = [(.455, .0), (.47, .035), (.44, .06), (.41, .035), (.395, .0)]
    prof_c = [(.395, .0), (.33, -.065), (.24, -.14), (.17, -.19)]; prof_d = [(.17, -.185), (.15, -.135), (.10, -.105), (.05, -.095), (.004, -.092)]; prof_r = [(.462, .0), (.462, .03), (.52, .03), (.52, .0)]
    slit = .115; xs = [s * (slit + .60 + i * 1.18) for s in (-1, 1) for i in range(3)]; nz = range(-4, 5)
    protos = {n: lathe(p, m) for n, p, m in (('s', prof_s, sur), ('c', prof_c, cone), ('d', prof_d, cap), ('r', prof_r, ring))}
    for o in protos.values(): o.rotation_euler = (math.pi / 2, 0, 0); o.location = (99, 0, 0)
    for x in xs:
        for z in nz:
            zz = z * 1.18; prim('cube', cab, (x, .36, zz), size=1, scale=(1.165, .66, 1.165), bevel=.018)
            for o in protos.values(): c = o.copy(); c.location = (x, .012, zz); c.rotation_euler = (math.pi / 2, R.uniform(0, 6), 0); bpy.context.collection.objects.link(c)
            for a in range(4):
                q = math.pi / 4 + a * math.pi / 2; prim('cylinder', ring, (x + .492 * math.cos(q), -.022, zz + .492 * math.sin(q)), (math.pi / 2, 0, 0), vertices=6, radius=.013, depth=.012)
    # what is behind the wall
    prim('plane', emission('#ff9d33', 2.6), (0, 4.2, 0), (math.pi / 2, 0, 0), size=1, scale=(5, 30, 1))
    spot((0, 5, .6), (0, -6, -.4), 2600, 60, '#ffbe6e', .6, .25)
    fog((14, 6.0, 16), (0, -2.6, 0), .022, '#ffd9a0', .5)
    area((-6.5, -3.2, 5.5), (-1, 0, 0), 1.2, 1500, '#ff2010'); area((6.5, -2.8, -4.5), (1, 0, 0), 1.0, 700, '#ff2010'); area((0, -11, 7), (0, 0, 1), 3, 170, '#ff8a70')
    prim('plane', mat('fl', '#060606', .22), (0, -3, -9), size=30)
    if k == 't1': camera((0, -11.2, -.2), (0, 0, -.2), 48)
    else:   # seen at an angle the slit would show only its dark side wall, so the light itself comes forward
        prim('plane', emission('#ffb35a', 5), (0, .10, 0), (math.pi / 2, 0, 0), size=1, scale=(slit * 2.1, 30, 1))
        for z in np.linspace(-2.4, 2.4, 7): point((0, -.16, z), 5, '#ffab4a', .05)
        camera((-2.3, -2.9, .35), (-.22, .1, -.30), 40, fstop=.16, focus=(-.75, 0, 0))
    render(k, 200, vol=0, exposure=.1 if k == 't1' else .45)

# ============================================================= 02 BLACK SKINHEAD — every lens is on you
if k == 't2':
    reset('#dfe0df', .22)
    body = mat('body', '#0b0b0c', .32, coat=.4, coat_rough=.2); steel = mat('steel', '#1c1d1f', .3, .8); glass = mat('lens', '#020204', .02, coat=1, coat_rough=0, spec=1); led = emission('#ff1d12', 60); wall = mat('wall', '#d8d8d5', .85); bump(wall, 9, .15, .03)
    prim('plane', wall, (0, 3.2, 0), (math.pi / 2, 0, 0), size=60)
    eye = Vector((0, -13, 0)); pts = []
    for tries in range(9000):
        x, z = R.uniform(-4.2, 4.2), R.uniform(-5.6, 5.6)
        if all((x - a) ** 2 + (z - b) ** 2 > 1.02 ** 2 for a, b, _ in pts): pts.append((x, z, R.uniform(-1.5, 1.6)))
    def cam(loc, s):
        e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e); parts = []
        def add(o): o.parent = e; parts.append(o)
        add(prim('cube', body, (0, 0, .35), size=1, scale=(.42, .36, 1.15), bevel=.05, seg=4))
        add(prim('cube', body, (0, .215, .22), size=1, scale=(.50, .05, 1.42), bevel=.02))
        add(prim('cylinder', steel, (0, 0, -.27), radius=.176, depth=.14, vertices=48, bevel=.012)); add(prim('uv_sphere', glass, (0, 0, -.30), radius=.150, segments=48, ring_count=24, scale=(1, 1, .45), smooth=True))
        add(prim('torus', steel, (0, 0, -.345), major_radius=.158, minor_radius=.016, major_segments=48, minor_segments=8, smooth=True))
        for q in range(10): add(prim('uv_sphere', mat('ir', '#2a0503', .1, coat=1) if q else led, (.0 + .15 * math.cos(q * .628), .15 * math.sin(q * .628) * 1.0, -.262), radius=.011, segments=8, ring_count=6)) if False else None
        add(prim('uv_sphere', led, (.155, -.125, -.226), radius=.013, segments=12, ring_count=8))
        e.location = loc; e.scale = (s, s, s); d = Vector(loc) - eye; e.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        # arm to the wall
        curve([Vector(loc) + d.normalized() * .55 * s, Vector((loc[0] * 1.02, 2.2, loc[2] * 1.02 - .1)), Vector((loc[0] * 1.03, 3.2, loc[2] * 1.03 - .1))], .055 * s, steel)
        prim('cylinder', steel, (loc[0] * 1.03, 3.17, loc[2] * 1.03 - .1), (math.pi / 2, 0, 0), radius=.17 * s, depth=.06, vertices=32)
    for x, z, y in pts:
        s_ = R.uniform(1.45, 1.85); near = y < -.55
        if near: fg_start()
        cam((x, y, z), s_)
        if near: fg_end()
    area((-7, -7, 8), (0, 0, 0), 1.4, 2300, '#ffffff'); area((7, -4, -3), (0, 0, 0), 4, 120, '#ffffff')
    camera(eye, (0, 0, 0), 52); render('t2', 128, exposure=.1)

if k == 't2b':   # the tower, the beams, a red light at the top
    reset(); conc = mat('tower', '#1b1c1e', .7); bump(conc, 3, .2, .05, stretch=(1, 1, .3))
    steps = [(0, 9, 4.6), (9, 15, 3.8), (15, 20, 3.0), (20, 24, 2.2), (24, 26.2, 1.45), (26.2, 27.4, .9)]
    for a, b, w in steps:
        prim('cube', conc, (0, 0, (a + b) / 2), size=1, scale=(w, w, b - a), bevel=.04)
        for sx in range(-6, 7):
            x = sx * w / 13
            for f in ((x, -w / 2, 0), (w / 2, x, 1)): prim('cube', conc, (f[0], f[1], (a + b) / 2), size=1, scale=(.05 if not f[2] else .08, .08 if not f[2] else .05, b - a - .1))
    lathe([(.32, 27.4), (.30, 28.2), (.18, 28.8), (.07, 29.4), (.05, 32), (.015, 33.4)], mat('sp', '#3a3c40', .3, .8), seg=24)
    prim('uv_sphere', emission('#ff1a10', 900), (0, 0, 33.5), radius=.07); point((0, 0, 33.6), 900, '#ff1a10', .1)
    fog((90, 60, 70), (0, 22, 30), .017, '#ffffff', .35, noise=.7, nscale=.10)
    area((-16, -14, 3), (0, 0, 15), 4, 5000, '#dfe8f5', spread=40); area((18, -26, 24), (0, 0, 18), 4, 15000, '#ffffff', spread=30)
    for i, (x, y, tx, tz) in enumerate([(-17, -3, .4, 30), (15, 2, -.4, 31), (-9, 10, .8, 27), (11, 12, -1, 33), (-24, 14, 9, 38), (22, 18, -10, 40)]):
        spot((x, y, 0), (tx, 0, tz), 900000 if i < 4 else 520000, 5.2, '#ffffff', .15, .25)
    camera((0, -40, 5), (0, 0, 20.5), 31); render('t2b', 160, vol=0, exposure=.9)

# ============================================================= 03 I AM A GOD — the halo and the croissant
if k in ('t3', 't3b'):
    reset('#dfe5ea', .40)
    fg_start(); marble = mat('marble', '#e9e9e6', .16, coat=.3, coat_rough=.05); t = vary(marble, [(.0, '#8f949a'), (.40, '#d9dadb'), (.47, '#efefec'), (1, '#f7f6f2')], 1.1, 14, stretch=(1, 1, .5), rough=.68)
    stone = mat('stone', '#c9cccd', .8); bump(stone, 6, .2, .03)
    prim('plane', mat('fl', '#b9bdc0', .12), size=60); prim('plane', stone, (0, 7, 0), (math.pi / 2, 0, 0), size=60)
    prim('cube', marble, (0, 0, 1.55), size=1, scale=(1.25, 1.25, 3.1), bevel=.025); prim('cube', marble, (0, 0, .11), size=1, scale=(1.75, 1.75, .22), bevel=.02); prim('cube', marble, (0, 0, 3.16), size=1, scale=(1.42, 1.42, .12), bevel=.02)
    # croissant: rolled crescent, three wraps on each side of a wide belly
    n_u, n_v = 640, 120; u = np.linspace(-1, 1, n_u); th = np.linspace(0, 2 * math.pi, n_v, endpoint=False)
    ang = u * 1.62; Rr = .56; cx = Rr * np.sin(ang) * (1.10 - .16 * np.abs(u) ** 3); cy = Rr * np.cos(ang) * .98 - .30
    tx = np.gradient(cx); ty = np.gradient(cy); l = np.hypot(tx, ty); nx, ny = -ty / l, tx / l
    base_r = .285 * np.clip(1 - np.abs(u) ** 1.55, 0, 1) ** .72 + .012
    edges = [.13, .36, .57, .76, .92]; rn = R.random((9, 3)) * 6.28; V = []; FR = []
    for i in range(n_u):
        au = np.abs(u[i]) + .055 * np.cos(th - .5) * np.sign(1) + .012 * np.sin(3 * th + 5)       # wrap edges run slanted
        st = np.zeros(n_v); near = np.ones(n_v)
        for e_ in edges:                                                                         # each wrap steps down towards the horn
            x_ = (e_ - au) / .20; s_ = np.where(x_ > 0, np.exp(-np.clip(x_, 0, None) * 1.5) * np.clip(x_ / .035, 0, 1) ** .5, 0); st += s_; near = np.where((x_ > 0) & (x_ < .5), x_ / .5, near)
        taper = np.clip((1 - np.abs(u[i])) / .06, 0, 1) ** .5; rr = base_r[i] * (1 + .055 * np.cos(2 * th)) + .046 * st * np.clip(1.25 - np.abs(u[i]), .2, 1)
        rr += sum(.0032 * np.sin((j + 2) * th + rn[j, 0] + 6 * u[i] * (j % 3 + 1)) for j in range(6)) + .0020 * np.sin(31 * th + 55 * u[i]) * np.sin(9 * u[i] + 3 * th)
        rr = rr * taper + .001
        lift = .05 * np.abs(u[i]) ** 3
        V.append(np.stack([cx[i] + nx[i] * np.cos(th) * rr, cy[i] + ny[i] * np.cos(th) * rr, np.sin(th) * rr * .84 + lift], 1)); FR.append(near)
    V = np.concatenate(V); FR = np.concatenate(FR); V[:, 2] -= V[:, 2].min(); V[:, 2] = np.maximum(V[:, 2] - .02, .004)
    F = [(i * n_v + j, i * n_v + (j + 1) % n_v, (i + 1) * n_v + (j + 1) % n_v, (i + 1) * n_v + j) for i in range(n_u - 1) for j in range(n_v)]
    cr = mat('crust', '#c47a2c', .34, coat=.55, coat_rough=.18, sss=.12, sss_scale=.03)
    at = N(cr, 'ShaderNodeAttribute'); at.attribute_name = 'bake'; rp = N(cr, 'ShaderNodeValToRGB'); e = rp.color_ramp; e.elements.new(.5); e.elements.new(.8)
    for el, (p_, c_) in zip(e.elements, [(0, '#e9b865'), (.42, '#cf862f'), (.75, '#9c4e14'), (1, '#5a2607')]): el.position = p_; el.color = (*lin(c_), 1)
    L(cr, at.outputs['Fac'], rp.inputs[0]); L(cr, rp.outputs[0], bsdf(cr).inputs['Base Color']); bump(cr, 70, .22, .006, stretch=(1, 1, 1))
    F += [(0, n_v - 1 - j, n_v - 2 - j, 0) for j in range(1, n_v - 2)] + [((n_u - 1) * n_v, (n_u - 1) * n_v + j, (n_u - 1) * n_v + j + 1, (n_u - 1) * n_v) for j in range(1, n_v - 1)]
    o = big_mesh(V, F, cr, 'croissant', True)
    top = np.clip(V[:, 2] / .50, 0, 1); bake = .06 + .60 * top ** 1.2 + .30 * (1 - FR) ** 2 * (.3 + .7 * top) + .22 * np.repeat(np.abs(u) ** 2.5, n_v) + .05 * np.sin(V[:, 0] * 41 + V[:, 1] * 37)
    a = o.data.attributes.new('bake', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.clip(bake, 0, 1).astype(np.float32)); o.location = (0, .02, 3.22); o.rotation_euler = (0, 0, math.radians(-9)); o.scale = (1.02, 1.02, 1.12)
    fl = mat('flake', '#c98a3c', .5)
    for _ in range(26):
        q = R.uniform(-.62, .62, 2); f_ = prim('plane', fl, (q[0], q[1] - .1, 3.232), (R.uniform(-.3, .3), R.uniform(-.3, .3), R.uniform(0, 6)), size=float(R.uniform(.012, .035)))
    # halo
    h = prim('torus', emission('#fff3dc', 26), (0, .05, 5.02), (math.radians(17), math.radians(-5), 0), major_radius=1.02, minor_radius=.034, major_segments=200, minor_segments=12)
    fg_end(); [FG.discard(o.name) for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) == 1 and o.scale.x == 1 and o.dimensions.x > 20]
    spot((0, -1.2, 13), (0, 0, 3.2), 4200, 17, '#ffffff', .5, .3); area((-6, -5, 6), (0, 0, 3), 3, 420, '#cfe0ff'); area((5, -4, 3), (0, 0, 3), 2, 60, '#ffffff')
    fog((26, 16, 22), (0, 0, 8), .013, '#eaf2ff', .3)
    if k == 't3': camera((0, -15.0, 6.6), (0, 0, 3.62), 58)
    else: camera((-1.0, -3.0, 6.2), (0, -.05, 3.42), 52, fstop=.13, focus=(-.05, -.25, 3.5))
    render(k, 160, vol=0, exposure=.15)

# ============================================================= 04 NEW SLAVES — iron becomes gold, a chain stays a chain
if k in ('t4', 't4b'):
    reset('#8a8782', .18)
    conc = mat('conc', '#8d8a85', .88); vary(conc, [(.2, '#6d6a66'), (.5, '#8f8c87'), (.8, '#a5a19b')], .8, 12); bump(conc, 5, .35, .03, 12)
    prim('plane', conc, (0, .62, 0), (math.pi / 2, 0, 0), size=40)
    iron = mat('iron', '#3a2116', .82, .55); vary(iron, [(.25, '#1c100b'), (.5, '#5b2c17'), (.7, '#8a4720'), (1, '#2a1a14')], 5, 14, coord='Object'); bump(iron, 16, .7, .03, 14)
    gold = mat('gold', '#f0b64a', .13, 1); mid = mat('mid', '#b07a34', .42, 1); bump(mid, 14, .5, .02, 12); vary(mid, [(.3, '#5b2c17'), (.5, '#a4702c'), (.72, '#e2a840')], 4, 12)
    # stadium link
    def link(m, z, turn, tilt=0):
        p = []; a_, b_ = .30, .30
        for t in np.linspace(-math.pi / 2, math.pi / 2, 20): p.append((b_ * math.cos(t) + a_ * 0 + .0, 0, 0) and (b_ * math.sin(t), 0, a_ + b_ * math.cos(t)))
        for t in np.linspace(math.pi / 2, 3 * math.pi / 2, 20): p.append((b_ * math.sin(t), 0, -a_ + b_ * math.cos(t)))
        o = curve(p, .105, m, cyclic=True, res=10); o.location = (0, 0, z); o.rotation_euler = (0, math.radians(tilt), math.radians(turn)); return o
    fg_start(); n = 11; pitch = .985; z0 = 5.9
    for i in range(n):
        m = iron if i < 4 else (mid if i < 6 else gold)
        link(m, z0 - i * pitch, (22 if i % 2 else 112) + R.uniform(-3, 3), R.uniform(-1.5, 1.5))
    # price tag on a red cord
    zt = z0 - (n - 1) * pitch; tag = mat('tag', '#f6f1e7', .7); bump(tag, 120, .08, .003)
    camera((-.9, -14.5, .0), (0, 0, 0), 47) if k == 't4' else camera((2.3, -6.4, -1.2), (.25, 0, -2.9), 50, fstop=.09, focus=(.45, -.5, -3.0))
    ty = -3.55; T = bpy.data.objects.new('tag', None); bpy.context.collection.objects.link(T)
    pg = [(-.52, -.98), (.52, -.98), (.52, .62), (.26, .96), (-.26, .96), (-.52, .62)]
    bm = mesh([(x, 0, z) for x, z in pg] + [(x, .035, z) for x, z in pg], [tuple(range(6)), tuple(range(11, 5, -1))] + [(i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6) for i in range(6)], tag); bm.parent = T
    ho = prim('cylinder', mat('hole', '#c8a24a', .2, 1), (0, -.003, .70), (math.pi / 2, 0, 0), radius=.085, depth=.012, vertices=40); ho.parent = T; h2 = prim('cylinder', mat('hb', '#1a1816', 1), (0, -.010, .70), (math.pi / 2, 0, 0), radius=.052, depth=.012, vertices=40); h2.parent = T
    ink = mat('ink', '#14110f', .8); red = mat('red', '#c81d14', .8); FT = os.environ.get('YF', '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf')
    for body, s, z, m in (('НЕ', .40, .30, ink), ('ПРОДА-', .285, .0, ink), ('ЁТСЯ', .335, -.29, ink)): tt = text(body, FT, s, m, (0, -.006, z), (math.pi / 2, 0, 0)); tt.parent = T
    bx = -.38
    for w in [1, 2, 1, 1, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2]:
        ww = w * .0105; b_ = prim('plane', ink, (bx + ww / 2, -.004, -.71), (math.pi / 2, 0, 0), size=1, scale=(ww, .25, 1)); b_.parent = T; bx += ww + .013
    T.location = (.42, -.52, ty); T.rotation_euler = (math.radians(-4), math.radians(-7), math.radians(-14)); T.scale = (1.42, 1.42, 1.42)
    bpy.context.view_layer.update(); hp = T.matrix_world @ Vector((0, -.02, .70)); lk = Vector((.0, -.12, z0 - (n - 1) * pitch - .52))
    curve([hp, hp + Vector((-.04, -.02, .30)), lk + Vector((.10, -.24, -.12)), lk + Vector((.0, -.15, .10)), lk + Vector((-.13, .05, .02)), lk + Vector((-.04, -.12, -.22)), hp + Vector((-.10, .04, .24)), hp], .013, mat('cord', '#b5130c', .7), bezier=True)
    fg_end(); area((-6, -6, 5.5), (0, 0, .5), 1.6, 900, '#fff4e6'); area((5.5, -3, -3), (0, 0, -3), 2.2, 420, '#ffd9a0'); area((3, -4, 7), (0, 0, 4), 2, 160, '#c4d4ff'); area((0, -9, -6), (0, 0, -4), 3, 120, '#fff0d8')
    render(k, 144, exposure=.0)

# ============================================================= 05 HOLD MY LIQUOR — the glass and its rings
if k in ('t5', 't5b'):
    reset()
    wood = mat('wood', '#2a1409', .24, coat=.7, coat_rough=.12); vary(wood, [(.25, '#120703'), (.5, '#3a1c0c'), (.62, '#55290f'), (.8, '#24110a')], 1.6, 14, stretch=(.35, 7, 1), rough=.62); bump(wood, 3, .10, .01, 10, stretch=(.6, 14, 1))
    prim('plane', wood, (0, 6, 0), size=30)
    gl = mat('glass', '#ffffff', 0, trans=1, ior=1.47); wh = mat('whisky', '#ffffff', 0, trans=1, ior=1.355); ice = mat('ice', '#ffffff', .04, trans=1, ior=1.31); bump(ice, 5, .25, .05)
    nt = wh.node_tree; va = nt.nodes.new('ShaderNodeVolumeAbsorption'); va.inputs['Color'].default_value = (*lin('#f6b04a'), 1); va.inputs['Density'].default_value = 1.5; nt.links.new(va.outputs[0], next(n_ for n_ in nt.nodes if n_.type == 'OUTPUT_MATERIAL').inputs['Volume'])
    ro, ri, hh, bt = .86, .775, 1.95, .30
    lathe([(.004, 0), (ro - .06, 0), (ro - .012, .025), (ro, .08), (ro + .015, hh - .03), (ro - .02, hh), (ri + .02, hh - .01), (ri, hh - .05), (ri - .02, bt + .14), (ri - .10, bt + .03), (.004, bt)], gl, seg=160)
    lv = 1.06; lathe([(.004, bt - .012), (ri - .09, bt + .018), (ri - .008, bt + .13), (ri + .008, lv), (ri - .03, lv - .012), (.004, lv - .014)], wh, seg=160)
    prim('cube', ice, (-.24, -.06, 1.00), (.35, .5, .3), size=.62, bevel=.07, seg=5); prim('cube', ice, (.27, .16, 1.07), (-.5, .2, 1.0), size=.54, bevel=.07, seg=5)
    # wet rings left by earlier rounds: the loop
    wet = mat('wet', '#ffffff', .02, trans=1, ior=1.33)
    for (x, y, r, a0, a1) in ((-1.55, -.75, .84, .3, 6.0), (-.62, -1.62, .86, -.4, 5.2), (1.42, -1.18, .85, 1.0, 6.9), (2.05, .62, .84, 2.2, 7.4), (.55, -2.55, .85, .2, 4.4)):
        t = np.linspace(a0, a1, 150); q = [(x + r * math.cos(v), y + r * math.sin(v), .0015) for v in t]; c = curve(q, .055, wet, radii=np.clip(np.sin((t - a0) / (a1 - a0) * math.pi) * 2.5, .1, 1) * (.8 + .35 * np.sin(t * 9) * np.sin(t * 4 + x))); c.scale = (1, 1, .28)
    stain = mat('stain', '#d9b088', .10, coat=1, coat_rough=.02); na = N(stain, 'ShaderNodeTexNoise', Scale=2.2, Detail=6); rp = N(stain, 'ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .38; rp.color_ramp.elements[1].position = .72; rp.color_ramp.elements[1].color = (.62, .62, .62, 1)
    tc = N(stain, 'ShaderNodeTexCoord'); L(stain, tc.outputs['Object'], na.inputs['Vector']); L(stain, na.outputs[0], rp.inputs[0]); L(stain, rp.outputs[0], bsdf(stain).inputs['Alpha'])
    for q, (x, y, r_) in enumerate(((-1.55, -.75, .84), (-.62, -1.62, .86), (1.42, -1.18, .85), (2.05, .62, .84), (.55, -2.55, .85), (-2.5, .6, .85), (-1.9, -2.6, .85))):
        lathe([(r_ - .055, .0006 + q * .0002), (r_ + .035, .0006 + q * .0002)], stain, (x, y, 0), 120)
    for _ in range(46):
        q = R.normal(0, 1.5, 2); s_ = float(R.uniform(.012, .055)); prim('uv_sphere', wet, (q[0], q[1] - .8, 0), radius=s_, scale=(1, 1, .4), segments=20, ring_count=10, smooth=True)
    area((-3.4, 3.4, 2.6), (0, 0, .8), 1.1, 230, '#ffb04a'); area((3.8, 2.2, 3.0), (0, 0, .9), .8, 170, '#ffe2b8'); area((-.5, 5.0, 1.5), (0, 0, .9), 3.0, 420, '#ffab4a', 1.9); area((-3, -4, 4), (0, 0, 0), 1.5, 26, '#ffcf9a')
    for x, y, z, c, s_, r_ in ((-2.5, 17, 3.1, '#ffd08a', 60, .13), (-1.3, 17, 3.1, '#ffd08a', 60, .13), (3.4, 20, 4.4, '#ff2d10', 44, .12), (4.6, 20, 4.3, '#ff2d10', 44, .12), (-6, 24, 6.5, '#ff9a3c', 26, .16), (1.2, 26, 7.8, '#ffb35c', 22, .16), (7.4, 23, 7.2, '#ffcf8a', 26, .14), (-4, 25, 10, '#ff8a2a', 20, .15), (5.2, 26, 11, '#ff3a18', 18, .15), (-8, 26, 12, '#ffd9a0', 18, .14), (2.6, 24, 13.6, '#ffa040', 14, .15)):
        prim('uv_sphere', emission(c, s_ * 3), (x, y, z), radius=r_, segments=16, ring_count=8)
    g_ = emission('#d9701c', .9); prim('plane', g_, (-.6, 9, 1.0), (math.pi / 2, 0, 0), size=1, scale=(11, 2.4, 1)); prim('plane', emission('#7a1408', .5), (6.5, 10, 1.6), (math.pi / 2, 0, 0), size=1, scale=(6, 3, 1))
    if k == 't5': camera((0, -8.6, 2.75), (0, 0, .98), 62, fstop=.075, focus=(0, -.8, .9))
    else: camera((-.4, -4.4, 6.0), (0, -.75, 0), 50, fstop=.16, focus=(-.3, -1.4, 0))
    render(k, 220, exposure=.35 if k == 't5' else .9, caustics=True, trans_bounces=16, clamp=4)
