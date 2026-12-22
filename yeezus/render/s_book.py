"""Cover, prologue, context, sound, packaging, stage. usage: s_book.py <name> [--final]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *; import colorsys
k = sys.argv[1]; R = np.random.default_rng(2013)
def save_json(name, d):
    p = os.path.join(ROOT, 'assets', 'r', name + '.json'); os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(d, open(p, 'w'))

# ------------------------------------------------------------- jewel case (1 unit = 1 cm)
def plastic(tint='#ffffff', rough=.0):
    m = bpy.data.materials.new('plastic'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    g = nt.nodes.new('ShaderNodeBsdfGlass'); g.inputs['IOR'].default_value = 1.49; g.inputs['Color'].default_value = (*lin(tint), 1); g.inputs['Roughness'].default_value = rough
    t = nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.93, .94, .94, 1); lp = nt.nodes.new('ShaderNodeLightPath'); mx = nt.nodes.new('ShaderNodeMixShader'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); nt.links.new(g.outputs[0], mx.inputs[1]); nt.links.new(t.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0]); return m

def group(objs, name='g'):
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e)
    for o in objs: o.parent = e
    return e

def disc(phase=.12):
    nr, na = 90, 540; r = np.linspace(2.28, 5.86, nr); a = np.linspace(0, 2 * math.pi, na, endpoint=False); RR, AA = np.meshgrid(r, a, indexing='ij')
    V = np.stack([RR * np.cos(AA), RR * np.sin(AA), np.zeros_like(RR)], -1).reshape(-1, 3); F = [(i * na + j, (i + 1) * na + j, (i + 1) * na + (j + 1) % na, i * na + (j + 1) % na) for i in range(nr - 1) for j in range(na)]
    st = np.zeros_like(RR); hue = np.zeros_like(RR)
    for c, w, g in ((phase, .30, 1.0), (phase + math.pi, .34, .9), (phase + 1.9, .10, .35), (phase + 1.9 + math.pi, .11, .3)):
        d = np.angle(np.exp(1j * (AA - c))); s_ = np.exp(-(d / w) ** 2) * g; st = np.maximum(st, s_); hue = np.where(s_ >= st, (d / w) * .23 + (RR - 2.2) / 3.7 * .55 + .02, hue)
    col = np.zeros((*RR.shape, 4), np.float32); col[..., 3] = 1
    h6 = (hue % 1.0); rgb = np.stack([np.clip(np.abs(((h6 * 6 + o) % 6) - 3) - 1, 0, 1) for o in (0, 4, 2)], -1); base = np.array(lin('#d5d8dc'))
    col[..., :3] = base * (1 - st[..., None] * .80) + (rgb ** 1.4 * 1.0 + .08) * st[..., None] * .80
    m = mat('foil', '#ffffff', .20, 1, coat=1, coat_rough=.0); at = N(m, 'ShaderNodeAttribute'); at.attribute_name = 'Col'; L(m, at.outputs['Color'], bsdf(m).inputs['Base Color'])
    o = big_mesh(V, F, m, 'foil'); ca = o.data.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', col.reshape(-1)); o.location.z = .03
    pc = plastic(); a = np.linspace(0, 2 * math.pi, 160, endpoint=False)
    def ringm(r0, r1, z0, z1, m_):
        P = [(r0, z0), (r1, z0), (r1, z1), (r0, z1)]; V = [(r_ * math.cos(q), r_ * math.sin(q), z) for r_, z in P for q in a]; F = [(i * 160 + j, i * 160 + (j + 1) % 160, ((i + 1) % 4) * 160 + (j + 1) % 160, ((i + 1) % 4) * 160 + j) for i in range(4) for j in range(160)]; return big_mesh(V, F, m_)
    parts = [o, ringm(.76, 6.0, .0, .025, mat('backf', '#c9ccd0', .3, 1)) if False else ringm(5.86, 6.0, .0, .06, pc), ringm(.76, 2.28, .0, .06, pc), ringm(1.72, 1.80, .06, .085, pc), ringm(2.24, 2.30, .055, .064, mat('rim', '#f2f4f6', .15, 1))]
    return parts

def tape(w=2.15, h=9.2, wrap=1.2):
    nx, ny = 26, 150; m = mat('tape', '#a80602', .55, coat=.12, coat_rough=.4); bump(m, 26, .14, .012, 3, stretch=(1, 6, 1)); V = []; F = []
    x = np.linspace(-w / 2, w / 2, nx); top = .16 * R.random(nx) + .10 * np.sin(x * 7); bot = .22 * R.random(nx) + .16 * np.sin(x * 5 + 1)
    for j in range(ny):
        t = j / (ny - 1)
        for i in range(nx):
            y = (-h / 2 - bot[i]) * (1 - t) + (h / 2 + top[i]) * t; z = .012 + .010 * math.sin(y * 3.1 + x[i] * 1.7) * math.sin(y * .9) + .012 * max(0, math.sin(y * 1.35 + .8) ** 9) + .006 * math.sin(x[i] * 9 + y * 2)
            V.append((x[i], y, max(z, .004)))
    F = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]
    o = big_mesh(V, F, m, 'tape', True); s_ = o.modifiers.new('s', 'SOLIDIFY'); s_.thickness = .012; return o

def case_parts():
    p = plastic(); W2, H2 = 7.1, 6.2; t = .11
    lid = [prim('cube', p, (0, 0, .95), size=1, scale=(2 * W2, 2 * H2 + .1, t), bevel=.028)] + [prim('cube', p, (0, s_ * (H2), .66), size=1, scale=(2 * W2 - 1.6, t, .50), bevel=.02) for s_ in (-1, 1)] + [prim('cube', p, (W2 - .9 - i * 0, s_ * (H2 - .42), .86), size=1, scale=(1.1, .16, .07), bevel=.01) for s_ in (-1, 1) for i in range(1)] + [prim('cube', p, (-W2 + 3.2, s_ * (H2 - .42), .86), size=1, scale=(1.1, .16, .07), bevel=.01) for s_ in (-1, 1)]
    base = [prim('cube', p, (0, 0, .055), size=1, scale=(2 * W2 - .1, 2 * H2 - .12, t), bevel=.02), prim('cube', p, (-W2 + .06, 0, .46), size=1, scale=(t, 2 * H2 - .2, .78), bevel=.02), prim('cube', p, (W2 - .06, 0, .46), size=1, scale=(t, 2 * H2 - .2, .78), bevel=.02)]
    tray = [prim('cube', p, (.45, 0, .24), size=1, scale=(12.7, 11.9, .08), bevel=.02), prim('cube', p, (-6.38, 0, .50), size=1, scale=(.95, 11.9, .10), bevel=.02)]
    tray += [prim('torus', p, (.45, 0, .34), major_radius=6.12, minor_radius=.065, major_segments=200, minor_segments=12, smooth=True), prim('torus', p, (.45, 0, .30), major_radius=1.75, minor_radius=.05, major_segments=120, minor_segments=10, smooth=True)]
    for i in range(7): tray.append(prim('cube', p, (-6.38, -4.8 + i * 1.6, .60), size=1, scale=(.75, .09, .12), bevel=.012))
    for i in range(12):
        q = i * math.pi / 6; tray.append(prim('cube', p, (.45 + .47 * math.cos(q), .47 * math.sin(q), .50), (0, 0, q), size=1, scale=(.40, .15, .11), bevel=.018))
    tray.append(prim('cylinder', p, (.45, 0, .36), radius=.70, depth=.18, vertices=64, bevel=.02))
    return lid, base, tray

def glyphs(m, w=17.0, h=24.0, z=.002, gap=.36, st=.80, mx=.72, my=.72):
    """ultra-tall custom lettering YEEZUS filling the page"""
    n = 6; cw = (w - 2 * mx - gap * (n - 1)) / n; y0, y1 = -h / 2 + my, h / 2 - my; H_ = y1 - y0
    def rect(a, b, c, d): return [(a, b), (c, b), (c, d), (a, d)]
    out = []
    for i, ch in enumerate('YEEZUS'):
        x = -w / 2 + mx + i * (cw + gap); X = x + cw; mid = (y0 + y1) / 2; b = st * .98
        if ch == 'Y':
            jy = y0 + H_ * .40; c = (x + X) / 2; out += [rect(c - st / 2, y0, c + st / 2, jy), [(x, y1), (x + st, y1), (c + st / 2, jy), (c - st / 2, jy - .0)], [(X - st, y1), (X, y1), (c + st / 2, jy), (c - st / 2, jy)]]
        if ch == 'E': out += [rect(x, y0, x + st, y1), rect(x, y1 - b, X, y1), rect(x, y0 + H_ * .155, X - .22, y0 + H_ * .155 + b), rect(x, y0, X, y0 + b)]
        if ch == 'Z': out += [rect(x, y1 - b, X, y1), rect(x, y0, X, y0 + b), [(X - st, y1 - b), (X, y1 - b), (x + st, y0 + b), (x, y0 + b)]]
        if ch in 'US':
            rr = min(cw / 2 - .01, .95); ri = max(rr - st, .12); q = np.linspace(0, math.pi / 2, 16)
            def corner(cx, cy, sx, sy): return [(cx + sx * rr * math.cos(a), cy + sy * rr * math.sin(a)) for a in q] + [(cx + sx * ri * math.cos(a), cy + sy * ri * math.sin(a)) for a in q[::-1]]
            if ch == 'U': out += [rect(x, y0 + rr, x + st, y1), rect(X - st, y0 + rr, X, y1), corner(x + rr, y0 + rr, -1, -1), corner(X - rr, y0 + rr, 1, -1), rect(x + rr, y0, X - rr, y0 + rr - ri)]
            if ch == 'S':
                yt = mid + .9 + b / 2; yb = mid + .9 - b / 2; bb = rr - ri
                out += [corner(x + rr, y1 - rr, -1, 1), corner(X - rr, y1 - rr, 1, 1), rect(x + rr, y1 - bb, X - rr, y1), rect(X - st, y1 - rr - 2.2, X, y1 - rr), rect(x, yb + rr, x + st, y1 - rr), corner(x + rr, yb + rr, -1, -1), rect(x + rr, yb, X - rr, yb + bb), corner(X - rr, yb + bb - rr, 1, 1), rect(X - st, y0 + rr, X, yb + bb - rr), corner(X - rr, y0 + rr, 1, -1), corner(x + rr, y0 + rr, -1, -1), rect(x + rr, y0, X - rr, y0 + bb), rect(x, y0 + rr, x + st, y0 + rr + 2.2)]
    for q, pg in enumerate(out):
        a = sum(pg[i][0] * pg[(i + 1) % len(pg)][1] - pg[(i + 1) % len(pg)][0] * pg[i][1] for i in range(len(pg)))
        pg = pg if a > 0 else pg[::-1]; mesh([(px, py, z + q * 2e-5) for px, py in pg], [tuple(range(len(pg)))], m)

if k in ('cover', 'back'):
    reset('#e8ebee', .30); paper = mat('paper', '#e4e0d8', .92); bump(paper, 26, .10, .006, 12); prim('plane', paper, size=120)
    if k == 'cover':
        ink = mat('ink', '#0a0909', .62); bump(ink, 60, .05, .002); glyphs(ink)
        lid, base, tray = case_parts(); d = disc(.72)
        for o in d: o.location.x += .45; o.location.z += .44
        tp = tape(); tp.location = (-5.75, 2.35, 1.012); tp.rotation_euler = (0, 0, math.radians(1.6))
        g = group(lid + base + tray + d + [tp]); g.location = (.25, .55, .02); g.rotation_euler = (0, 0, math.radians(-7.5))
    else:
        tp = tape(2.3, 10.5); tp.location = (-4.9, 6.1, 0); tp.rotation_euler = (0, 0, math.radians(3))
    area((-17, 15, 20), (0, 0, 0), 5, 19000, '#fff4e6'); area((22, -8, 16), (0, 0, 0), 9, 2600, '#dfe8ff'); area((-3, 34, 14), (0, 0, 0), 7, 2600, '#ffffff', 2)
    camera((0, 0, 60), (0, 0, 0), 36 * 60 / 24.0); bpy.context.scene.camera.rotation_euler = (0, 0, 0)
    render(k, 220, trans_bounces=20, bounces=10, exposure=.12, look_='AgX - Medium High Contrast', limit=210 if k == 'cover' else 60)

if k == 'exploded':
    reset('#000000', 0); lid, base, tray = case_parts(); d = disc(1.1); fl = mat('fl', '#08080a', .32); 
    st = mat('stk', '#f3f0ea', .7); ink = mat('ink', '#111111', .8); sheet = [prim('plane', st, (3.0, -2.6, .02), size=1, scale=(6.0, 4.6, 1))]; bx = .55
    for w_ in [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 1, 2, 3, 1, 1]: sheet.append(prim('plane', ink, (bx + w_ * .03, -4.05, .025), size=1, scale=(w_ * .06, .95, 1))); bx += w_ * .06 + .07
    for i in range(9): sheet.append(prim('plane', ink, (2.6 - .18 * (i % 3), -.75 - i * .27, .025), size=1, scale=(4.4 - .36 * (i % 3), .075, 1)))
    tp = tape(); Z = dict(sheet=-9.4, base=-5.6, tray=-1.6, disc=2.6, lid=6.6, tape=10.8)
    group(sheet).location.z = Z['sheet']; group(base).location.z = Z['base']; group(tray).location.z = Z['tray']; gd = group(d); gd.location = (.45, 0, Z['disc']); group(lid).location.z = Z['lid']; tp.location = (-5.75, 2.35, Z['tape'])
    c_ = camera((-31, -45, 37), (.6, -.2, .7), 50, ortho=38.5); vd = (Vector((.6, -.2, .7)) - Vector((-31, -45, 37))).normalized(); c_.data.shift_x = .075; bp = prim('plane', emission('#d8d5ce', .92), Vector((.6, -.2, .7)) + vd * 34, size=1, scale=(40, 44, 1)); bp.rotation_euler = c_.rotation_euler; rf = Vector((vd.x, vd.y, -vd.z)); cd = prim('plane', emission('#ffffff', 1.5), Vector((0, 0, 3)) + rf * 60, size=1, scale=(60, 34, 1)); look(cd, (0, 0, 3)); cd.visible_camera = False
    area((-24, -6, 34), (0, 0, 0), 9, 15000, '#fff4e8'); area((26, -20, 16), (0, 0, 0), 5, 4200, '#dfe8ff')
    pt = project(dict(tape=(-5.2, 4.6, Z['tape']), lid=(6.6, -5.2, Z['lid'] + .95), disc=(4.9, -2.6, Z['disc'] + .03), tray=(6.6, -5.2, Z['tray'] + .3), base=(6.6, -5.2, Z['base'] + .4), sheet=(5.8, -4.6, Z['sheet']))); save_json('exploded', pt)
    render(k, 200, trans_bounces=24, bounces=10, exposure=.35)

if k == 'open':
    reset('#0a0807', .15); lid, base, tray = case_parts(); p_ = mat('p', '#171413', .8); bump(p_, 22, .10, .008); prim('plane', p_, size=140)
    for o in lid: o.location.z -= .5
    h = group(lid); piv = group([h]); h.location = (7.1, 0, 0); piv.location = (-7.1, 0, .5); piv.rotation_euler = (0, math.radians(-122), 0); g = group(base + tray + [piv]); g.rotation_euler = (0, 0, math.radians(14)); g.location = (1.2, .4, .02)
    tp = tape(2.15, 9.2); tp.location = (6.8, -8.4, .01); tp.rotation_euler = (0, 0, math.radians(58))
    s0 = sun((math.radians(58), math.radians(8), math.radians(38)), 8.5, '#ffc68c', .6); area((-14, 10, 18), (0, 0, 0), 10, 5200, '#cfdcff')
    camera((-2, -45, 40), (.6, -5.0, .8), 60); render(k, 200, trans_bounces=24, bounces=10, exposure=.1)

if k == 'cables':      # the man inside the machine
    from head import head, surface_points
    reset(); fg_start(); v, f, n = head(.026 if not PREVIEW else .036); pl = mat('pl', '#8f8c88', .62); bump(pl, 30, .14, .014); vary(pl, [(.3, '#6f6c69'), (.7, '#a7a39d')], 2.2); big_mesh(v, f, pl, smooth=True)
    rub = [mat('c0', '#070707', .32, coat=.4, coat_rough=.2), mat('c1', '#0f0f10', .5), mat('c2', '#c4120b', .34, coat=.5, coat_rough=.2)]; met = mat('jk', '#b9bcc0', .18, 1)
    p, nn = surface_points(v, f, .150, 4, zmin=-.05, region=lambda q: (q[:, 2] > .28) | (q[:, 1] > .25)); print('cables', len(p))
    for i in range(len(p)):
        a, d = Vector(p[i]), Vector(nn[i]).normalized(); r_ = R.choice([.026, .034, .046], p=[.5, .35, .15]); m_ = rub[R.choice(3, p=[.52, .36, .12])]; tx = a.x * R.uniform(1.6, 3.4) + R.normal(0, .35); ty = a.y * 1.6 + R.normal(0, .5) + .5; tz = 5.4
        q = [a - d * .03, a + d * .16, a + d * R.uniform(.35, .75) + Vector((0, 0, R.uniform(-.05, .25))), Vector((a.x + (tx - a.x) * .45 + d.x * .5, a.y + (ty - a.y) * .4 + d.y * .4, a.z + R.uniform(.7, 1.5))), Vector((tx, ty, 3.4 + R.normal(0, .3))), Vector((tx * 1.05, ty, tz))]
        curve(q, float(r_), m_, bezier=True); c = prim('cylinder', met, a + d * .04, radius=float(r_) * 1.35, depth=.12, vertices=20); c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    fg_end()
    for i in range(46):   # cables that miss him and hang behind
        x = R.uniform(-4, 4); y = R.uniform(1.4, 3.6); sg = R.uniform(-2.6, .8); curve([(x, y, 5.4), (x + R.normal(0, .2), y, 2), (x + R.normal(0, .3), y, sg), (x + R.uniform(-.9, .9), y, sg - R.uniform(.2, 1.0)), (x + R.uniform(-1.4, 1.4), y, sg + R.uniform(.2, 2)), (x + R.uniform(-2, 2), y, 5.4)], float(R.choice([.03, .045])), rub[R.choice(3, p=[.6, .34, .06])], bezier=True)
    area((-3.6, -4.4, 4.4), (0, 0, 0), 1.2, 520, '#fff1e2'); area((4.4, 1.2, 2.6), (0, 0, .2), 1.4, 620, '#ff2412'); area((0, 4.6, 3), (0, 0, 1), 3, 160, '#ff5a40'); area((3, -6, -1), (0, 0, 0), 2, 26, '#c9d8ff')
    camera((-1.2, -12.5, .2), (0, 0, .35), 74, fstop=1.6, focus=(0, -.8, 0)); render(k, 144, exposure=.25)

if k == 'hall':        # 2010: the palace
    reset('#ffdca8', .10); g = mat('gold', '#e8b04b', .22, 1); bump(g, 14, .12, .02); mb = mat('marble', '#efe2cf', .12, coat=.5, coat_rough=.04); vary(mb, [(0, '#a98a68'), (.42, '#e8d9c2'), (.5, '#f6ecdd'), (1, '#fff8ec')], 1.2, 14, rough=.68); red = mat('carpet', '#6a0208', .95); dk = mat('dk', '#2a1710', .15, coat=1)
    for i in range(-3, 4):
        for j in range(-2, 26): prim('plane', mb if (i + j) % 2 else dk, (i * 1.6, j * 1.6, 0), size=1.6)
    prim('cube', red, (0, 18, .01), size=1, scale=(1.5, 46, .03)); a = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    def lathe(pr, m, loc, fl=0):
        V = [((r + (fl * (abs(math.sin(q * 12)) - 1) if 1 < i < len(pr) - 2 else 0)) * math.cos(q) + loc[0], (r + (fl * (abs(math.sin(q * 12)) - 1) if 1 < i < len(pr) - 2 else 0)) * math.sin(q) + loc[1], z + loc[2]) for i, (r, z) in enumerate(pr) for q in a]; F = [(i * 96 + j, i * 96 + (j + 1) % 96, (i + 1) * 96 + (j + 1) % 96, (i + 1) * 96 + j) for i in range(len(pr) - 1) for j in range(96)]; big_mesh(V, F, m, smooth=True)
    for y in range(9):
        for s_ in (-1, 1):
            x, yy = s_ * 2.75, 1.0 + y * 4.2; prim('cube', mb, (x, yy, .35), size=1, scale=(1.05, 1.05, .7), bevel=.03); lathe([(.50, .70), (.50, .80), (.44, .88), (.40, .98), (.385, 3.5), (.35, 6.0), (.35, 6.1)], mb, (x, yy, 0), .045); lathe([(.50, .72), (.56, .78), (.50, .86), (.44, .92)], g, (x, yy, 0)); lathe([(.36, 6.0), (.40, 6.08), (.37, 6.16), (.44, 6.45), (.60, 6.72), (.62, 6.86)], g, (x, yy, 0)); prim('cube', g, (x, yy, 6.95), size=1, scale=(1.25, 1.25, .18), bevel=.03)
            for q in range(10): w = q * .628; prim('uv_sphere', g, (x + .47 * math.cos(w), yy + .47 * math.sin(w), 6.55), radius=.075, segments=12, ring_count=8, scale=(1, 1, 1.7), smooth=True)
        prim('torus', g, (0, 1.0 + y * 4.2, 7.05), (math.pi / 2, 0, 0), major_radius=2.75, minor_radius=.16, major_segments=96, minor_segments=12, smooth=True); prim('torus', g, (0, 1.0 + y * 4.2, 7.05), (math.pi / 2, 0, 0), major_radius=2.5, minor_radius=.05, major_segments=96, minor_segments=8, smooth=True)
        if y % 1 == 0:
            cy = 3.1 + y * 4.2
            for rr, zz, nn_ in ((1.0, 5.4, 18), (.66, 5.75, 12), (.34, 6.05, 7)):
                prim('torus', g, (0, cy, zz), major_radius=rr, minor_radius=.028, major_segments=64, minor_segments=8, smooth=True)
                for q in range(nn_): w = q * 2 * math.pi / nn_; prim('uv_sphere', emission('#ffd68a', 34), (rr * math.cos(w), cy + rr * math.sin(w), zz + .12), radius=.042, scale=(1, 1, 1.9), segments=10, ring_count=8)
            curve([(0, cy, 6.0), (0, cy, 9.6)], .02, g); point((0, cy, 5.2), 260, '#ffc878', .3)
    for s_ in (-1, 1): prim('cube', mb, (s_ * 4.6, 18, 3.6), size=1, scale=(.3, 46, 7.4))
    vlt = mat('vlt', '#d9b27a', .5, .35); t = np.linspace(0, math.pi, 40); V = [(2.75 * math.cos(q) * 1.02, y_, 7.05 + 2.8 * math.sin(q)) for y_ in (-4, 42) for q in t]; mesh(V, [(i, i + 1, i + 41, i + 40) for i in range(39)], vlt, smooth=True)
    prim('plane', emission('#fff0cf', 7), (0, 39.5, 5), (math.pi / 2, 0, 0), size=1, scale=(5.4, 10, 1)); fog((10, 48, 11), (0, 18, 5), .010, '#ffe0a8', .4)
    camera((0, -4.2, 2.3), (0, 14, 4.35), 24); render(k, 128, w=680, exposure=-.55)

if k == 'room':        # 2013: one lamp
    reset(); c = mat('conc', '#77746f', .84); vary(c, [(.2, '#5f5c58'), (.5, '#7d7a75'), (.8, '#918d87')], .7, 12, rough=.62); bump(c, 4.5, .30, .025, 12)
    prim('plane', c, (0, 4, 4), (math.pi / 2, 0, 0), size=1, scale=(3.4, 14, 1)); prim('plane', mat('f', '#4a4845', .28, coat=.4, coat_rough=.2), (0, 0, 0), size=1, scale=(3.4, 14, 1)); [prim('plane', c, (s_ * 1.7, 0, 5), (0, math.pi / 2, 0), size=14) for s_ in (-1, 1)]
    jn = mat('jn', '#2b2a28', 1); 
    for z in (1.9, 3.8, 5.7, 7.6): prim('plane', jn, (0, 3.995, z), (math.pi / 2, 0, 0), size=1, scale=(3.4, .014, 1))
    prim('plane', jn, (0, 3.995, 4), (math.pi / 2, 0, 0), size=1, scale=(.014, 14, 1))
    for z in (.95, 2.85, 4.75, 6.65):
        for x in (-1.28, -.42, .42, 1.28): prim('cylinder', jn, (x, 3.99, z), (math.pi / 2, 0, 0), radius=.042, depth=.03, vertices=32)
    blk = mat('blk', '#0b0b0b', .35, coat=.5); prim('cylinder', blk, (.78, 3.95, 4.95), (math.pi / 2, 0, 0), radius=.13, depth=.08, vertices=48, bevel=.01); J = Vector((-.05, 2.95, 4.62)); curve([(.78, 3.92, 4.95), (.62, 3.4, 5.02), J], .020, blk); prim('uv_sphere', blk, J, radius=.05, smooth=True)
    a = np.linspace(0, 2 * math.pi, 96, endpoint=False); pr = [(.03, .02), (.09, 0), (.12, -.05), (.13, -.12), (.17, -.20), (.34, -.62), (.345, -.63)]; V = [(r * math.cos(q), r * math.sin(q), z) for r, z in pr for q in a]; F = [(i * 96 + j, i * 96 + (j + 1) % 96, (i + 1) * 96 + (j + 1) % 96, (i + 1) * 96 + j) for i in range(len(pr) - 1) for j in range(96)]; sh = big_mesh(V, F, blk, smooth=True); s_ = sh.modifiers.new('s', 'SOLIDIFY'); s_.thickness = .012; sh.location = J; sh.rotation_euler = (0, math.radians(-9), 0)
    bu = prim('uv_sphere', emission('#ffe2b4', 40), J + Vector((-.06, 0, -.42)), radius=.085, smooth=True); bu.visible_shadow = False; spot(J + Vector((-.06, 0, -.40)), J + Vector((-.62, 0, -4)), 1500, 92, '#ffcf92', .35, .08); point(J + Vector((-.06, 0, -.42)), 16, '#ffcf92', .08); fog((3.38, 9.9, 9), (0, -.98, 4.52), .035, '#ffe6c4', .3)
    camera((0, -7.6, 2.3), (0, 4, 4.0), 40); render(k, 144, w=680, exposure=.15)

if k == 'console':     # 21 channels, seen from straight above
    reset('#ffffff', .05); pan = mat('pan', '#16171a', .42, .3); bump(pan, 200, .08, .002); sl = mat('sl', '#020202', .6); kn = mat('kn', '#0b0b0c', .30, coat=.4); al = mat('al', '#c9ccd1', .22, 1); rd = mat('rd', '#c8130c', .35, coat=.6); wh = mat('wh', '#efe9dc', .8); off = mat('off', '#1c0a08', .3); n = 21; W_ = 15.6; cw = W_ / n; X0 = -W_ / 2
    prim('cube', mat('bed', '#0a0a0b', .6), (0, 0, -.35), size=1, scale=(20, 28, .5)); lv = json.load(open(os.path.join(os.path.dirname(__file__), 'levels.json')))
    for i in range(n):
        x = X0 + (i + .5) * cw; gx = .22 * ((i >= 7) + (i >= 14)) - .22; x += gx; prim('cube', pan, (x, -.4, 0), size=1, scale=(cw - .05, 17.4, .12), bevel=.02)
        for q in range(6):
            y = 7.35 - q * .98; big = q in (0, 3); r_ = .215; an = R.uniform(-2.2, 2.2); cap = rd if (q == 3 and 14 <= i) else (al if q == 5 else kn); prim('cylinder', cap, (x, y, .20), radius=r_, depth=.34, vertices=40, bevel=.03); prim('cube', wh, (x + .12 * math.sin(an), y + .12 * math.cos(an), .375), (0, 0, -an), size=1, scale=(.030, .17, .012))
        for q in range(2): prim('cube', rd if (q == 0 and i == 6) else mat('b', '#3a3b3f', .4), (x, 1.05 - q * .42, .09), size=1, scale=(.34, .20, .12), bevel=.03)
        y0, y1 = -5.6, .1; prim('cube', sl, (x + .10, (y0 + y1) / 2, .055), size=1, scale=(.065, y1 - y0 + .3, .02)); v_ = lv[i]
        for q in range(16):
            yy = y0 + .15 + q * (y1 - y0 - .3) / 15; on = q / 15 < v_ * .96 and v_ > 0; c = '#ff2010' if q > 12 else ('#ffb648' if q > 9 else '#f4ead6'); prim('cube', emission(c, 7) if on else off, (x - .22, yy, .065), size=1, scale=(.10, .22, .03))
        fy = y0 + v_ * (y1 - y0); prim('cube', rd if i == 6 else al, (x + .10, fy, .26), size=1, scale=(.36, .74, .26), bevel=.05); prim('cube', sl if i != 6 else wh, (x + .10, fy, .392), size=1, scale=(.36, .035, .012))
    area((-10, 12, 15), (0, 0, 0), 5, 7000, '#fff2e0'); area((15, -6, 7), (0, 0, 0), 3, 2200, '#ff5a40'); area((-4, 18, 6), (0, 0, 0), 3, 2600, '#bcd0ff')
    camera((0, 0, 40), (0, 0, 0), 50, ortho=24); bpy.context.scene.camera.rotation_euler = (0, 0, 0); save_json('console', [round((X0 + (i + .5) * cw + .22 * ((i >= 7) + (i >= 14)) - .22 + 8.5) * 10, 2) for i in range(n)]); render(k, 96, exposure=.3)

if k == 'terrain':     # the cut: noise, a clearing, noise again
    reset(); nx, ny = 760, 380; x = np.linspace(-8, 8, nx); y = np.linspace(0, 9, ny); X, Y = np.meshgrid(x, y, indexing='ij'); f = Y / 9; t = (X + 8) / 16
    from scipy.ndimage import gaussian_filter
    ra = gaussian_filter(R.random((nx, ny)), (1.1, .8)); ra = (ra - ra.min()) / np.ptp(ra); tr = np.repeat(gaussian_filter(R.random((nx, 1)), (1.0, 0)), ny, 1); tr = (tr - tr.min()) / np.ptp(tr)
    harsh = (np.clip(ra - .42, 0, 1) ** 1.25 * 5.2 * (.45 + .9 * tr)) * np.exp(-f * 1.35) + .25 * np.abs(np.sin(X * 11)) * np.exp(-f * 2); 
    gos = np.zeros_like(X)
    for v_ in range(9): c = .06 + v_ * .098; w_ = .010; gos += np.exp(-((f - c - .008 * np.sin(X * 3 + v_)) / w_) ** 2) * (.95 - .08 * v_) * (.8 + .2 * np.sin(X * 1.3 + v_))
    a_, b_ = .435, .660; wd = .004; win = 1 / (1 + np.exp(-(t - a_) / wd)) * 1 / (1 + np.exp((t - b_) / wd)); Zz = harsh * (1 - win) + gos * win * .55
    V = np.stack([X, Y, Zz], -1).reshape(-1, 3); i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing='ij'); q = (i * ny + j).ravel(); F = np.stack([q, q + ny, q + ny + 1, q + 1], 1)
    m = mat('ter', '#0a0707', .22, coat=.6, coat_rough=.1); at = N(m, 'ShaderNodeAttribute'); at.attribute_name = 'Col'; L(m, at.outputs['Color'], bsdf(m).inputs['Emission Color']); bsdf(m).inputs['Emission Strength'].default_value = 3.2
    o = big_mesh(V, F, m, 'ter', True); h = Zz / 2.4; col = np.zeros((nx, ny, 4), np.float32); red = np.array(lin('#ff1d0e')); gd = np.array(lin('#ffb24a')); col[..., :3] = (np.clip(h - .16, 0, 1) ** 1.5)[..., None] * red * 1.6 * (1 - win[..., None]) + (np.clip(gos * win, 0, 1) ** 1.6)[..., None] * gd * .9; col[..., 3] = 1; ca = o.data.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', col.reshape(-1))
    prim('plane', mat('fl', '#040303', .12), (0, 4, -.01), size=90); area((-9, 12, 8), (0, 4, 0), 4, 700, '#ff8a70'); area((8, -5, 6), (0, 4, 0), 3, 200, '#ffd9c0'); fog((60, 40, 14), (0, 14, 6), .012, '#ff7a66', .2)
    camera((-4.6, -11.4, 8.4), (.25, 3.4, .2), 50); save_json('terrain', project(dict(a=(-6.4, 1.2, 1.7), b=(-3.2, .6, 2.1), cut1=(-8 + 16 * a_, 0, 0), cut1t=(-8 + 16 * a_, 9, 0), cut2=(-8 + 16 * b_, 0, 0), cut2t=(-8 + 16 * b_, 9, 0), g=(.75, 1.3, .5), c=(5.2, .8, 1.9), t0=(-8, 0, 0), t1=(8, 0, 0), f0=(8, 0, 0), f1=(8, 9, 0)))); render(k, 128, exposure=.7)

if k == 'mountain':    # the stage: mountain, round screen, one man. metres
    reset(); n = 460; g = np.linspace(-17, 17, n); X, Y = np.meshgrid(g, g, indexing='ij'); from scipy.ndimage import gaussian_filter
    def fb(s0, seed):
        q = np.random.default_rng(seed); o = np.zeros((n, n)); am = 1; s_ = s0
        for _ in range(7): z_ = gaussian_filter(q.standard_normal((n, n)), s_); z_ /= z_.std(); o += am * (1 - np.abs(z_)) ; am *= .52; s_ /= 1.9
        return o
    r_ = np.hypot(X * 1.0, Y * 1.15); an = np.arctan2(Y, X); H_ = 15.24 * np.clip(1 - (r_ / 14.8) ** .86, 0, 1) ** 1.12; rid = fb(26, 5); H_ += rid * .80 * np.clip(r_ / 6, .10, 1) * np.clip((15.6 - r_) / 5, 0, 1); H_ = np.where(r_ > 15.2, np.minimum(H_, 0), H_); H_ -= H_[n // 2 - 2:n // 2 + 2, n // 2 - 2:n // 2 + 2].mean() - 15.24
    V = np.stack([X, Y, H_], -1).reshape(-1, 3); i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij'); q = (i * n + j).ravel(); F = np.stack([q, q + n, q + n + 1, q + 1], 1); rk = mat('rock', '#1c1b1c', .8); bump(rk, 1.6, .9, .35, 12); ge = N(rk, 'ShaderNodeNewGeometry'); sp = N(rk, 'ShaderNodeSeparateXYZ'); L(rk, ge.outputs['True Normal'], sp.inputs[0]); rp = N(rk, 'ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .62; rp.color_ramp.elements[0].color = (*lin('#141314'), 1); rp.color_ramp.elements[1].position = .80; rp.color_ramp.elements[1].color = (*lin('#dfe2e6'), 1); L(rk, sp.outputs['Z'], rp.inputs[0]); L(rk, rp.outputs[0], bsdf(rk).inputs['Base Color']); big_mesh(V, F, rk, 'mt', True)
    scz = 16.2; o = prim('cylinder', emission('#f3ede4', .95), (0, 17, scz), (math.pi / 2, 0, 0), radius=9.15, depth=.3, vertices=256); prim('torus', mat('rm', '#0a0a0a', .4), (0, 16.8, scz), (math.pi / 2, 0, 0), major_radius=9.25, minor_radius=.16, major_segments=200, minor_segments=8)
    prim('plane', mat('fl', '#050505', .12, coat=1), size=300)
    def man(p, h=1.8, c='#050505'):
        m = mat('man', c, .8); x, y, z = p; prim('uv_sphere', m, (x, y, z + h * .93), radius=h * .068, smooth=True); curve([(x, y, z + h * .85), (x, y, z + h * .66), (x, y, z + h * .47)], h * .085, m, radii=[1.15, 1.05, .8]); [curve([(x + s_ * h * .045, y, z + h * .50), (x + s_ * h * .06, y, z + h * .25), (x + s_ * h * .07, y, z)], h * .045, m) for s_ in (-1, 1)]; [curve([(x + s_ * h * .11, y, z + h * .82), (x + s_ * h * .15, y, z + h * .62), (x + s_ * h * .15, y, z + h * .45)], h * .030, m) for s_ in (-1, 1)]
    man((0, -.2, 15.10)); man((13.2, -12, 0), c='#d9130c')
    ro = mat('robe', '#f3efe8', .9); ro2 = R.uniform(0, 1, 40)
    for w_ in range(34):
        a = -math.pi / 2 + R.uniform(-1.15, 1.15); rr = R.uniform(4.2, 12.8); x, y = rr * math.cos(a), rr * math.sin(a); ii, jj = int((x + 17) / 34 * (n - 1)), int((y + 17) / 34 * (n - 1)); z = H_[ii, jj]; h = 1.72; curve([(x, y, z - .1), (x, y, z + h * .45), (x, y, z + h * .76), (x, y, z + h * .82)], 1, ro, radii=[.24, .16, .125, .05]); prim('uv_sphere', ro, (x, y, z + h * .93), radius=.115, segments=16, ring_count=10, smooth=True)
    spot((-20, -24, 30), (0, 0, 8), 42000, 34, '#ffffff', .5, .6); spot((22, -14, 22), (0, 0, 9), 26000, 34, '#ff3a26', .6, .6); area((0, 30, 26), (0, 0, 16), 14, 7000, '#ffffff'); fog((90, 80, 60), (0, 10, 20), .0085, '#ffffff', .4, noise=.7, nscale=.14); fog((60, 40, 5), (0, -6, 2), .035, '#ffffff', .3, noise=.9, nscale=.25)
    camera((0, -52, 6.5), (0, 0, 12.4), 49); save_json('mountain', project(dict(peak=(0, 0, 15.24), base=(0, 0, 0), l=(-14.8, 0, 0), lt=(-14.8, 0, 15.24), sl=(-9.15, 17, scz), sr=(9.15, 17, scz), st=(0, 17, scz + 9.15), man=(0, 0, 16.9), h0=(13.2, -12, 0), h1=(13.2, -12, 1.8), robe=(-6, -8, 5)))); render(k, 144, vol=0, exposure=.35)

if k == 'map':         # the album as a ring: height = pressure, gold = tenderness
    reset(); D = [156, 188, 231, 256, 326, 234, 360, 243, 178, 229]; T_ = sum(D); r0, n = 4.1, 420; q = np.random.default_rng(777)
    from scipy.ndimage import gaussian_filter1d
    def prof(i, u):
        j = lambda a: (q.random() - .5) * a
        return [lambda: (.20 + j(.08), 1) if .42 < u < .56 else (.80 + j(.34), 0), lambda: (.84 + .14 * abs(math.sin(u * 62)) + j(.08), 0), lambda: (1.08 if q.random() < .07 else .58 + j(.3), 0), lambda: (.28 + j(.08), 1) if u >= .71 else (.52 + u * .24 + j(.18), 0), lambda: (.28 + j(.08), 1) if u < .14 else ((.60 + .12 * math.sin(u * 50) + j(.1), 1) if u >= .7 else (.52 + j(.2), 0)), lambda: (.70 + .14 * math.sin(u * 44) + j(.18), 0), lambda: (.26 + j(.08), 1) if u < .17 else (.92 + j(.26), 0), lambda: (.34 + j(.08), 1) if u >= .8 else (.42 + .08 * math.sin(u * 80) + j(.14), 0), lambda: (.48 + j(.1), 1) if u >= .86 else (.84 + j(.2), 0), lambda: (.48 + .08 * math.sin(u * 34) + j(.12), 1)][i]()
    acc = 0; V = []; F = []; mi = []; mids = {}; H0 = 3.0
    for i, d in enumerate(D):
        c = int(n * d / T_); 
        for b in range(c):
            u = (b + .5) / c; a = -math.pi / 2 - 2 * math.pi * (acc + d * (.012 + .976 * u)) / T_ + math.pi; h, g = prof(i, u); h = max(.12, h) * H0; ca, sa = math.cos(a), math.sin(a); dw = .0125; k0 = len(V)
            for rr in (r0, r0 + 2.3):
                for s_ in (-1, 1):
                    x, y = rr * ca - s_ * dw * rr * sa * .72, rr * sa + s_ * dw * rr * ca * .72; V += [(x, y, 0), (x, y, h * (1 if rr == r0 else .985))]
            F += [(k0, k0 + 2, k0 + 3, k0 + 1), (k0 + 4, k0 + 5, k0 + 7, k0 + 6), (k0 + 1, k0 + 3, k0 + 7, k0 + 5), (k0, k0 + 1, k0 + 5, k0 + 4), (k0 + 2, k0 + 6, k0 + 7, k0 + 3)]; mi += [g] * 5
        a = -math.pi / 2 - 2 * math.pi * (acc + d / 2) / T_ + math.pi; mids[str(i + 1)] = (math.cos(a) * (r0 + 3.25), math.sin(a) * (r0 + 3.25), 0); acc += d
    rd = mat('rd', '#8a0a05', .38, coat=.35, coat_rough=.2, emit=('#ff1a0a', .06)); gd = mat('gd', '#e2a13c', .22, 1, emit=('#ffae3c', .30)); big_mesh(V, F, mats=[rd, gd], midx=mi)
    prim('plane', mat('fl', '#050404', .10, coat=1, coat_rough=.04), size=200); area((-8, -9, 13), (0, 0, 0), 3, 1500, '#fff0e2'); area((10, 6, 6), (0, 0, 1), 3, 700, '#ff3a26').visible_glossy = False; area((0, 12, 9), (0, 0, 1), 5, 700, '#ffc890').visible_glossy = False; point((0, 0, 1.2), 210, '#ffd0a0', .8).visible_glossy = False
    camera((0, -21, 21.5), (0, -.35, .6), 47); mids['c'] = (0, 0, 0); save_json('map', project(mids)); render(k, 128, exposure=.35)
