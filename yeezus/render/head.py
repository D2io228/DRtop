"""The protagonist: a faceless sculptural head, built as a signed distance field."""
import numpy as np
from skimage import measure
from scipy.ndimage import gaussian_filter

def _grid(res):
    x = np.arange(-2.2, 2.2, res, np.float32); y = np.arange(-1.6, 1.6, res, np.float32); z = np.arange(-3.0, 1.35, res, np.float32)
    return x, y, z, np.meshgrid(x, y, z, indexing='ij')

def head(res=.035, bust=True, cover=0.0, grow=0.0):
    """cover 0..1 softens the features, as if fabric were stretched over the face"""
    x, y, z, (X, Y, Z) = _grid(res)
    A = np.abs(X)
    def ell(c, r, S=X):
        a, b, d = (S - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]
        k0 = np.sqrt(a * a + b * b + d * d); k1 = np.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2) + 1e-6
        return k0 * (k0 - 1) / k1
    def cap(p, q, r0, r1, S=X):
        p = np.array(p, np.float32); q = np.array(q, np.float32); d = q - p
        t = np.clip(((S - p[0]) * d[0] + (Y - p[1]) * d[1] + (Z - p[2]) * d[2]) / float(d @ d), 0, 1)
        return np.sqrt((S - p[0] - d[0] * t) ** 2 + (Y - p[1] - d[1] * t) ** 2 + (Z - p[2] - d[2] * t) ** 2) - (r0 + (r1 - r0) * t)
    def sm(a, b, k):
        h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
    def sub(a, b, k):
        h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a * (1 - h) - b * h + k * h * (1 - h)
    d = ell((0, .14, .28), (.75, .95, .82))                                  # cranium
    d = sm(d, ell((0, -.26, -.28), (.60, .62, .80)), .25)                     # face mass
    d = sm(d, cap((.50, .05, -.42), (.22, -.52, -.93), .17, .15, A), .16)      # jaw line
    d = sm(d, ell((0, -.62, -.96), (.25, .22, .19)), .14)                     # chin
    d = sm(d, ell((.40, -.60, -.17), (.22, .20, .17), A), .16)                 # cheekbones
    d = sm(d, cap((.10, -.80, .235), (.46, -.62, .21), .085, .07, A), .13)     # brow
    d = sub(d, ell((.29, -.93, .04), (.19, .17, .125), A), .13)               # sockets
    d = sm(d, ell((.285, -.70, .03), (.145, .115, .10), A), .05)              # closed lids
    d = sm(d, cap((0, -.82, .14), (0, -1.04, -.29), .060, .088), .085)         # nose bridge
    d = sm(d, ell((0, -1.05, -.32), (.095, .095, .085)), .05)                 # nose tip
    d = sm(d, ell((.10, -.95, -.345), (.075, .095, .062), A), .05)            # nostrils
    d = sm(d, ell((0, -.835, -.578), (.185, .105, .050)), .06)                  # upper lip
    d = sm(d, ell((0, -.825, -.672), (.150, .105, .058)), .06)                 # lower lip
    d = sub(d, cap((0, -.95, -.620), (.19, -.86, -.627), .012, .007, A), .03) # mouth line
    d = sub(d, ell((0, -.92, -.79), (.17, .07, .05)), .08)                    # under lip
    d = sm(d, ell((.745, .10, -.08), (.075, .17, .25), A), .05)               # ears
    d = sub(d, ell((.82, .06, -.05), (.045, .10, .15), A), .05)
    if bust:
        d = sm(d, cap((0, .24, -.7), (0, .30, -1.6), .455, .49), .22)
        d = sm(d, cap((.18, -.02, -1.0), (.10, -.18, -1.78), .11, .10, A), .16) # sternomastoid
        d = sm(d, ell((0, .34, -2.15), (1.72, .62, .62)), .45)
        d = sm(d, ell((0, .20, -2.9), (1.55, .72, .95)), .35)
    if cover:
        d = gaussian_filter(d, cover * .10 / res)
    d = d - grow
    v, f, n, _ = measure.marching_cubes(d, 0, spacing=(res, res, res))
    v += np.array([x[0], y[0], z[0]]); return v, orient(v, f), n

def orient(v, f):
    """make face winding point outwards"""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; vol = np.einsum('ij,ij->', a - v.mean(0), np.cross(b - a, c - a))
    return f if vol > 0 else f[:, ::-1]

def surface_points(v, f, spacing, seed=1, zmin=-1.35, region=None):
    """blue-noise points + normals on the triangle mesh"""
    r = np.random.default_rng(seed); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1); N = int(ar.sum() / 2 / (spacing ** 2) * 9)
    i = r.choice(len(f), N, p=ar / ar.sum()); u, w = r.random((2, N)); m = u + w > 1; u[m], w[m] = 1 - u[m], 1 - w[m]
    p = a[i] + (b[i] - a[i]) * u[:, None] + (c[i] - a[i]) * w[:, None]; n = fn[i] / ar[i][:, None]
    keep = p[:, 2] > zmin
    if region is not None: keep &= region(p)
    p, n = p[keep], n[keep]
    from scipy.spatial import cKDTree
    t = cKDTree(p); alive = np.ones(len(p), bool); sel = []
    for k in range(len(p)):
        if alive[k]:
            sel.append(k); alive[t.query_ball_point(p[k], spacing)] = False
    sel = np.array(sel); p, n = p[sel], n[sel]
    # smooth normals from neighbours
    return p, n
