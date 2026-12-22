"""Track still lifes 6-10. usage: s_tracks2.py <t6|t6b|t7|t7b|t8|t8b|t9|t9b|t10|t10b> [--final]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
k = sys.argv[1]; R = np.random.default_rng(29)

# ============================================================= 06 I'M IN IT — a corridor of red frames with no windows
if k in ('t6', 't6b'):
    reset(); wall = mat('wall', '#1a0302', .32, coat=.5, coat_rough=.12); bump(wall, 3, .06, .02); floor = mat('fl', '#0a0101', .06, coat=1, coat_rough=.03); bump(floor, 1.6, .05, .02, 4)
    neon = emission('#ff1509', 7.5); n = 26; dz = 1.75
    for i in range(n):
        y = i * dz; rot = math.radians(i * 2.6); s = 1.0; w, h = 1.72 * s, 2.45 * s; E = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(E)
        for sx in (-1, 1): o = prim('cube', neon, (sx * w, 0, 0), size=1, scale=(.045, .045, 2 * h)); o.parent = E
        for sz in (-1, 1): o = prim('cube', neon, (0, 0, sz * h), size=1, scale=(2 * w + .045, .045, .045)); o.parent = E
        for sx in (-1, 1): o = prim('cube', wall, (sx * (w + .50), .15, 0), size=1, scale=(.86, dz * .72, 2 * h + 1.9), bevel=.02); o.parent = E
        for sz in (-1, 1): o = prim('cube', wall, (0, .15, sz * (h + .50)), size=1, scale=(2 * w + 1.9, dz * .72, .86), bevel=.02); o.parent = E
        E.location = (.06 * i * math.sin(i * .25), y, 0); E.rotation_euler = (0, rot, 0)
    prim('plane', emission('#ff5a3c', 14), (0, n * dz + .6, 0), (math.pi / 2, 0, 0), size=9)
    fog((14, n * dz + 8, 12), (0, n * dz / 2 - 2, 0), .030, '#ff6a55', .5)
    if k == 't6': camera((0, -4.6, -.3), (.1, 14, .1), 27)
    else: camera((-1.0, 2.2, -1.5), (1.25, 8.4, 1.2), 24, roll=24)
    render(k, 160, vol=0, exposure=-.1)

# ============================================================= 07 BLOOD ON THE LEAVES — a bare tree, black water, crimson leaves
if k in ('t7', 't7b'):
    reset(); bark = mat('bark', '#0d0a09', .85); bump(bark, 9, .8, .05, 12, stretch=(1, 1, .25))
    fg_start(); segs = []
    def grow(p, d, l, r, depth):
        pts = [p]; rad = [r]; q = p.copy(); dd = d.copy(); m = 7
        for i in range(m):
            dd = (dd + Vector(R.normal(0, .115 + .02 * (9 - depth), 3)) + Vector((0, 0, .035 if depth > 5 else -.012))).normalized(); q = q + dd * l / m; pts.append(q.copy()); rad.append(r * (1 - .36 * (i + 1) / m))
        segs.append((pts, rad))
        if depth == 0 or r < .004: return
        kids = 2 if R.random() < .74 else 3
        for c in range(kids):
            ax = Vector(R.normal(0, 1, 3)).normalized(); an = R.uniform(.28, .78) * (1 if c else .55); nd = dd.copy(); nd.rotate(Matrix.Rotation(an, 3, dd.cross(ax).normalized())); grow(pts[-1].copy(), nd, l * R.uniform(.70, .88), rad[-1] * (.80 if c == 0 else R.uniform(.50, .68)), depth - 1)
        if depth < 8 and R.random() < .6:
            i = int(R.integers(2, m)); ax = Vector(R.normal(0, 1, 3)).normalized(); nd = dd.copy(); nd.rotate(Matrix.Rotation(R.uniform(.6, 1.1), 3, dd.cross(ax).normalized())); grow(pts[i].copy(), nd, l * .55, rad[i] * .42, max(0, depth - 3))
    grow(Vector((.25, 0, -.1)), Vector((-.03, 0, 1)).normalized(), 2.3, .27, 9)
    cu = bpy.data.curves.new('tree', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 3; cu.materials.append(bark)
    for pts, rad in segs:
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for i, (p, r_) in enumerate(zip(pts, rad)): sp.points[i].co = (*p, 1); sp.points[i].radius = max(r_, .0045)
        sp.use_smooth = True
    bpy.context.collection.objects.link(bpy.data.objects.new('tree', cu))
    for a in np.linspace(0, 6.28, 9)[:-1]:   # roots
        a += R.uniform(-.2, .2); curve([(.25, 0, .42), (.25 + .30 * math.cos(a), .30 * math.sin(a), .10), (.25 + .75 * math.cos(a + .2), .75 * math.sin(a + .2), -.03), (.25 + 1.2 * math.cos(a), 1.2 * math.sin(a), -.16)], 1, bark, radii=[.20, .12, .07, .03], bezier=True)
    fg_end(); water = mat('water', '#030303', .035, spec=1, coat=1, coat_rough=.01); bump(water, 1.1, .035, .05, 3, stretch=(1, 2.4, 1)); prim('plane', water, (0, 10, 0), size=120)
    # leaves: curved pointed blade
    lv = []; lf = []; U = np.linspace(-1, 1, 9); W_ = np.linspace(-1, 1, 5)
    for a in U:
        for b in W_: lv.append((b * .36 * (1 - a * a) ** .75 * (1 - .25 * a), a, .16 * a * a + .22 * abs(b) ** 1.4 * (1 - a * a) + .05 * math.sin(a * 5)))
    for i in range(8):
        for j in range(4): lf.append((i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j))
    ms = [mat('l1', '#8e0a10', .42, coat=.25, coat_rough=.2), mat('l2', '#5a060a', .5), mat('l3', '#c1141a', .38, coat=.3, coat_rough=.2)]
    rr = np.abs(R.normal(0, 1, 2600)) ** .9 * 4.2; aa = R.uniform(0, 6.283, 2600); P = np.stack([.25 + rr * np.cos(aa), rr * np.sin(aa) * 1.5 - .6, np.full(2600, .012)], 1); P = P[(P[:, 1] > -8.5) & (P[:, 1] < 22)]
    nn = np.array([0, 0, 1.]) + R.normal(0, .16, P.shape); scatter(lv, lf, P, frames(nn, R.uniform(0, 6.28, len(P))), R.uniform(.055, .115, len(P)), mats=ms, midx=R.choice(3, len(P), p=[.5, .25, .25]), smooth=True)
    # a few still in the air and on the branches
    Q = np.stack([R.uniform(-3.4, 3.6, 70), R.uniform(-2.5, 2.5, 70), R.uniform(.3, 8.5, 70)], 1); scatter(lv, lf, Q, frames(R.normal(0, 1, Q.shape), R.uniform(0, 6, 70)), R.uniform(.05, .095, 70), mats=ms, midx=R.choice(3, 70), smooth=True)
    tips = np.array([p[-1] for p, r_ in segs if r_[-1] < .02]); tips = tips[R.choice(len(tips), min(150, len(tips)), replace=False)]; scatter(lv, lf, tips - np.array([0, 0, .06]), frames(np.stack([R.normal(0, 1, len(tips)), R.normal(0, 1, len(tips)), R.normal(0, .3, len(tips))], 1), R.uniform(0, 6, len(tips))), R.uniform(.05, .09, len(tips)), mats=ms, midx=R.choice(3, len(tips)), smooth=True)
    fog((80, 60, 30), (0, 32, 12), .040, '#e9e4dc', .2, noise=.5, nscale=.12); fog((60, 24, 3.0), (0, 6, 1.4), .035, '#d9cfc6', .2, noise=.8, nscale=.35)
    bl = area((-3, 26, 9), (0, 0, 4), 13, 12500, '#f2e9dc'); bl.visible_glossy = False; area((-6, -7, 6), (0, 0, .5), 3, 420, '#ffd9cc'); area((5, -6, 2.5), (0, 0, 0), 3, 240, '#ff8a78')
    if k == 't7': camera((0, -14.5, 1.55), (0, 0, 4.55), 38)
    else: camera((-.5, -7.6, 2.0), (.15, -3.2, .15), 50, fstop=.42, focus=(0, -4.2, 0))
    render(k, 144, vol=0, exposure=.0)

# ============================================================= 08 GUILT TRIP — a road, lamps, two lights going away
if k in ('t8', 't8b'):
    reset('#4a6a9a', .035); asph = mat('asph', '#0b0e13', .30, coat=.8, coat_rough=.16); bump(asph, 160, .25, .004, 4); t = vary(asph, [(.40, .05), (.60, .42)], .7, 6, socket='Roughness', stretch=(1, .25, 1)); prim('plane', asph, (0, 100, 0), size=1, scale=(8.4, 260, 1))
    gr = mat('grass', '#0a1012', .95); bump(gr, 6, 1, .2); prim('plane', gr, (0, 100, -.06), size=260); wl = mat('line', '#c9d2de', .55); steel = mat('st', '#59636f', .38, .9)
    for i in range(60): prim('plane', wl, (0, -6 + i * 4.2, .004), size=1, scale=(.13, 2.1, 1))
    for sx in (-1, 1): prim('plane', wl, (sx * 3.8, 100, .004), size=1, scale=(.11, 260, 1))
    for i in range(16):      # lamps on the right
        y = 5 + i * 13.5; curve([(5.1, y, 0), (5.1, y, 6.3), (4.9, y, 6.95), (4.3, y, 7.25), (3.0, y, 7.35)], .065, steel, bezier=False); prim('cube', steel, (2.9, y, 7.33), size=1, scale=(.85, .26, .10), bevel=.03); prim('plane', emission('#cfe2ff', 120), (2.9, y, 7.27), size=1, scale=(.62, .17, 1)).rotation_euler = (math.pi, 0, 0)
        spot((2.9, y, 7.2), (2.2, y, 0), 2600 if i else 1500, 118, '#bcd6ff', .6, .15)
    for i in range(34):      # guard rail on the left
        y = -4 + i * 4; prim('cube', steel, (-4.75, y, .38), size=1, scale=(.09, .14, .76))
    prof = [(-.0, .50), (.06, .56), (.0, .63), (.06, .70), (.0, .77)]; V = [(-4.70 + a, y, b) for y in (-10, 220) for a, b in prof]; mesh(V, [(i, i + 1, i + 6, i + 5) for i in range(4)], steel, smooth=True)
    for x in (-1.75, -.55): prim('cube', emission('#ff130a', 420), (x - .5 + .0, 46, .86), size=1, scale=(.30, .04, .11)); point((x - .5, 45.6, .86), 420, '#ff1a0e', .1)
    prim('cube', mat('car', '#07090c', .25, coat=1), (-1.65, 48.2, .80), size=1, scale=(1.75, 4, .72), bevel=.16); prim('cube', mat('car2', '#07090c', .2, coat=1), (-1.65, 48.4, 1.32), size=1, scale=(1.42, 2.1, .52), bevel=.2)
    fog((90, 240, 26), (0, 108, 12), .017, '#a9c4ea', .45, noise=.45, nscale=.09)
    if k == 't8': camera((-.55, -8.5, 1.45), (-.1, 40, 4.6), 30)
    else: camera((-2.4, 20, .35), (-1.7, 46, 1.25), 74, fstop=.5, focus=(-1.7, 46, .9))
    render(k, 144, vol=0, exposure=.45)

# ============================================================= 09 SEND IT UP — velvet rope before a closed door
if k in ('t9', 't9b'):
    reset(); brass = mat('brass', '#d9a441', .14, 1); black = mat('door', '#060505', .30, coat=.6, coat_rough=.15); fl = mat('floor', '#0a0404', .10, coat=1, coat_rough=.06); bump(fl, 2.2, .07, .01, 6); vary(fl, [(.38, .03), (.66, .30)], 1.1, 6, socket='Roughness')
    prim('plane', fl, size=60); w_ = mat('w', '#160505', .55); bump(w_, 5, .2, .02, 10)
    for sx in (-1, 1): prim('cube', w_, (sx * 3.3, 3.2, 3.5), size=1, scale=(4.0, .4, 7))
    prim('cube', w_, (0, 3.2, 5.95), size=1, scale=(2.7, .4, 3.0)); 
    for sx in (-1, 1):
        prim('cube', black, (sx * .645, 3.18, 2.2), size=1, scale=(1.27, .12, 4.4), bevel=.02)
        for c in range(2):
            for q in range(7): prim('uv_sphere', brass, (sx * (.20 + c * .86), 3.10, .55 + q * .58), radius=.034, segments=20, ring_count=10, smooth=True)
        curve([(sx * .13, 3.02, 1.75), (sx * .13, 2.90, 1.75), (sx * .13, 2.90, 2.55), (sx * .13, 3.02, 2.55)], .028, brass)
    from mathutils.noise import noise as nz
    velvet = mat('velvet', '#8d060c', .85, sheen=1, sheen_rough=.32, sheen_tint='#ff6a5a'); bump(velvet, 90, .22, .006, 6)
    def post(x, y):
        a = np.linspace(0, 2 * math.pi, 64, endpoint=False); prof = [(.36, 0), (.36, .035), (.345, .055), (.12, .085), (.055, .14), (.048, .20), (.048, 1.86), (.075, 1.90), (.080, 1.96), (.05, 2.0), (.05, 2.03), (.10, 2.07), (.118, 2.13), (.10, 2.20), (.05, 2.24), (.004, 2.25)]
        V = [(x + r * math.cos(q), y + r * math.sin(q), z) for r, z in prof for q in a]; F = [(i * 64 + j, i * 64 + (j + 1) % 64, (i + 1) * 64 + (j + 1) % 64, (i + 1) * 64 + j) for i in range(len(prof) - 1) for j in range(64)]; big_mesh(V, F, brass, smooth=True)
    xs = [(-1.72, .0), (1.72, .0)]; [post(*p) for p in xs]
    def rope(a, b, sag):
        t = np.linspace(0, 1, 90); c = 2.6; y = (np.cosh((t - .5) * 2 * c) - math.cosh(c)) / (math.cosh(c) - 1) * sag; P = np.array(a)[None] * (1 - t)[:, None] + np.array(b)[None] * t[:, None]; P[:, 2] += y
        r_ = .068 * (1 - .18 * np.exp(-((t - 0) / .03) ** 2) - .18 * np.exp(-((1 - t) / .03) ** 2)); curve(P, 1, velvet, res=12, radii=r_)
        for e_, s_ in ((0, 1), (89, -1)):
            d = Vector(P[e_ + s_] - P[e_]).normalized(); c_ = prim('cylinder', brass, Vector(P[e_]) + d * .07, radius=.078, depth=.16, vertices=40, bevel=.014); c_.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    rope((-1.66, 0, 1.93), (1.66, 0, 1.93), .92)
    for sx in (-1, 1): post(sx * 3.7, .9); rope((sx * 1.78, .03, 1.93), (sx * 3.64, .87, 1.93), .62)
    dome = mat('dome', '#ff2a1a', .03, trans=1, ior=1.4, emit=('#ff1206', 2.2)); by = 4.82; prim('cylinder', mat('bb', '#0c0c0c', .3, .6), (0, 2.88, by - .02), radius=.27, depth=.16, vertices=64, bevel=.02); prim('uv_sphere', dome, (0, 2.88, by + .05), radius=.225, scale=(1, 1, 1.25), segments=48, ring_count=24, smooth=True); point((0, 2.70, by + .16), 120, '#ff1206', .06)
    spot((0, 2.80, by + .18), (-7, -2.5, 3.3), 26000, 22, '#ff1a0c', .35, .05); spot((0, 2.80, by + .18), (8, -1.5, 6.9), 26000, 22, '#ff1a0c', .35, .05)
    area((0, 1.0, 9), (0, 2.6, 0), 1.0, 520, '#ff1405'); area((-4.5, -5, 4.5), (0, 0, 1), 1.4, 620, '#ff2a12'); area((4.5, -4.5, 3), (0, 0, 1), 1.0, 420, '#ff9c70')
    fog((16, 12, 10), (0, -.5, 4.9), .034, '#ff9a88', .4, noise=.5, nscale=.6)
    if k == 't9': camera((0, -9.6, 1.5), (0, 0, 2.55), 47)
    else: camera((-.35, -3.9, 2.35), (-1.42, .05, 1.72), 52, fstop=.14, focus=(-1.66, -.05, 1.95))
    render(k, 160, vol=0, exposure=-.15)

# ============================================================= 10 BOUND 2 — two rings, a window of light
if k in ('t10', 't10b'):
    reset('#f3d2b4', .16); pl = mat('plaster', '#ecd3ba', .92); bump(pl, 2.2, .22, .04, 12); vary(pl, [(.3, '#e2c3a5'), (.7, '#f1dcc6')], .7, 8); tbl = mat('tbl', '#e9cdb0', .55); bump(tbl, 6, .10, .01, 10)
    prim('plane', pl, (0, 3.2, 0), (math.pi / 2, 0, 0), size=40); prim('cube', tbl, (0, .4, -1), size=1, scale=(30, 6.0, 2), bevel=.05)
    gold = mat('gold', '#f3b95a', .10, 1); bump(gold, 55, .02, .002)
    def band(loc, rot, r=.74, w=.135, th=.085):
        a = np.linspace(0, 2 * math.pi, 200, endpoint=False); q = np.linspace(0, 2 * math.pi, 36, endpoint=False); V = []; 
        for b in a:
            for c in q:
                x = np.sign(math.cos(c)) * abs(math.cos(c)) ** .55 * w; z = np.sign(math.sin(c)) * abs(math.sin(c)) ** .9 * th; V.append(((r + z) * math.cos(b), x, (r + z) * math.sin(b)))
        F = [(i * 36 + j, i * 36 + (j + 1) % 36, ((i + 1) % 200) * 36 + (j + 1) % 36, ((i + 1) % 200) * 36 + j) for i in range(200) for j in range(36)]; o = big_mesh(V, F, gold, smooth=True); o.location = loc; o.rotation_euler = [math.radians(v) for v in rot]; return o
    fg_start(); band((-.40, -.55, .82), (0, 0, 24)); band((.46, -.62, .60), (47, 14, -38)); fg_end()
    d = Vector((-.80, -.86, .74)).normalized(); s0 = sun((0, 0, 0), 9.0, '#ffb271', .30); s0.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    # arched window with a cross, as a gobo between sun and wall (aim at the wall above the rings)
    aim = Vector((.55, 3.2, 3.35)); c0 = aim + d * 14; fr = d.to_track_quat('Z', 'Y').to_matrix(); blk = mat('blk', '#000000', 1); ww, hb = 1.55, 1.9; N_ = 40
    ar = [(ww * math.cos(t), hb + ww * math.sin(t)) for t in np.linspace(0, math.pi, N_)]; hole = [(ww, -hb)] + ar + [(-ww, -hb)]; big = [(30, -30), (30, 30), (-30, 30), (-30, -30)]
    pj = lambda x, y: c0 + fr @ Vector((x, y, 0)); V = [pj(x, y) for x, y in hole]; m_ = len(V); out_ = []
    for x, y in hole: s_ = 30 / max(abs(x), abs(y), .01); out_.append((x * s_, y * s_))
    V += [pj(x, y) for x, y in out_]; g = mesh(V, [(i, i + 1, i + 1 + m_, i + m_) for i in range(m_ - 1)] + [(m_ - 1, 0, m_, 2 * m_ - 1)], blk); g.visible_camera = False
    # lower band already reaches the table through the same window
    for (x, y, a_, b_) in ((0, .8, .15, 7), (0, .55, 7, .15), (0, -.75, 7, .08)):
        o = prim('cube', blk, size=1); o.matrix_world = Matrix.Translation(c0 + fr @ Vector((x, y, .05))) @ fr.to_4x4() @ Matrix.Diagonal((a_, b_, .02, 1)); o.visible_camera = False
    d2 = sun((0, 0, 0), 5.0, '#ffb980', .5); d2.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); d2.data.energy = 0
    spot((-6.5, -7.0, 6.8), (-.1, -.6, .5), 2100, 11, '#ffbe84', .25, .10); area((5, -5, 4), (0, 0, .5), 4, 90, '#ffd8c4')
    if k == 't10': camera((.05, -10.8, 2.05), (.05, 0, 2.15), 53)
    else: camera((-.3, -4.6, 1.75), (.05, -.55, .70), 56, fstop=.16, focus=(.0, -1.0, .75))
    render(k, 128, exposure=.4)
