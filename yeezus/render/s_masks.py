"""Chapter portraits: one head, five states. usage: s_masks.py <1..5> [--final]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *; from head import head, surface_points
i = int(sys.argv[1][0]); R = np.random.default_rng(40 + i)

def gem():
    v = []; f = []
    v += [(.55 * math.cos(a), .55 * math.sin(a), .42) for a in np.arange(8) * math.pi / 4]
    v += [(1.0 * math.cos(a), 1.0 * math.sin(a), .10) for a in (np.arange(8) + .5) * math.pi / 4]
    v += [(1.02 * math.cos(a), 1.02 * math.sin(a), -.25) for a in (np.arange(8) + .5) * math.pi / 4] + [(0, 0, .42)]
    for k in range(8):
        n = (k + 1) % 8
        f += [(16 + 8, k, n), (k, 8 + k, n), (n, 8 + k, 8 + n), (8 + k, 16 + k, 16 + n), (8 + k, 16 + n, 8 + n)]
    return np.array(v), np.array(f)

def cube(h=.35, b=.12):
    s = 1; t = 1 - b
    v = [(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0), (-s, -s, h - b), (s, -s, h - b), (s, s, h - b), (-s, s, h - b), (-t, -t, h), (t, -t, h), (t, t, h), (-t, t, h)]
    q = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (5, 6, 10, 9), (6, 7, 11, 10), (7, 4, 8, 11), (8, 9, 10, 11)]
    return np.array(v), np.array(q)

def stud():
    rings = [(1.0, 0), (.97, .16), (.82, .42), (.56, .68), (.28, .84), (.03, .90)]; f = []
    v = [(r * math.cos(a), r * math.sin(a), z) for r, z in rings for a in np.arange(20) * math.pi / 10]
    for k in range(len(rings) - 1):
        for a in range(20): f.append((k * 20 + a, k * 20 + (a + 1) % 20, (k + 1) * 20 + (a + 1) % 20, (k + 1) * 20 + a))
    return np.array(v), np.array(f)

def tiles_on(v, f, step, m_list, prob=1, size=.46, zmin=-1.3, jitter=.04, h=.3, probs=None, slabs=True):
    """rows of square tiles following horizontal bands of the head"""
    P, NN = [], []
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; cen = (a + b + c) / 3; nr = np.cross(b - a, c - a); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
    from scipy.spatial import cKDTree
    for z0 in np.arange(zmin, v[:, 2].max(), step):
        from skimage import measure
        sel = np.abs(cen[:, 2] - z0) < step * .5
        if sel.sum() < 10: continue
        pts = cen[sel]; n = nr[sel]; cx, cy = 0, pts[:, 1].mean(); ang = np.arctan2(pts[:, 1] - cy, pts[:, 0] - cx); o = np.argsort(ang); pts, n, ang = pts[o], n[o], ang[o]
        # resample outer contour by arc length
        bins = np.linspace(-math.pi, math.pi, 361); idx = np.digitize(ang, bins); q = []; nn = []
        for k in range(1, 361):
            m = idx == k
            if m.any(): q.append(np.median(pts[m], 0)); nn.append(n[m].mean(0))
        q = np.array(q); nn = np.array(nn); seg = np.linalg.norm(np.diff(q, axis=0, append=q[:1]), axis=1); s = np.concatenate([[0], np.cumsum(seg)]); cnt = max(3, int(s[-1] / step))
        off = R.random() * step
        for t in (np.arange(cnt) + .5) * s[-1] / cnt:
            t = (t + off) % s[-1]; k = min(np.searchsorted(s, t) - 1, len(q) - 1); P.append(q[k]); NN.append(nn[k])
    P, NN = np.array(P), np.array(NN); NN /= np.linalg.norm(NN, axis=1, keepdims=True); keep = R.random(len(P)) < prob; P, NN = P[keep], NN[keep]
    F = frames(NN + R.normal(0, jitter, NN.shape)); tv, tf = cube(h); mi = R.choice(len(m_list), len(P), p=probs)
    return scatter(tv, tf, P, F, step * size, mats=m_list, midx=mi)

bgcol = {1: '#0b0908', 2: '#c9c9c6', 3: '#2a0503', 4: '#0a1a33', 5: '#dba987'}[i]
reset({2: '#c9c9c6', 5: '#e9c9b4'}.get(i, '#000000'), {2: .55, 5: .35}.get(i, 0))
res = .022 if not PREVIEW else .032
fg_start()
black = mat('fabric', '#080808', .75, sheen=.35, sheen_rough=.4); bump(black, 60, .15, .01)

if i == 1:      # bejewelled
    v, f, n = head(res, cover=.35, grow=.02); base = mat('base', '#1a0d07', .5); big_mesh(v, f, base, smooth=True)
    cols = [('#d9b25c', .30), ('#f4ecd8', .30), ('#b3160f', .16), ('#5c2a12', .14), ('#1c1512', .10)]
    ms = [mat(f'g{k}', c, .14, 1, coat=1, coat_rough=.03) for k, (c, _) in enumerate(cols)]; tv, tf = gem()
    for sp, sc_, sd in ((.088, .043, 1),):
        p, nn = surface_points(v, f, sp, sd, zmin=-1.62); F = frames(nn, R.random(len(p)) * 6.28)
        # colour follows a painted pattern: a red band across the eyes, gold cheeks
        z = p[:, 2]; w = np.array([c[1] for c in cols]); mi = R.choice(len(ms), len(p), p=w / w.sum())
        band = (np.abs(z - .06 + .1 * np.abs(p[:, 0])) < .15) & (p[:, 1] < .1); mi[band] = np.where(R.random(band.sum()) < .82, 2, 4)
        brow = (np.abs(z - .30) < .05) & (p[:, 1] < 0); mi[brow] = 1
        scatter(tv, tf, p + nn * .004, F, sc_ * np.where(R.random(len(p)) < .16, R.uniform(1.25, 1.5, len(p)), R.uniform(.72, 1.05, len(p))), mats=ms, midx=mi)
        p2, n2 = surface_points(v, f, .036, 5, zmin=-1.62); from scipy.spatial import cKDTree
        dd, _ = cKDTree(p).query(p2); q = dd > .050; scatter(tv, tf, p2[q], frames(n2[q]), .021, mats=ms, midx=R.choice([0, 1], q.sum()))
    for q in range(46):   # a room full of small lights for the stones to reflect
        a = R.uniform(0, 6.28); h_ = R.uniform(-4, 6); warm = math.cos(a) < .35
        o_ = prim('plane', emission(R.choice(['#fff2dc', '#ffd9a0', '#ffffff']) if warm else R.choice(['#ff3a22', '#ff6a4a', '#ffd0b8']), float(R.uniform(3, 14))), (6.5 * math.cos(a), 6.5 * math.sin(a) - 2, h_), size=float(R.uniform(.5, 1.7))); look(o_, (0, 0, 0)); o_.rotation_euler.rotate_axis('X', math.pi); o_.visible_camera = False; o_.visible_diffuse = False
    area((-3.6, -4.2, 3.2), (0, 0, -.1), 2.4, 620, '#fff1dc'); area((4.2, -.4, 1.0), (0, 0, -.2), 1.4, 520, '#ff2415'); area((0, -5, -4), (0, 0, -.4), 2, 60, '#ffb070')
    area((-3.5, 3.2, 2.5), (0, 0, 0), 1.6, 260, '#ffffff')
if i == 2:      # studs on black, against pale stone
    v, f, n = head(res, cover=.5, grow=.015); lea = mat('leather', '#050505', .38, coat=.25, coat_rough=.25); bump(lea, 90, .12, .008); big_mesh(v, f, lea, smooth=True)
    chrome = mat('chrome', '#e9ebee', .09, 1); tv, tf = stud()
    p, nn = surface_points(v, f, .122, 3, zmin=-1.55); scatter(tv, tf, p, frames(nn), .046, chrome, smooth=True)
    area((-4, -3.5, 4), (0, 0, 0), 2.6, 520, '#ffffff'); area((4.5, -1.5, 1), (0, 0, 0), 1.2, 300, '#dfe9ff'); area((0, 4.5, 2), (0, 9, 0), 6, 500, '#ffffff')
if i == 3:      # white tiles on black, lava light from below
    v, f, n = head(res, cover=.55, grow=.01); big_mesh(v, f, black, smooth=True)
    wh = mat('tile', '#f3efe6', .16, coat=.6, coat_rough=.04); wh2 = mat('tile2', '#dcd5c8', .3); 
    tiles_on(v, f, .118, [wh, wh2], prob=.86, size=.42, zmin=-1.5, probs=[.8, .2])
    area((-1.2, -3.6, -4.2), (0, 0, -.3), 1.8, 170, '#ff4a12'); area((3.8, .8, 1.6), (0, 0, 0), 1.5, 330, '#ff1c0a'); area((-3.8, -4.0, 3.0), (0, 0, 0), 1.0, 300, '#fff0e0')
    fg_end(); fog((14, 6, 12), (0, 4.2, 0), .03, '#ff5a30')
    area((0, 6, -4), (0, 6, 2), 5, 300, '#c01005')
if i == 4:      # mirror
    v, f, n = head(res, cover=.55, grow=.01); big_mesh(v, f, mat('b', '#0a0e14', .4), smooth=True)
    mir = [mat('mir', '#f2f6ff', .025, 1), mat('mir2', '#c9d8f5', .06, 1), mat('mir3', '#8fa6cf', .08, 1)]
    tiles_on(v, f, .086, mir, prob=.995, size=.47, zmin=-1.55, jitter=.045, h=.16, probs=[.62, .28, .10])
    area((-4, -4, 3.5), (0, 0, 0), 1.0, 300, '#ffffff'); area((4.4, -1.2, .4), (0, 0, 0), .9, 420, '#3f7bff'); area((3, 3.4, 3), (0, 0, 0), 1.6, 420, '#8fc0ff'); area((-3, -6, -2), (0, 0, 0), 1, 90, '#ff7a5a')
    fg_end()
    for q in range(34):   # bright cards that the mirrors can catch
        a = R.uniform(0, 6.28); o_ = prim('plane', emission(R.choice(['#ffffff', '#cfe0ff', '#7fa8ff', '#ffd9cc'], p=[.3, .3, .3, .1]), float(R.uniform(1.5, 7))), (6.4 * math.cos(a), 6.4 * math.sin(a) - 2.4, R.uniform(-4, 6)), size=float(R.uniform(.7, 2.1))); look(o_, (0, 0, 0)); o_.rotation_euler.rotate_axis('X', math.pi); o_.visible_camera = False; o_.visible_diffuse = False
    for k in range(26):   # soft reflections of the dark room
        a = R.uniform(0, 6.28); h = R.uniform(-3, 5); prim('plane', emission(R.choice(['#dfe9ff', '#6f9dff', '#ffffff', '#ffb29c']), float(R.uniform(1, 9))), (7 * math.cos(a), 7 * math.sin(a) - 3, h), size=float(R.uniform(.2, .9))).rotation_euler = (R.uniform(0, 3), R.uniform(0, 3), 0); bpy.context.object.visible_camera = False
    wall = mat('wall', '#0d2145', .8); prim('plane', wall, (0, 5.5, 0), (math.pi / 2, 0, 0), size=40)
    dv = []; df = []
    for k in range(900):  # thrown light spots
        x, z = R.uniform(-5, 5), R.uniform(-5, 5); s = R.uniform(.012, .042) * (1 + abs(x) * .12); c = len(dv); sh = x * .25 * s
        dv += [(x - s, 5.45, z - s - sh), (x + s, 5.45, z - s + sh), (x + s, 5.45, z + s + sh), (x - s, 5.45, z + s - sh)]; df.append((c, c + 1, c + 2, c + 3))
    big_mesh(dv, df, emission('#bcd4ff', 1.6))
    spot((0, -3, 6), (0, 5.5, 0), 900, 70, '#2c5cc4', 1)
if i == 5:      # bare plaster, late sun through a window, one tear
    v, f, n = head(res); pl = mat('plaster', '#efe6da', .75, sss=.08, sss_scale=.05); bump(pl, 34, .12, .012); big_mesh(v, f, pl, smooth=True)
    d = Vector((-.72, -.62, .50)).normalized(); s0 = sun((0, 0, 0), 7.5, '#ffb676', .35); s0.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    # window gobo: opaque frame with a cross, perpendicular to the sun
    c0 = d * 9 + Vector((0, 0, -.35)); fr = d.to_track_quat('Z', 'Y').to_matrix(); blk = mat('blk', '#000000', 1)
    def bar(x, y, w, h):
        o = prim('cube', blk, size=1); o.matrix_world = Matrix.Translation(c0 + fr @ Vector((x, y, 0))) @ fr.to_4x4() @ Matrix.Diagonal((w, h, .02, 1)); o.visible_camera = False
    Wd, Ht = 2.6, 3.3
    for q in ((-20 - Wd / 2, 0, 40, 80), (20 + Wd / 2, 0, 40, 80), (0, 20 + Ht / 2, 80, 40), (0, -20 - Ht / 2, 80, 40), (.12, 0, .13, 9), (0, .42, 9, .13)): bar(*q)
    area((3.5, -5, 2.5), (0, 0, -.4), 4, 150, '#e8c6b6'); area((2.5, -1.5, 4.5), (1.5, 2.6, .5), 4, 190, '#ffc9a0'); area((-5, -3, -1), (0, 0, -.5), 3, 40, '#ffcfae')
    wt = mat('tear', '#fff7ee', .02, spec=1, coat=1, coat_rough=0); bsdf(wt).inputs['Alpha'].default_value = .55
    vv = v[(np.abs(v[:, 0] + .30) < .06) & (v[:, 1] < -.4)]; path = []
    for z in np.linspace(-.03, -.30, 18):
        q = vv[np.argmin(np.abs(vv[:, 2] - z) + 3 * np.abs(vv[:, 0] + .30))]; path.append((-.30, q[1] - .002, z))
    curve(path, .011, wt); prim('uv_sphere', wt, (-.30, path[-1][1] - .008, path[-1][2] - .01), scale=(.030, .022, .044), smooth=True, radius=1, segments=32, ring_count=20)

if i != 4 and i != 3: fg_end()
if i == 2: prim('plane', mat('wall', '#cfcfcb', .9), (0, 6, 0), (math.pi / 2, 0, 0), size=40)
if i == 5: prim('plane', mat('wall', '#efc3a0', .95), (0, 2.6, 0), (math.pi / 2, 0, 0), size=40)
cams = {1: ((.0, -12.5, -.05), (0, 0, -.62)), 2: ((-6.4, -10.8, .2), (0, 0, -.62)), 3: ((3.2, -12.0, -1.3), (0, 0, -.62)), 4: ((5.6, -11.2, .5), (0, 0, -.62)), 5: ((-4.4, -11.7, .1), (0, 0, -.62))}
close = sys.argv[1].endswith('b')   # 5b: the tear, from very near
if close: camera((-2.9, -7.0, .02), (-.12, -.5, .06), 175, fstop=5.6, focus=(-.30, -.86, -.15))
else: camera(*cams[i], 95, fstop=2.2 if i in (1, 4) else 4, focus=(0, -.8, -.1))
render(f'm{i}b' if close else f'm{i}', 160, vol=1 if i == 3 else 0, exposure={1: .1, 2: .2, 3: .3, 4: .1, 5: 0}[i])
