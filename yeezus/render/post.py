"""PNG renders -> graded JPEGs for the layout, plus vector clip paths traced from foreground masks.
   usage: post.py [names...]   (falls back to low-res previews from $PV/pv when a final is missing)"""
import sys, os, json, glob, numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); R = os.path.join(ROOT, 'assets', 'r'); P = os.path.join(ROOT, 'assets', 'p'); PV = os.path.join(os.environ.get('PV', '/tmp'), 'pv'); os.makedirs(P, exist_ok=True)
def box(a, r):
    for ax in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[ax] = (r + 1, r); c = np.cumsum(np.pad(a, pad, mode='edge'), axis=ax, dtype=np.float64); n = a.shape[ax]
        a = ((np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, np.arange(n), ax)) / (2 * r + 1)).astype(np.float32)
    return a
def blur(a, r):
    for _ in range(3): a = box(a, max(1, int(r)))
    return a
#         contrast, saturation, halation, grain, deepen reds
G = dict(cover=(1.10, 1.06, .05, .012, 1), exploded=(1.10, 1.05, .05, .012, 1), back=(1.08, 1.05, .04, .012, 1), open=(1.08, 1.0, .10, .016, 1), cables=(1.08, 1.05, .16, .020, .5), hall=(1.05, 1.02, .20, .016, 0), room=(1.04, .96, .14, .020, 0),
         t1=(1.10, 1.05, .22, .020, .4), t2=(1.10, .9, .05, .016, 0), t7=(1.08, 1.12, .06, .018, .6), t3=(1.06, 1.0, .12, .012, 0), t10=(1.05, 1.04, .10, .014, 0), m5=(1.05, 1.02, .08, .014, 0), t6=(1.06, 1.05, .22, .016, .3), t9=(1.06, 1.05, .22, .020, .3))
def grade(n, a):
    c, s, h, g, red = G.get(n, G.get(n.rstrip('b'), (1.05, 1.03, .13, .017, .3)))
    a = a.astype(np.float32) * dict(t1=1.18, t10=1.24, m5=1.14, m5b=1.05, t10b=1.12, t9=.98, t2b=.92).get(n, 1); W = a.shape[1]
    hl = np.clip(a - .72, 0, 1); a = a + (blur(hl, W * .006) * np.array([1, .55, .38]) + blur(hl, W * .03) * np.array([.9, .4, .25])) * h * 2.2          # warm halation around highlights
    a = .5 + (a - .5) * c - (c - 1) * .12; l = (a * [.3, .59, .11]).sum(-1, keepdims=True); a = l + (a - l) * s
    if red:                                                                                                                                                 # keep reds deep instead of salmon
        k = np.clip((a[..., 0:1] - 1.45 * np.maximum(a[..., 1:2], a[..., 2:3])) / .25, 0, 1) * red; a[..., 1:] *= 1 - k * .52; a[..., :1] *= 1 - k * .06
    r = np.random.default_rng(abs(hash(n)) % 999 + 1); gr = r.standard_normal(a.shape[:2]).astype(np.float32); gr = (gr + box(gr, 1) * 1.6)[..., None]; a = a + gr * g * (.35 + 1.1 * (1 - np.clip(l, 0, 1)) * np.clip(l * 5, .25, 1))
    return np.clip(a, 0, 1)
def load(n):
    f = os.path.join(R, n + '.png'); final = os.path.exists(f)
    if not final: f = os.path.join(PV, n + '.png')
    if not os.path.exists(f): return None, False
    im = Image.open(f); a = np.asarray(im); d = 65535 if a.dtype == np.uint16 else 255
    a = a[..., :3].astype(np.float32) / d
    if not final: s = 1360 / 408 if a.shape[1] in (408,) else 680 / 204; a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((int(a.shape[1] * s), int(a.shape[0] * s)), Image.BICUBIC), np.float32) / 255
    return a, final
def trace(n):
    f = os.path.join(R, n + '.mask.png'); f = f if os.path.exists(f) else os.path.join(PV, n + '.mask.png')
    if not os.path.exists(f): return
    from skimage import measure
    m = np.asarray(Image.open(f).convert('L'), np.float32); m /= max(1, m.max()); k = 170 / m.shape[1]; m = np.pad(m, 1); d = ''; pts = 0
    for c in measure.find_contours(m, .66 if n == 't7' else .5):
        if len(c) < 10: continue
        c = measure.approximate_polygon(c, .45); pts += len(c); d += 'M' + 'L'.join(f'{(x - .5) * k:.2f} {(y - .5) * k:.2f}' for y, x in c) + 'Z'
    json.dump(d, open(os.path.join(P, n + '.clip.json'), 'w')); print(n, 'clip', pts, 'pts', len(d) // 1024, 'KB')
names = sys.argv[1:] or sorted({os.path.basename(f)[:-4] for f in glob.glob(R + '/*.png') + glob.glob(PV + '/*.png') if '.mask' not in f and 'clay' not in f})
for n in names:
    a, fin = load(n)
    if a is None: print('missing', n); continue
    tag = os.path.join(P, n + '.final'); src = os.path.join(R, n + '.png')
    if fin and os.path.exists(tag) and os.path.getmtime(tag) > os.path.getmtime(src) and '--force' not in sys.argv and len(sys.argv) == 1: trace(n); continue
    Image.fromarray((grade(n, a) * 255 + .5).astype(np.uint8)).save(os.path.join(P, n + '.jpg'), quality=88 if fin else 80, subsampling=0 if fin else 2, optimize=True, progressive=True)
    if fin: open(tag, 'w').close()
    trace(n)
print('done', len(names))
