"""Stylised-realistic people of Akwa, sculpted as implicit surfaces (signed distance functions) and polygonised.
Front = +Y, feet on z=0, metres. Heads are sculpted once per sex in centimetres (eye line at z=0) and then morphed into
individuals, so every face keeps the same clean UVs; bodies and clothes are built around the posed joints.
Colour = vertex colour (skin tone, dye, baked occlusion) x a small generated texture (face detail, wax print)."""
import os
import math, random
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from core import lin, sdf_mesh, sdf_grad, decimated as _decimated

# part des triangles conservée : 1 pour les gros plans, moins pour la foule du quartier
DETAIL = float(os.environ.get('AKWA_PEOPLE_DETAIL', '1') or 1)

def decimated(v, q, tris, region=None):
    scale = lambda n: max(24, int(n * DETAIL))
    return _decimated(v, q, {k: scale(n) for k, n in tris.items()} if isinstance(tris, dict) else scale(tris), region)
from materials import M

# ------------------------------------------------------------------ SDF vocabulary (numpy arrays in, array out)
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0)/k
    return np.minimum(a, b) - h*h*h*k/6
def smax(a, b, k): return -smin(-a, -b, k)
def sph(x, y, z, c, r): return np.sqrt((x-c[0])**2 + (y-c[1])**2 + (z-c[2])**2) - r
def ell(x, y, z, c, r):
    px, py, pz = x-c[0], y-c[1], z-c[2]
    k0 = np.sqrt((px/r[0])**2 + (py/r[1])**2 + (pz/r[2])**2)
    k1 = np.sqrt((px/r[0]**2)**2 + (py/r[1]**2)**2 + (pz/r[2]**2)**2)
    return k0*(k0 - 1)/np.maximum(k1, 1e-6)
def cap(x, y, z, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    ax, ay, az = b[0]-a[0], b[1]-a[1], b[2]-a[2]
    t = np.clip(((x-a[0])*ax + (y-a[1])*ay + (z-a[2])*az)/(ax*ax + ay*ay + az*az + 1e-12), 0, 1)
    return np.sqrt((x-a[0]-ax*t)**2 + (y-a[1]-ay*t)**2 + (z-a[2]-az*t)**2) - (ra + (rb-ra)*t)
def chain(x, y, z, pts, k=0.0):
    """Tapered polyline; pts = [(x, y, z, r)]."""
    d = None
    for a, b in zip(pts, pts[1:]):
        e = cap(x, y, z, a, b, a[3], b[3]); d = e if d is None else (smin(d, e, k) if k else np.minimum(d, e))
    return d
def sstep(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def vnoise(p, s, seed=0):
    """Cheap value noise in [0,1] on Nx3 points."""
    q = np.asarray(p, np.float32)*np.float32(s) + np.float32(31.7*(seed+1)); i = np.floor(q); f = q - i; i = i.astype(np.int32) & 63; f = f*f*(3-2*f); j = (i+1) & 63
    x0, x1, y0, y1, z0, z1 = i[:, 0] << 12, j[:, 0] << 12, i[:, 1] << 6, j[:, 1] << 6, i[:, 2], j[:, 2]; fx, fy, fz = f[:, 0], f[:, 1], f[:, 2]; T = _NOISE.take
    lx = lambda y, z: (lambda a, b: a + (b-a)*fx)(T(x0 | y | z), T(x1 | y | z))
    ly = lambda z: (lambda a, b: a + (b-a)*fy)(lx(y0, z), lx(y1, z))
    a, b = ly(z0), ly(z1); return a + (b-a)*fz
_NOISE = np.random.default_rng(7).random(64**3, dtype=np.float32)

class Field:
    """A distance field sampled on a grid and low-pass filtered: turns a union of primitives into soft continuous flesh."""
    def __init__(self, f, lo, hi, step, sigma):
        self.lo = np.asarray(lo, np.float32); self.h = step
        ax = [np.arange(l, h_, step, dtype=np.float32) for l, h_ in zip(lo, hi)]
        g = np.meshgrid(*ax, indexing='ij'); d = f(g[0].ravel(), g[1].ravel(), g[2].ravel()).reshape(g[0].shape).astype(np.float32)
        n = int(math.ceil(3*sigma/step)); w = np.exp(-0.5*(np.arange(-n, n+1)*step/sigma)**2); w /= w.sum()
        for a in range(3):
            e = np.pad(d, [(n, n) if b == a else (0, 0) for b in range(3)], mode='edge'); o = 0
            for j, wj in enumerate(w): o = o + wj*np.take(e, np.arange(j, j + d.shape[a]), axis=a)
            d = o.astype(np.float32)
        self.d = d
    def __call__(self, x, y, z):                    # quadratic B-spline lookup (C1)
        idx, ws = [], []
        for a, p in enumerate((x, y, z)):
            u = np.clip((np.asarray(p, np.float32) - self.lo[a])*np.float32(1/self.h), 1, self.d.shape[a]-2.01); i = (u + np.float32(.5)).astype(np.int32); t = u - i
            idx.append(i); lo = np.float32(.5) - t; hi = np.float32(.5) + t; ws.append((lo*lo*np.float32(.5), np.float32(.75) - t*t, hi*hi*np.float32(.5)))
        _, ny, nz = self.d.shape; flat = self.d.reshape(-1); base = (idx[0]*ny + idx[1])*nz + idx[2]; out = 0
        for i in range(3):
            sy = 0
            for j in range(3):
                o = base + ((i-1)*ny + (j-1))*nz
                sy = sy + ws[1][j]*(ws[2][0]*flat.take(o-1) + ws[2][1]*flat.take(o) + ws[2][2]*flat.take(o+1))
            out = out + ws[0][i]*sy
        return out

# ------------------------------------------------------------------ torso (metres, canonical 1.75 m standing frame)
HEAD_O = (0.0, 0.022, 1.62)                       # head origin (eye line) in the canonical torso frame
_TZ = [.70, .80, .87, .93, 1.00, 1.08, 1.16, 1.24, 1.32, 1.38, 1.43, 1.48]
_TP = {False: ([.12, .150, .166, .166, .157, .150, .152, .162, .168, .160, .122, .06], [.07, .095, .113, .114, .107, .103, .107, .114, .113, .098, .073, .05]),
       True:  ([.12, .162, .184, .180, .155, .127, .124, .135, .141, .134, .100, .05], [.07, .100, .115, .114, .099, .085, .086, .095, .099, .088, .066, .045])}
_TY = [0, -.004, -.01, -.008, 0, .005, .005, 0, -.006, -.013, -.02, -.026]
_CR = np.linspace(.70, 1.48, 60)
def _curve(vals):                                   # smooth the profile so no ring reads as a kink
    v = np.interp(_CR, _TZ, vals); k = np.array([1, 2, 3, 2, 1])/9
    for _ in range(3): v[2:-2] = np.convolve(v, k, 'valid')
    return v
_TP = {f: (_curve(a)*.955, _curve(b)*.955) for f, (a, b) in _TP.items()}; _TYC = _curve(_TY)

def torso_mass(x, y, z, fem):
    ax = np.abs(x); hw, hd = np.interp(z, _CR, _TP[fem][0]), np.interp(z, _CR, _TP[fem][1]); yy = y - np.interp(z, _CR, _TYC)
    e = 2.35
    d = (np.power(np.power(ax/hw, e) + np.power(np.abs(yy)/hd, e), 1/e) - 1)*np.minimum(hw, hd)
    d = np.maximum(d, np.maximum(z - 1.47, .74 - z))
    if fem: d = smin(d, cap(ax, y, z, (.015, -.032, 1.500), (.132, -.020, 1.436), .034, .036), .05)   # trapezius
    else: d = smin(d, cap(ax, y, z, (.02, -.032, 1.508), (.150, -.018, 1.436), .040, .042), .05)
    d = smin(d, cap(ax, y, z, (.02, .040, 1.418), (.150, -.004, 1.452), .013, .014), .035)            # clavicle
    if fem: d = smin(d, ell(ax, y, z, (.072, .070, 1.262), (.061, .064, .062)), .045)
    else: d = smin(d, ell(ax, y, z, (.075, .070, 1.305), (.078, .043, .060)), .05)
    d = smin(d, ell(ax, y, z, (.072, -.062, .888), (.088, .082 if fem else .072, .092)), .06)
    return smin(d, cap(ax, y, z, (.03, -.075, 1.30), (.10, -.07, 1.36), .045, .05), .06)              # shoulder blades

# ------------------------------------------------------------------ head (centimetres, eye line z=0)
EYE = (3.12, 6.98, 0.0); EYE_R = 1.22

class Face:
    """Proportions of one sculpted base head; individuals are morphed from it."""
    def __init__(self, fem, jaw, jz, jr, chin, chr_, face, low, muz, cheek, pad, brow, neck, nw, bridge, tip, up, lo, mw, lid, tilt, arch):
        self.__dict__.update({k: v for k, v in locals().items() if k != 'self'})
FACES = {                  # jaw: half width, height, radius / chin: half width, radius / face: half width, lower height / muzzle / cheekbone x / cheek pad / brow ridge / neck
    'F0': Face(True,  3.65, -5.3, 1.15, .75, 1.45, 5.95, 6.8, 3.72, 3.95, 2.25, .42, 3.75, .84, .78, .92, .42, .52, 2.26, .52, .36, .60),      # oval, fine
    'F1': Face(True,  3.35, -5.0, 1.10, .45, 1.35, 6.05, 6.7, 3.62, 4.25, 2.05, .38, 3.65, .92, .70, .84, .49, .60, 2.36, .55, .44, .74),      # heart: high cheekbones, small chin
    'F2': Face(True,  4.05, -5.4, 1.30, .85, 1.55, 6.35, 6.5, 3.80, 3.90, 2.65, .40, 3.95, .98, .74, .96, .45, .56, 2.32, .52, .32, .56),      # round, soft
    'M0': Face(False, 4.55, -6.0, 1.20, 1.4, 1.65, 6.35, 7.0, 3.78, 3.95, 2.25, .72, 5.00, .96, .88, 1.00, .37, .46, 2.50, .43, .34, .60),     # oval
    'M1': Face(False, 4.70, -6.1, 1.30, 1.7, 1.75, 6.55, 6.8, 3.86, 4.05, 2.35, .84, 5.45, 1.08, .92, 1.06, .42, .52, 2.62, .40, .26, .50),    # broad, square jaw
    'M2': Face(False, 4.15, -5.8, 1.10, 1.1, 1.55, 6.05, 7.3, 3.70, 4.10, 1.90, .66, 4.75, .86, .82, 1.10, .31, .40, 2.42, .45, .42, .68)}     # long, lean
SEAM = -7.02                                        # height of the closed mouth

def lid_curves(ax, T):
    """Upper / lower eyelid margins as functions of |x|."""
    t = np.clip((ax - 1.72)/(4.62 - 1.72), 0, 1)
    up = -0.16 + T.tilt*t + T.lid*np.power(np.maximum(np.sin(np.pi*np.power(t, 0.88)), 0), 0.72)
    lo = -0.16 + T.tilt*t - 0.36*np.power(np.maximum(np.sin(np.pi*np.power(t, 1.15)), 0), 0.8)
    return up, lo

def lip_y(q): return 8.66 - .06*q - .175*q*q
def lips_sdf(ax, y, z, T):
    w = T.mw; u, l = T.up, T.lo; xs = np.linspace(0, w, 9)
    up = [(q, lip_y(q) + .02, SEAM + .92*u - .09*math.exp(-(q/.32)**2) - .85*u*(q/w)**2.4, u*max(0, 1-(q/(w+.13))**2)**.62 + .03) for q in xs]
    lo = [(q, lip_y(q) - .05, SEAM - .86*l + .78*l*(q/w)**2.2, l*max(0, 1-(q/(w+.1))**2)**.66 + .03) for q in xs]
    return chain(ax, y, z, up), chain(ax, y, z, lo)

def face_mass(x, y, z, T):
    """Skull, jaw, cheeks and neck without lips, eyes or nose."""
    ax = np.abs(x); fem = T.fem
    d = ell(x, y, z, (0, -1.6, 3.6), (7.3, 9.1, 7.9))
    d = smin(d, ell(x, y, z, (0, 2.3, 3.7), (6.1, 6.3 if fem else 6.0, 5.8)), 3)
    d = smin(d, ell(x, y, z, (0, 1.9, -2.4), (T.face, 6.0, T.low)), 3)
    jw, jz = T.jaw, T.jz
    d = smin(d, cap(ax, y, z, (5.4, 0.0, -1.5), (jw, 1.1, jz), 1.3, T.jr), 2.5)
    d = smin(d, cap(ax, y, z, (jw, 1.1, jz), (T.chin, 6.1, -9.5), T.jr, T.chr_), 2.5)
    d = smin(d, ell(x, y, z, (0, 3.0, -7.4), (4.2, 4.6, 2.9)), 2.5)                                   # floor of the mouth
    d = smin(d, ell(x, y, z, (0, 4.7, -6.6), (3.7, T.muz, 3.1)), 2.2)                                  # muzzle
    d = smin(d, ell(x, y, z, (0, 6.65, -9.95), (T.chin*.6 + 1.1, 1.75, 1.35 if fem else 1.45)), 2.0)               # chin
    d = smin(d, ell(ax, y, z, (T.cheek, 4.85, -2.4), (2.2, 2.35, 1.7)), 2.0)                             # cheekbone
    d = smin(d, ell(ax, y, z, (3.1, 4.6, -5.0), (T.pad, T.pad, 2.6)), 2.5)                                # cheek pad
    br = T.brow
    d = smin(d, chain(ax, y, z, [(0.0, 7.85, 1.9, br), (2.6, 7.6, 2.3, br), (4.5, 6.1, 1.9, br), (5.5, 4.6, 1.0, br*.8)]), 1.8)
    # neck
    nr = T.neck
    d = smin(d, cap(x, y, z, (0, -2.0, -3), (0, -4.0, -22), nr, nr+.1), 2.5)
    d = smin(d, chain(ax, y, z, [(nr*.88, -2.6, -5.5, .8), (nr*.68, -.6, -11.5, .8), (1.3, -0.1, -19.5, .8)]), 1.6)    # sternomastoid
    if not fem: d = smin(d, ell(x, y, z, (0, 1.75, -13.2), (.8, 1.2, 1.4)), 1.6)                       # larynx
    d = smax(d, -ell(ax, y, z, (3.1, 9.6, -.15), (1.9, 2.1, 1.35)), 1.6)                              # orbit
    d = smax(d, -ell(ax, y, z, (8.6, 5.0, 2.6), (1.9, 2.4, 3.0)), 2.0)                                # temple
    return d

def bust_mass(x, y, z, T):
    """Head and neck merged with the top of the torso (cm)."""
    d = np.full(x.shape, 12.0, np.float32); m = (z > -26) & (np.abs(x) < 13) & (y > -15)
    d[m] = face_mass(x[m], y[m], z[m], T); t = np.full(x.shape, 14.0, np.float32); m = z < -5
    t[m] = torso_mass(x[m]/100, y[m]/100 + HEAD_O[1], z[m]/100 + HEAD_O[2], T.fem)*100
    return smin(d, t, 3.0)

def ear(ax, y, z):
    ca, sa = math.cos(.36), math.sin(.36)                     # flare
    X, Y = ax - 6.85, y + 0.5
    w = X*ca + Y*sa; u = Y*ca - X*sa; v = z + 0.9
    u, v = u*0.98 + v*0.17, v*0.98 - u*0.17
    e = lambda uc, vc, r: np.abs(np.sqrt(((u-uc)/r[0])**2 + ((v-vc)/r[1])**2) - 1)*min(r)
    disc = ell(w, u, v, (.15, -.1, .1), (.45, 1.5, 2.7))
    rim = np.sqrt(e(-.1, .35, (1.36, 2.4))**2 + (w-.5)**2) - .27
    rim = smax(rim, -(v + 1.5), .3)
    rim = smax(rim, (u - .9) - np.maximum(v - .2, 0)*.6, .3)
    anti = np.sqrt(e(0.0, -.1, (.84, 1.5))**2 + (w-.38)**2) - .22
    anti = smax(anti, u - .35, .3)
    lobe = ell(w, u, v, (.32, .28, -2.2), (.38, .72, .82))
    d = smin(smin(smin(disc, rim, .35), anti, .35), lobe, .6)
    d = smax(d, -ell(w, u, v, (.9, .22, -.35), (.95, .6, 1.0)), .35)
    return smin(d, ell(w, u, v, (.40, .95, -.5), (.35, .32, .5)), .35)

_base = {}
def base_field(base):
    if base not in _base: _base[base] = Field(lambda a, b, c: bust_mass(a, b, c, FACES[base]), (-31, -24, -92), (31, 23, 23), .4, .42 if FACES[base].fem else .36)
    return _base[base]

def head_sdf(x, y, z, base):
    ax = np.abs(x); d = base_field(base)(x, y, z).astype(np.float32)
    m = (y > 3.5) & (z > -11) & (z < 4) & (ax < 6) & (np.abs(d) < 2.5)
    if m.any(): d[m] = _features(ax[m], y[m], z[m], d[m], FACES[base])
    m = (ax > 4.5) & (np.abs(y + .5) < 4) & (z > -6) & (z < 4)
    if m.any(): d[m] = smin(d[m], ear(ax[m], y[m], z[m]), .5)
    return d

def _features(ax, y, z, d, T):
    x = ax
    d = smin(d, ell(ax, y, z, (3.0, 6.35, -1.75), (2.0, 1.65, 1.25)), 1.3)                     # no hollow under the eye
    d = smin(d, sph(ax, y, z, EYE, EYE_R + .17), 1.1)                                          # lids wrap the eyeball
    d = smax(d, -ell(ax, y, z, (1.75, 9.2, .15), (.55, 1.55, .9)), .9)                        # inner corner
    # nose
    nw, nb, nt = T.nw, T.bridge, T.tip
    n = chain(x, y, z, [(0, 6.75, 1.7, nb+.35), (0, 6.95, .2, nb+.38), (0, 7.75, -2.0, nb*.5 + nt*.5*nw + .28), (0, 8.72, -3.70, nt*nw + .06)], 1.2)
    n = smin(n, ell(ax, y, z, (1.32*nw, 7.95, -4.10), (.72*nw, 1.10, .72)), .7)
    n = smin(n, cap(x, y, z, (0, 9.05, -4.45), (0, 8.0, -5.0), .40, .5), .6)                    # columella
    d = smin(d, n, 1.9)
    d = smax(d, -ell(ax, y, z, (.78*nw, 8.5, -4.98), (.34, .60, .42)), .25)                   # nostril
    d = smax(d, -cap(ax, y, z, (2.5*nw, 8.5, -3.4), (2.36*nw, 8.05, -4.8), .22), .7)          # wing crease
    d = smax(d, -cap(x, y, z, (0, 9.12, -5.3), (0, 9.15, -5.95), .30), .5)                    # philtrum
    d = smax(d, -cap(ax, y, z, (0, 9.05, -8.85), (1.2, 8.7, -8.75), .42), .9)                 # mentolabial fold
    d = smax(d, -cap(ax, y, z, (2.75, 8.75, -5.0), (3.6, 7.75, -7.3), .15), 1.2)              # nasolabial plane
    # lips
    up, lo = lips_sdf(ax, y, z, T)
    d = smin(d, smin(up, lo, .12), .38)
    q = np.linspace(0, T.mw + .08, 7); r_ = (T.up + T.lo)/2
    d = smax(d, -chain(ax, y, z, [(a, lip_y(a) + r_*(1 - .6*(a/T.mw)**2), SEAM - .05*math.exp(-(a/.4)**2), .06) for a in q]), .14)
    d = smax(d, -sph(ax, y, z, (T.mw + .33, lip_y(T.mw) + .3, SEAM - .03), .16), .6)                                  # mouth corner
    # eye opening
    zu, zl = lid_curves(ax, T)
    ap = np.maximum(z - zu, zl - z)*.85
    carve = np.maximum(np.maximum(ap, 7.2 - y), -sph(ax, y, z, EYE, EYE_R - .24))
    carve = np.maximum(carve, np.abs(ax - 3.17) - 1.5)
    d = smax(d, -carve, .07)
    crease = np.maximum(np.abs(z - (zu + .32 + .05*np.sin((ax-1.7)))) - .04, 0)
    cr = np.sqrt(crease**2 + (sph(ax, y, z, EYE, EYE_R + .25))**2) - .05
    return smax(d, -np.where((ax > 1.7) & (ax < 4.8), cr, 9.0), .25)

SKIN_GAIN = 0.60                       # face textures store albedo ratio x gain; vertex colour carries skin / gain

def hairline(p, fem):
    """Signed extent of the hair-bearing scalp (cm, >0 inside)."""
    ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    front = np.interp(z, [-1.4, 0.8, 2.4, 3.6, 4.7, 5.6, 6.3, 7.0], [2.5, 2.6, 3.0, 4.1, 5.9, 7.6, 8.5, 10] if fem else [2.9, 2.9, 3.2, 3.6, 4.7, 6.7, 8.2, 10])
    low = np.interp(y, [-6, -3.2, -2.2, 1.4, 1.9, 3.5], [-5.4, -4.4, -1.5, -1.0, -1.0 if fem else -2.2, -1.0 if fem else -2.2])
    e = (np.sqrt(((y+.5)/2.0)**2 + ((z+.8)/3.35)**2) - 1)*2.0
    return np.minimum(np.minimum(front - y, z - low), np.where(ax > 4, e, 9))

class Head:
    """One base sculpt: decimated mesh, UVs, normals and the radial map used to paint textures."""
    LO, HI = (-23, -16, -30), (23, 12.5, 13)
    def __init__(self, base):
        fem = FACES[base].fem; f = lambda x, y, z: head_sdf(x, y, z, base)
        v, q = sdf_mesh(f, self.LO, self.HI, .13)
        self._radial(v)
        def region(p):
            ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
            fine = (y > 5.5) & (((ax > 1.3) & (ax < 5.1) & (np.abs(z) < 1.35)) | ((ax < 3.2) & (z < -5.6) & (z > -8.7)) | ((ax < 2.7) & (z < -2.9) & (z > -5.7)))
            ears = (ax > 6.0) & (np.abs(y + .7) < 2.6) & (z > -4.6) & (z < 2.8)
            face = (y > 1.0) & (z > -12) & (z < 4.5)
            return np.where(fine, 2, np.where(ears, 3, np.where(face, 1, 0)))
        self.v, self.t = decimated(v, q, {0: 900, 1: 1000, 2: 1900, 3: 420}, region)
        self.n = sdf_grad(f, self.v, .1)[0]
        keep = ~((self.v[:, 2] < -29.5)[self.t].all(1)); self.t = self.t[keep]
        self.uv = self._uv(self.v)
        self.hair = hairline(self.v, fem)
    @staticmethod
    def _uv(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2] + 1.0
        return np.stack([np.arctan2(x, y)/(2*np.pi) + .5, np.arctan2(z, np.hypot(x, y))/np.pi + .5], -1)
    def _radial(self, v, W=512, H=256):
        uv = self._uv(v); r = np.linalg.norm(v + [0, 0, 1.0], axis=1)
        m = np.zeros((H, W)); i, j = np.clip((uv[:, 1]*H).astype(int), 0, H-1), (uv[:, 0]*W).astype(int) % W
        np.maximum.at(m, (i, j), r)
        for _ in range(60):                                      # fill unseen texels from neighbours
            z = m == 0
            if not z.any(): break
            st = np.stack([np.roll(m, s, a) for s in (1, -1) for a in (0, 1)]); c = (st > 0).sum(0)
            m = np.where(z & (c > 0), st.sum(0)/np.maximum(c, 1), m)
        self.r = m
    def surface(self, W, H):
        """World position (cm) of every texel of a W x H face map."""
        u, v = (np.arange(W)+.5)/W, (np.arange(H)+.5)/H
        a, b = u*self.r.shape[1] - .5, np.clip(v*self.r.shape[0] - .5, 0, self.r.shape[0]-1.001)
        i, j = np.floor(b).astype(int), np.floor(a).astype(int); fi, fj = (b-i)[:, None], (a-j)[None]
        g = lambda di, dj: self.r[(i+di)[:, None], ((j+dj) % self.r.shape[1])[None]]
        r = (g(0, 0)*(1-fj) + g(0, 1)*fj)*(1-fi) + (g(1, 0)*(1-fj) + g(1, 1)*fj)*fi
        th, ph = (u-.5)*2*np.pi, (v-.5)*np.pi
        return np.stack([r*np.cos(ph)[:, None]*np.sin(th)[None], r*np.cos(ph)[:, None]*np.cos(th)[None], r*np.sin(ph)[:, None] - 1.0], -1).reshape(-1, 3)

_heads = {}
def head(base):
    if base not in _heads: _heads[base] = Head(base)
    return _heads[base]

# ------------------------------------------------------------------ painted textures
def brow_mask(p, T):
    ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    t = np.clip((ax - 1.15)/(5.15 - 1.15), 0, 1)
    fem = T.fem; c = ((2.18 if fem else 1.68) + T.arch*(.90 if fem else .90)*np.sin(np.pi*np.power(t, 1.25)*.84))
    w = (.25 - .15*t**1.6) if fem else (.44 - .30*t**2)
    d = np.abs(z - c)/w
    fib = vnoise(np.stack([ax*2.2 + z*3.2, z*1.2 - ax*.4, y*0], -1), 3.2, 5)
    m = sstep(1.25, .45, d + .7*(fib - .5))*(sstep(.95, 1.5, ax) if fem else sstep(.75, 1.9, ax + .5*(fib-.5)))*sstep(5.4, 4.8, ax)
    return np.where((y > 2) & (z > .4) & (z < 4), m, 0)

def paint_face(kind, W=1280, H=640):
    T = FACES[kind[:2]]; fem = T.fem; h = head(kind[:2]); kind = kind[2:]; p = h.surface(W, H).astype(np.float32); x, y, z = p.T; ax = np.abs(x)
    c = np.ones((len(p), 3), np.float32); near = sstep(-15, -10, z)
    def tint(m, rgb): c[:] = c*(1-m[:, None]) + c*np.asarray(rgb, np.float32)*m[:, None]
    def put(m, rgb): c[:] = c*(1-m[:, None]) + np.asarray(rgb, np.float32)*m[:, None]
    g = lambda cx, cy, cz, r, rz=None: np.exp(-((ax-cx)**2 + (y-cy)**2)/r**2 - ((z-cz)/(rz or r))**2)
    c *= (1 + near*(.10*(vnoise(p, .55, 1)-.5) + .09*(vnoise(p, 3.1, 2)-.5) + .10*(vnoise(p, 9.0, 3)-.5)))[:, None]
    tint(.55*g(0, 8, 4.2, 3.2, 1.8), (1.16, 1.14, 1.12)); tint(.6*g(0, 9, -2.4, .9, 2.4), (1.16, 1.12, 1.10))
    tint(.6*g(4.0, 6.5, -2.4, 1.7, 1.2), (1.22, 1.10, 1.04)); tint(.5*g(0, 8, -9.8, 1.2, .9), (1.10, 1.08, 1.06))
    tint((.34 if fem else .60)*g(3.1, 7.8, .15, 2.0, 1.15), (.70, .64, .64))                      # orbit
    tint((.12 if fem else .32)*g(3.0, 7.8, -1.35, 1.5, .45), (.76, .72, .72))
    tint(.55*g(2.3*T.nw, 8, -4.2, .45, .7), (.78, .72, .70))                         # wing crease
    tint(.5*g(0, 8.6, -8.75, 1.2, .35), (.72, .66, .66)); tint(.35*g(0, 8, -5.5, 2.2, .8), (.84, .80, .80))
    tint(sstep(.95, .55, np.sqrt(((ax-.80*T.nw)/(.50*T.nw))**2 + ((z+4.92)/.27)**2))*(y > 6.5), (.30, .24, .23))    # nostril
    tint(sstep(0, 5, 2.6 - y)*sstep(4, 6.5, ax)*sstep(3, 1.5, np.abs(z+.8))*.35, (.78, .70, .70))       # ear shell
    # lips
    f = (y > 5.5) & (z < -5) & (z > -9.5) & (ax < 3.4); i = np.nonzero(f)[0]; q = p[i]
    up, lo = lips_sdf(np.abs(q[:, 0]), q[:, 1], q[:, 2], T)
    m = np.zeros(len(p), np.float32); m[i] = sstep(.20, -.04, np.minimum(up, lo)); u = np.zeros(len(p), np.float32); u[i] = sstep(-.06, .06, lo - up)
    lines = .86 + .28*vnoise(np.stack([x*1.0, z*.12, z*0], -1), 7.0, 8)
    tint(m*u, (.86, .72, .72) if not fem else (.92, .68, .68)); tint(m*(1-u), (1.08, .90, .89) if not fem else (1.14, .82, .82))
    c *= (1 - m*(1 - lines)*.8)[:, None]
    zl_ = -7.02 - .05*np.exp(-(ax/.4)**2)
    tint(sstep(.13, .02, np.abs(z - zl_))*sstep(T.mw + .3, T.mw - .2, ax)*(y > 5.5), (.42, .33, .33))
    # eyes: lash lines and caruncle
    f = (y > 4) & (np.abs(z) < 2); zu, zl = lid_curves(ax, T)
    a = sstep(1.7, 2.1, ax)*sstep(4.95 if fem else 4.8, 4.5, ax)*f
    tint(a*sstep(.17 if fem else .11, .03, np.abs(z - zu - .02)), (.10, .08, .08)); tint(a*sstep(.10, .02, np.abs(z - zl))*.75, (.28, .22, .22))
    tint(a*sstep(.10, .02, np.abs(z - zu - .36))*.55, (.42, .36, .36))
    tint(sstep(1.95, 1.8, ax)*sstep(1.6, 1.75, ax)*f*sstep(.03, -.05, np.maximum(z-zu, zl-z)), (1.5, .85, .82))
    if fem: tint(a*sstep(0, .1, z - zu)*sstep(.55, .2, z - zu)*.5, (.55, .42, .45))      # soft shadow
    grey = 'g' in kind; dark = np.array([.05, .042, .04]) if not grey else np.array([.30, .30, .31])
    curl = vnoise(p, 7.5, 11)*.55 + vnoise(p, 14, 12)*.45
    put(brow_mask(p, T)*((.80 if fem else .90) if not grey else .7), dark*1.2 if not grey else dark*.7)
    # beard
    if 'b' in kind or 's' in kind:
        jag = .55*(curl - .5) + .5*(vnoise(p, 1.4, 21) - .5)
        jaw = sstep(-.1, .7, np.interp(y, [1.4, 2.6, 4.5, 6.2, 7.4, 9], [0.0, -2.2, -5.9, -7.3, -8.75, -9.1]) - z + jag)*sstep(1.3, 2.1, y)*sstep(-14.5, -12.8, z + jag)
        ring = np.sqrt((ax/3.15)**2 + ((z + 7.35)/2.15)**2)                       # moustache and goatee as one soft ring
        must = sstep(1.12, .96, ring + .10*jag)*sstep(.62, .78, ring)*(y > 5)*(1 - .75*sstep(.35, .1, ax)*(z > -7))
        soul = sstep(.75, .4, ax)*sstep(-8.3, -8.7, z)*(y > 5)*sstep(-10, -9.5, z)*.8
        b = np.maximum(np.maximum(jaw, must), soul)*(1-m)*(1 - sstep(-4.9, -4.6, z)*(ax < 3))
        put(b*((.93 if 'b' in kind else .50) - .35*sstep(.45, .75, curl)*('s' in kind)), dark*(.8 + .9*curl[:, None]))
    # scalp
    H_ = hairline(p, fem)
    if 'h' in kind:                                              # close-cropped coils with a fade
        cov = sstep(-.20, .75, H_ + .7*(curl-.5))*(.40 + .57*sstep(-4.5, 2.5, z + .3*(y < 0)))
        put(cov, dark*(.55 + (1.5 if not grey else .9)*sstep(.35, .8, curl)[:, None]))
    if 'c' in kind:                                              # cornrows: scalp partings between plaits
        row, along = _rows(p); k = sstep(.46, .40, np.abs(row - np.floor(row) - .5))
        weave = .5 + .5*np.sin(along*5.2 + np.abs(row - np.floor(row) - .5)*9)
        put(sstep(0, .25, H_)*(.35 + .63*k), dark*(.5 + 1.6*(weave*k)[:, None]))
    c = np.clip(c*SKIN_GAIN, 0, 1); c[z < -16] = SKIN_GAIN
    return c.reshape(H, W, 3)

def _rows(p):
    """Cornrow coordinates: (row number, cm along the plait) for rows running front to back over the crown."""
    a = np.arctan2(p[:, 0], np.maximum(p[:, 2] + 1.5, .2) + np.maximum(0, -p[:, 1] - 3)*.35)
    return a/math.pi*13 + 50.5, np.arctan2(p[:, 1], p[:, 2] + 2)*9.0

_tex = {}
def texture(key):
    """Generated image for a textured material; built once per run."""
    from core import make_image
    if key not in _tex:
        kind, arg = key.split(':')
        _tex[key] = make_image('AKWA_' + key.replace(':', '_'), paint_relief(arg), True) if kind == 'relief' else make_image('AKWA_' + key.replace(':', '_'), {'skin': paint_face, 'wax': paint_wax, 'hair': paint_hair}[kind](arg))
    return _tex[key]

# ------------------------------------------------------------------ individual faces
def face_shape(r, fem, age):
    u = lambda a: r.uniform(-a, a)
    return dict(jaw=u(.10), long=u(.09), nosew=u(.20), nosel=u(.09), nlen=u(.32), bridge=u(.28), lip=u(.26), mouth=u(.11), cheek=u(.55), chin=u(.55), chinw=u(.16), brow=u(.28), browy=u(.22),
                eye=u(.07) + (.045 if fem else 0), eyex=u(.20), tilt=u(.07), smile=r.uniform(.08, .45), full=r.uniform(-.40, .50), fore=u(.07), age=age, gaze=u(.08))

def morph(p, s):
    """Deform canonical head points (cm) into an individual."""
    p = np.array(p, np.float64); x, y, z = p.T.copy(); ax = np.abs(x); sg = np.sign(x)
    G = lambda cx, cy, cz, r: np.exp(-((ax-cx)**2 + (y-cy)**2 + (z-cz)**2)/r**2)
    e = np.exp(-(np.maximum(np.sqrt((ax-EYE[0])**2 + (y-EYE[1])**2 + z**2) - 1.55, 0)/1.3)**2)      # lids and eyeball move as one
    G_ = G; G = lambda *a: G_(*a)*(1 - e)
    lowf = sstep(1.0, -3.5, z)*sstep(-13, -10.5, z)*sstep(-3, 1.5, y)
    p[:, 0] += x*s['jaw']*sstep(-1, -6, z)*sstep(-13, -10, z)*sstep(-3, 0, y)
    p[:, 2] += (z + 1)*s['long']*lowf; p[:, 2] += z*s['fore']*sstep(1.5, 7, z)
    p[:, 0] += x*s['chinw']*G(1.0, 7, -9.6, 2.4); p[:, 2] -= s['nlen']*G(0, 8.6, -4.0, 1.9); p[:, 1] += s['bridge']*G(0, 7.9, -.6, 1.7)
    p[:, 1] += s['browy']*G(2.6, 7.8, 2.0, 2.0)
    n = G(1.0, 8.2, -4.1, 1.9); p[:, 0] += x*s['nosew']*n; p[:, 1] += s['nosel']*4*G(0, 9.5, -3.7, 1.8)
    m = np.exp(-((ax/2.7)**4) - ((z+7.05)/1.3)**2)*(y > 5); p[:, 2] += (z+7.05)*s['lip']*m; p[:, 1] += s['lip']*1.3*m
    p[:, 0] += x*s['mouth']*np.exp(-((z+7.05)/1.8)**2)*(y > 5)*sstep(4.5, 3, ax)
    c = G(4.1, 6.3, -2.5, 2.0); p[:, 0] += sg*s['cheek']*.6*c; p[:, 1] += s['cheek']*.8*c
    f = G(4.6, 4.4, -5.2, 2.8); p[:, 0] += sg*s['full']*f*1.1; p[:, 1] += s['full']*f*.6
    p[:, 1] += s['chin']*G(0, 8.0, -10, 1.8); p[:, 2] -= s['chin']*.5*G(0, 7.5, -10.5, 2.2)
    p[:, 2] += s['brow']*G(3.2, 8.0, 2.3, 1.7)
    k = G(2.75, 7.6, -7.0, 1.15); p[:, 2] += s['smile']*k*1.1; p[:, 0] += sg*s['smile']*.55*k; p[:, 1] -= s['smile']*.35*k
    p[:, 1] += s['smile']*.7*G(4.0, 6.6, -3.6, 1.5)
    if s['age'] > 0:
        a = s['age']; p[:, 2] -= .45*a*G(4.4, 4.5, -7.8, 2.3); p[:, 1] -= .45*a*G(3.6, 7.0, -4.6, 1.3); p[:, 1] -= .25*a*G(5.6, 4.4, 2.4, 1.8)
    p[:, 0] += (ax - EYE[0])*sg*s['eye']*e + sg*s['eyex']*e; p[:, 1] += (y-EYE[1])*s['eye']*e; p[:, 2] += z*s['eye']*e + (ax - EYE[0])*s['tilt']*e
    return p

def eyeball(s, side, fem):
    """Front of one eye as rings around the gaze axis -> (verts cm, faces, face colours)."""
    rim, wh = (.018, .010, .008), (.40, .355, .325)
    rings = [(0, None), (.19, (.003, .002, .002)), (.43, (.030, .013, .006)), (.53, rim), (.59, (.40, .35, .32)), (.95, wh), (1.45, (.42, .34, .31))]
    r = EYE_R*(1+s['eye']); c = np.array([side*(EYE[0]+s['eyex']), EYE[1], EYE[2]]); N = 14
    v = [c + [0, r, 0]]; fs, cs = [], []
    for a, _ in rings[1:]:
        for i in range(N):
            t = 2*math.pi*i/N; v.append(c + r*np.array([math.sin(a)*math.cos(t), math.cos(a)*(1.02 if a < .5 else 1), math.sin(a)*math.sin(t)]))
    for k in range(1, len(rings)):
        for i in range(N):
            j = (i+1) % N; o = 1+(k-1)*N
            fs.append((0, o+i, o+j) if k == 1 else (o-N+i, o+i, o+j, o-N+j)); cs.append(rings[k][1])
    v = np.array(v); g = s['gaze']; q = v - c; v = c + np.stack([q[:, 0]*math.cos(g) + q[:, 1]*math.sin(g), q[:, 1]*math.cos(g) - q[:, 0]*math.sin(g), q[:, 2]], -1)
    return v, fs, cs

# ------------------------------------------------------------------ wardrobe
SKIN = ['#4A2D1E', '#5A3622', '#6B4228', '#75472C', '#7F5033', '#8A5A3C', '#54321F', '#65402A', '#9A6A4A']
SOLID = ['#D2CDBF', '#DAD6CC', '#23304D', '#7A2A26', '#2F5B46', '#2A2A2E', '#B4884F', '#34608F', '#BF6C48', '#8AA3B3', '#CFA83C', '#5C6B4A', '#93616E']
TROUSER = ['#262B35', '#4A4238', '#1E1E21', '#776852', '#3C3A38', '#857D70']
DENIM = ['#2E3E5C', '#22304A', '#4A6387', '#1D222C']
N_WAX = 8

def look(r, female=None, outfit=None):
    female = r.random() < 0.46 if female is None else female
    skin = lin(r.choice(SKIN)); old = r.random() < 0.17
    if female:
        outfit = outfit or r.choices(['kaba', 'pagne', 'jeans', 'office', 'dress'], [27, 27, 22, 12, 12])[0]
        h = r.uniform(1.58, 1.74)
    else:
        outfit = outfit or r.choices(['shirt', 'tee', 'wax_shirt', 'shorts', 'boubou', 'office', 'jersey'], [20, 19, 18, 9, 10, 14, 10])[0]
        h = r.uniform(1.67, 1.87)
    w = r.triangular(0.90, 1.13, 0.96) + (0.05 if old else 0)
    return {'female': female, 'outfit': outfit, 'h': h, 'skin': skin, 'w': w, 'age': r.uniform(.6, 1) if old else 0.0}

def standing_joints(h, female, pose, r):
    k = h/1.75
    shx = (0.147 if female else 0.170)*k; hpx = (0.088 if female else 0.086)*k
    lean = r.uniform(-.016, .016) if pose in ('stand', 'carry') else 0.0        # weight on one leg
    J = {'pelvis': Vector((lean, 0, 0.93*k)), 'neck': Vector((lean*.3, 0.005, 1.48*k)), 'head': Vector((lean*.2, 0.027, 1.62*k)), 'pose': pose}
    for s, n in ((-1, 'L'), (1, 'R')):
        J['hip'+n] = Vector((lean + s*hpx, 0, 0.91*k)); J['sh'+n] = Vector((lean*.4 + s*shx, -0.012, 1.413*k))
        if pose == 'sit':
            J['hip'+n] = Vector((s*hpx, 0, 0.555)); J['knee'+n] = Vector((s*0.115, 0.43*k, 0.56)); J['ankle'+n] = Vector((s*0.12, 0.45*k + s*.015, 0.09))
            J['el'+n] = Vector((s*(shx+0.075), 0.055, 0.57+.235*k)); J['wr'+n] = Vector((s*0.125, 0.265*k, 0.57+.105*k))
        elif pose == 'walk':
            J['knee'+n] = Vector((s*hpx*1.0, 0.125*k if s > 0 else 0.03*k, (0.505 if s > 0 else 0.495)*k))
            J['ankle'+n] = Vector((s*hpx*.95, 0.245*k if s > 0 else -0.305*k, (0.105 if s > 0 else 0.165)*k))
            J['el'+n] = Vector((s*(shx+0.075), -0.11*s*k - .02, 1.135*k)); J['wr'+n] = Vector((s*(shx+0.055), (-0.13 if s > 0 else .235)*k, (0.905 if s > 0 else .945)*k))
        else:
            relaxed = (lean > 0) != (s > 0)
            J['knee'+n] = Vector((lean*.6 + s*hpx*1.12, 0.045 if relaxed else 0.012, 0.50*k))
            J['ankle'+n] = Vector((s*hpx*(1.32 if relaxed else 1.12), 0.05 if relaxed else -.01, 0.088*k))
            sw = r.uniform(-.01, .05)
            J['el'+n] = Vector((lean*.4 + s*(shx+0.066), -0.035, 1.135*k)); J['wr'+n] = Vector((lean*.3 + s*(shx+0.082), 0.035 + sw, 0.885*k))
    if pose == 'sit':
        J['pelvis'] = Vector((0, 0, 0.57)); J['neck'] = Vector((0, 0.03, 0.57+0.55*k)); J['head'] = Vector((0, 0.06, 0.57+0.69*k))
        for n, s in (('L', -1), ('R', 1)): J['sh'+n] = Vector((s*shx, 0.012, J['neck'].z - 0.055*k))
    if pose == 'carry':
        J['shR'].z += .02; J['elR'] = Vector((shx+0.225, 0.05, 1.525*k)); J['wrR'] = Vector((0.325, 0.06, J['head'].z + .075))
    return J

V = lambda p: np.asarray(p, np.float64)
_unit = lambda a: a/max(1e-9, np.linalg.norm(a))
LIN = lambda h: np.array(lin(h)[:3])

class Body:
    """Posed anatomy as distance functions (world metres) plus a list of finished mesh parts."""
    def __init__(self, r, L, J):
        self.r, self.L, self.J = r, L, {a: (V(b) if isinstance(b, Vector) else b) for a, b in J.items()}
        self.fem = L['female']; self.k = L['h']/1.75; self.w = L['w']; self.parts = []; self.skin_c = np.array(L['skin'][:3])
        P, N = self.J['pelvis'], self.J['neck']
        self.up = _unit(N - P - V((0, .005, 0))*(self.J.get('pose') is not None)); self.fy = _unit(np.cross(self.up, (1, 0, 0))); self.P = P
        self.fx = np.cross(self.fy, self.up)
        self.own = random.Random(int(L['h']*1e7)); self.base = ('F' if self.fem else 'M') + str(self.own.randrange(3)); self.field = base_field(self.base)
        self.g = (.85 if self.fem else 1.0)*self.k*(1 + (self.w-1)*.7)          # limb girth
        self.belly = max(0, self.w - 1.03)*.6 + .025*(L['age'] > 0)
        self.sit = self.J['kneeL'][2] > P[2] - 0.2
    # ---- frames
    def wide(self, zc): return 1 + (self.w - 1)*sstep(1.50, 1.38, zc)
    def tors(self, x, y, z):
        qx, qy, qz = x - self.P[0], y - self.P[1], z - self.P[2]
        zc = (qx*self.up[0] + qy*self.up[1] + qz*self.up[2])/self.k + .93; m = self.k*self.wide(zc)
        return (qx*self.fx[0] + qy*self.fx[1] + qz*self.fx[2])/m, (qx*self.fy[0] + qy*self.fy[1] + qz*self.fy[2])/m, zc
    def world(self, c):
        m = self.k*self.wide(c[:, 2])[:, None]
        return self.P + c[:, :1]*m*self.fx + c[:, 1:2]*m*self.fy + (c[:, 2:3]-.93)*self.k*self.up
    def torso(self, x, y, z):
        xc, yc, zc = self.tors(x, y, z)
        d = self.field(xc*100, (yc - HEAD_O[1])*100, (zc - HEAD_O[2])*100)/100
        if self.belly: d = smin(d, ell(xc, yc, zc, (0, .045, 1.05), (.115, .062 + self.belly, .12)), .07)
        return d*self.k
    def chest(self, x, y, z):
        xc, yc, zc = self.tors(x, y, z); return np.maximum(self.torso(x, y, z), np.maximum(zc + .55*yc - 1.512, zc - 1.507)*self.k)
    # ---- limbs
    UP = [(0, .050), (.18, .050), (.5, .042), (.85, .035), (1, .034)]; FORE = [(0, .034), (.25, .037), (.6, .029), (1, .0235)]
    def arm_pts(self, n, ease=0.0, t1=2.0, t0=0.0):
        """Tapered polyline shoulder->elbow->wrist between parameters t0..t1 (1 = elbow, 2 = wrist)."""
        a, b, c = self.J['sh'+n], self.J['el'+n], self.J['wr'+n]; out = []
        for t, rr in [(t, q) for t, q in self.UP] + [(1+t, q) for t, q in self.FORE[1:]]:
            out.append((t, rr))
        ts = sorted({t for t, _ in out if t0 < t < t1} | {t0, t1}); f = lambda t: np.interp(t, [o[0] for o in out], [o[1] for o in out])
        e = ease if callable(ease) else (lambda t: ease)
        return [tuple(float(q) for q in (a + (b-a)*t if t <= 1 else b + (c-b)*(t-1))) + (float(f(t)*self.g + e(t)),) for t in ts]
    def arm_at(self, n, t):
        a, b, c = self.J['sh'+n], self.J['el'+n], self.J['wr'+n]
        return (a + (b-a)*t, _unit(b-a)) if t <= 1 else (b + (c-b)*(t-1), _unit(c-b))
    LEG = [(0, .080), (.25, .075), (.6, .059), (.9, .048), (1, .047), (1.12, .046), (1.32, .051), (1.6, .041), (1.85, .031), (2, .030)]
    def leg_pts(self, n, ease=0.0, t1=2.0, t0=0.0):
        a, b, c = self.J['hip'+n], self.J['knee'+n], self.J['ankle'+n]
        back = _unit(np.cross(_unit(c-b), (1, 0, 0))); back = back if back[1] < 0 or back[2] < 0 else -back
        ts = sorted({t for t, _ in self.LEG if t0 < t < t1} | {t0, t1}); f = lambda t: np.interp(t, [o[0] for o in self.LEG], [o[1] for o in self.LEG])
        e = ease if callable(ease) else (lambda t: ease); bulge = lambda t: np.interp(t, [1, 1.3, 1.7, 2], [0, .014, .004, 0])*self.k
        return [tuple(float(q) for q in (a + (b-a)*t if t <= 1 else b + (c-b)*(t-1)) + back*bulge(t)) + (float(f(t)*self.g*(1.04 if self.fem else 1) + e(t)),) for t in ts]
    def leg_at(self, n, t):
        a, b, c = self.J['hip'+n], self.J['knee'+n], self.J['ankle'+n]
        return (a + (b-a)*t, _unit(b-a)) if t <= 1 else (b + (c-b)*(t-1), _unit(c-b))
    # ---- parts
    def add(self, v, f, mat, col, uv=None, nrm=None, ao=1.0, face_col=None):
        f = np.asarray(f); col = np.asarray(col, np.float64)
        if col.ndim == 1: col = np.tile(col, (len(v), 1))
        used = np.zeros(len(v), bool); used[f.ravel()] = True; idx = np.cumsum(used) - 1        # drop orphans
        self.parts.append(dict(v=np.asarray(v, np.float64)[used], f=idx[f], m=mat, c=col[used], uv=uv, n=None if nrm is None else np.asarray(nrm)[used], ao=ao, fc=face_col))
    def sculpt(self, fn, lo, hi, vox, tris, region=None, drop=None):
        v, q = sdf_mesh(fn, lo, hi, vox)
        if drop is not None: q = q[~drop(v[q].mean(1))]
        v, t = decimated(v, q, tris, region)
        return v, t, sdf_grad(fn, v, vox*.6)[0]
    def flush(self, mb):
        """Bake soft occlusion into the vertex colours, then hand everything to the MeshBuilder."""
        vs, fs, o = [], [], 0
        for p in self.parts:
            vs += p['v'].tolist(); fs += [[int(i)+o for i in f] for f in p['f']]; o += len(p['v'])
        tree = BVHTree.FromPolygons(vs, fs)
        g = [(math.sqrt(1-((i+.5)/14)**2)*math.cos(2.39996*i), math.sqrt(1-((i+.5)/14)**2)*math.sin(2.39996*i), (i+.5)/14) for i in range(14)]
        for p in self.parts:
            c = p['c']
            if p['ao']:
                n = p['n'] if p['n'] is not None else vertex_normals(p['v'], p['f']); a = np.ones(len(c))
                for i, (q, nn) in enumerate(zip(p['v'].tolist(), n.tolist())):
                    nv = Vector(nn)
                    if nv.length < .5: continue
                    t = nv.orthogonal().normalized(); b = nv.cross(t); s = Vector(q) + nv*.007; occ = 0; tot = 0
                    for gx, gy, gz in g:
                        h = tree.ray_cast(s, t*gx + b*gy + nv*gz, .30)[3]; tot += gz
                        if h is not None: occ += gz*(1 - h/.30)**.7
                    a[i] = 1 - occ/tot
                c = c*(1 - p['ao']*.78*(1 - a[:, None]))
            cc = c[p['f']]
            if p['fc'] is not None: cc = cc*p['fc'][:, None, None]
            mb.append_arrays(p['v'], p['f'], M(p['m']), cc, p['uv'], p['n'])

def vertex_normals(v, f):
    n = np.zeros_like(v); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; fn = np.cross(b-a, c-a)
    for j in range(f.shape[1]): np.add.at(n, f[:, j], fn)
    return n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

def trace(fn, o, d, far, off=0.0, unit=1.0):
    """Outside-in sphere trace: outermost surface point along each ray o + t*d."""
    t = np.full(len(o), float(far))
    for _ in range(60):
        p = o + d*t[:, None]; s = fn(p[:, 0], p[:, 1], p[:, 2]) - off
        t = np.maximum(t - np.clip(s*.8, -.02*unit, .05*unit), 0)
    return o + d*t[:, None]

def strip(rows, closed=True):
    """Quads between successive rows of points -> (verts, faces)."""
    n = len(rows[0]); v = np.concatenate(rows); f = []
    for r in range(len(rows)-1):
        for i in range(n if closed else n-1):
            j = (i+1) % n; f.append((r*n+i, r*n+j, r*n+n+j, r*n+n+i))
    return v, np.array(f)

def tube_np(pts, rad, seg=5, twist=None):
    pts = np.asarray(pts); rows = []
    for i, p in enumerate(pts):
        t = _unit(pts[min(i+1, len(pts)-1)] - pts[max(i-1, 0)]); s = _unit(np.cross(t, (0, 1, .1) if abs(t[2]) > .8 else (0, 0, 1))); u = np.cross(s, t)
        rr = rad[i] if hasattr(rad, '__len__') else rad
        rows.append(np.array([p + (s*math.cos(a) + u*math.sin(a))*rr for a in (2*math.pi*j/seg + (twist or 0)*i for j in range(seg))]))
    return strip(rows)

def wrinkle(x, y, z, k, seed, sx=9.0, sz=20.0, diag=0.0):
    """Ridged directional noise in [-1, 1]: soft creases."""
    p = np.stack([x*sx, y*sx, z*sz + np.abs(x)*diag], -1)
    a = vnoise(p, 1.0, seed); b = vnoise(p*2.1, 1.0, seed+3)
    return (1 - 2*np.abs(2*a - 1))*.7 + (b*2 - 1)*.4

# ------------------------------------------------------------------ hands and feet
FLEX = {'relax': ((8, 15, 9), (12, 18, 10), (16, 21, 12), (19, 22, 13)), 'grip': ((52, 66, 34), (56, 68, 36), (60, 68, 36), (62, 66, 36)), 'flat': ((6, 10, 6), (6, 12, 6), (8, 12, 6), (12, 14, 8))}

def hand_sdf(u, v, n, mode):
    """Hand in its own frame, cm: v along the fingers, u towards the thumb, n out of the palm."""
    d = cap(u, v, n, (0, -1.5, 0), (.2, 1.5, .05), 2.35, 2.25)
    kn = [(2.75, 9.0, .15), (.95, 9.6, 0), (-.85, 9.2, .05), (-2.45, 8.3, .25)]
    for (a, b, c), rr in zip(kn, (1.02, 1.02, .98, .92)): d = smin(d, cap(u, v, n, (a*.55, 1.8, .1), (a, b, c), 1.15, rr), 1.0)
    d = smax(d, -ell(u, v, n, (-.2, 5.5, 2.6), (2.0, 3.4, 1.7)), .8)                                  # hollow of the palm
    ln = [(4.3, 2.5, 2.1), (4.8, 2.9, 2.2), (4.4, 2.7, 2.2), (3.4, 2.0, 1.9)]; fan = (.045, .01, -.03, -.075)
    for i in range(4):
        p = kn[i]; a = 0; f = None; rs = [r_*(.90 if i == 3 else 1) for r_ in (.95, .80, .72, .55)]
        for j in range(3):
            a += math.radians(FLEX[mode][i][j]); q = (p[0] + fan[i]*ln[i][j], p[1] + math.cos(a)*ln[i][j], p[2] + math.sin(a)*ln[i][j])
            e = cap(u, v, n, p, q, rs[j], rs[j+1]); f = e if f is None else smin(f, e, .25); p = q
        d = smin(d, f, .35)
    th = [(1.9, 1.6, .6, 1.5), (3.3, 4.4, 1.5, 1.22), (3.75, 7.2, 1.9, .95), (3.65, 9.5, 2.1, .70)]
    if mode == 'grip': th = [(1.9, 1.6, .6, 1.5), (3.2, 4.4, 2.2, 1.25), (2.6, 6.6, 3.9, .98), (1.2, 7.8, 4.9, .75)]
    return smin(d, chain(u, v, n, th, .4), 1.0)

def foot_sdf(x, y, z):
    """Right foot, cm: big toe on -x, sole on z=0."""
    d = cap(x, y, z, (0, -.4, 12), (0, -.8, 5.0), 3.1, 3.3)
    d = smin(d, ell(x, y, z, (0, -3.3, 2.9), (3.0, 3.6, 3.0)), 1.8)
    d = smin(d, cap(x, y, z, (-.1, 0, 5.2), (-.2, 9, 2.7), 3.2, 2.4), 2.0)
    d = smin(d, ell(x, y, z, (.1, 11.6, 2.0), (4.3, 4.0, 1.9)), 1.6)
    d = smin(d, cap(x, y, z, (2.6, -1, 1.7), (3.2, 9, 1.6), 1.6, 1.6), 1.5)
    for a, b, c in zip((-2.3, -.2, 1.35, 2.7, 3.85), (18.0, 17.9, 17.0, 15.8, 14.4), (1.25, .92, .86, .80, .74)):
        d = smin(d, cap(x, y, z, (a*.95, 12.0, 1.9), (a, b - c, c), c*1.05, c), .5)
    return smax(d, -z, .5)

def outsole(x, y, z, z0, z1, grow=0.0, toe=0.0):
    d2 = np.minimum(np.minimum(cap(x, y, 0*z, (0, -3.4, 0), (.1, 5, 0), 3.5, 3.6), cap(x, y, 0*z, (.1, 5, 0), (.1, 12.5, 0), 3.6, 4.5)), cap(x, y, 0*z, (.1, 12.5, 0), (-.5, 14.8+toe, 0), 4.5, 3.9-.25*toe)) - grow
    return smax(d2, np.maximum(z - z1, z0 - z), .5)

_foot_cache = {}
def footwear(kind):
    """Canonical right foot parts: [(verts cm, tris, normals, slot)]; slots: skin, upper, sole."""
    if kind in _foot_cache: return _foot_cache[kind]
    out = []; lo, hi = (-7, -9, -1), (7, 21, 13)
    def mk(fn, tris, slot, vox=.35, drop=None):
        v, q = sdf_mesh(fn, lo, hi, vox)
        if drop: q = q[~drop(v[q].mean(1))]
        v, t = decimated(v, q, tris); out.append((v, t, sdf_grad(fn, v, .15)[0], slot))
    if kind in ('sneaker', 'leather'):
        toe = 1.2 if kind == 'leather' else 0; g = .0 if kind == 'leather' else .25; h = 1.3 if kind == 'leather' else 2.5
        def up(x, y, z):
            d = cap(x, y, z, (0, -1.2, 9.4), (0, -2.0, 4.0), 3.7 if kind == 'sneaker' else 3.5, 3.6)
            d = smin(d, cap(x, y, z, (0, -2.4, 3.4), (0, 5, 4.2), 3.7, 3.4), 1.5)
            d = smin(d, cap(x, y, z, (0, 2, 5.6), (-.1, 10, 3.1), 2.7, 2.6), 1.5)
            d = smin(d, ell(x, y, z, (0, 12.0 + toe*.4, 2.2), (4.3, 6.0 + toe, 2.9 if kind == 'sneaker' else 2.5)), 1.5)
            if kind == 'sneaker': d = smin(d, chain(np.abs(x), y, z, [(.9, 3.0, 8.5, .35), (1.3, 6, 6.7, .35), (1.4, 9.5, 5.0, .35)]), .3)
            return smax(smax(d, h*.6 - z, .3), z - (9.3 if kind == 'sneaker' else 8.0) - .12*y, .4)
        mk(up, 330, 'upper'); mk(lambda x, y, z: outsole(x, y, z, 0, h, g, toe), 130, 'sole')
    elif kind == 'flat':
        mk(foot_sdf, 330, 'skin', drop=lambda p: p[:, 1] > 11)
        mk(lambda x, y, z: smax(smax(foot_sdf(x, y, z) - .32, z - np.interp(y, [-6, 0, 6, 9.5, 11.5], [6.0, 3.6, 3.0, 3.2, 6.0]), .3), -z, .3), 300, 'upper')
    else:
        up = 1.7
        mk(lambda x, y, z: foot_sdf(x, y, z - up), 330, 'skin'); mk(lambda x, y, z: outsole(x, y, z, 0, up, .25), 84, 'sole')
        for a, b, c in (((-1.15, 14.2), (-2.6, 9.5), (-3.9, 5.0)), ((-1.15, 14.2), (1.6, 10.5), (3.7, 6.0))):
            q = np.array([(1-t)**2*np.array(a) + 2*t*(1-t)*np.array(b) + t*t*np.array(c) for t in np.linspace(0, 1, 6)])
            o = np.concatenate([q, np.full((6, 1), 1.0)], 1); p = trace(lambda x, y, z: foot_sdf(x, y, z - up), o, np.tile([0, 0, 1.0], (6, 1)), 11, .18, 100)
            p[0, 2] = up; p[-1, 2] = up + .2; v, f = tube_np(p, [.45, .6, .8, .8, .75, .7], 4); out.append((v, np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), None, 'upper'))
    _foot_cache[kind] = out
    return out

def put_feet(B, kind, upper, sole):
    for n, s in (('L', -1), ('R', 1)):
        a = B.J['ankle'+n]; sc = B.k*(.92 if B.fem else 1.0)/100; pose = B.J.get('pose'); yaw = -s*math.radians(9); pitch = 0
        if pose == 'walk': pitch = math.radians(-9 if s > 0 else 33); yaw *= .4
        cp, sp, cy, sy = math.cos(pitch), math.sin(pitch), math.cos(yaw), math.sin(yaw)
        for v, t, nr, slot in footwear(kind):
            def tf(q, vec=False):
                q = q*[s, 1, 1]
                if not vec: q = (q - [0, 0, 8.6 + (1.7 if kind == 'sandal' else 0)])*sc
                y, z = q[:, 1]*cp + q[:, 2]*sp, q[:, 2]*cp - q[:, 1]*sp
                q = np.stack([q[:, 0]*cy - y*sy, y*cy + q[:, 0]*sy, z], -1)
                return q if vec else q + a
            w = tf(v)
            if pose in ('stand', 'carry', 'sit'): w[:, 2] -= tf(np.array([[0, 5, 0.0]]))[0, 2]         # soles flat on the ground
            f = t if s > 0 else t[:, ::-1]
            if slot == 'skin': B.add(w, f, B.skin_mat, B.skin_c/SKIN_GAIN*(.93 + .25*sstep(1.4, .3, v[:, 2:3] - 1.7*(kind == 'sandal'))), uv=np.full((len(f), 3, 2), (.5, .008)), nrm=tf(nr, True))
            else: B.add(w, f, 'cloth', upper if slot == 'upper' else sole, nrm=None if nr is None else tf(nr, True))

def put_arms(B, t0):
    """Bare arm from under the sleeve hem (t0) to the fingertips."""
    pose = B.J.get('pose', 'ride')
    for n, s in (('L', -1), ('R', 1)):
        wr, el = B.J['wr'+n], B.J['el'+n]; d = _unit(wr - el); mode, ref = 'relax', V((-s*.35, 1, 0))
        if pose == 'sit': mode, ref = 'flat', V((-s, .15, 0)); d = _unit(V((0, 1, -.28)))
        elif pose == 'ride': ref = V((-s, 0, 0)); grip = wr[1] > .2 and abs(wr[0]) > .25; mode = 'grip' if grip else 'flat'; d = _unit(V((0, 1, -.12)))
        elif pose == 'carry' and s > 0: mode, ref = 'flat', V((0, 1, 0)); d = _unit(V((.02, 0, .9)))
        else: d = _unit(d*.75 + V((0, .02, -.35)))
        th = _unit(ref - d*np.dot(ref, d)); pn = np.cross(d, th)*(-s); sc = 100/(B.k*(.90 if B.fem else 1.0))
        pts = B.arm_pts(n, 0, 2.0, max(0, t0 - .12))
        def hand(x, y, z):
            q = (x - wr[0], y - wr[1], z - wr[2]); c = lambda a: (q[0]*a[0] + q[1]*a[1] + q[2]*a[2])*sc
            return hand_sdf(c(th), c(d), c(pn), mode)/sc
        fn = lambda x, y, z: smin(chain(x, y, z, pts, .015), hand(x, y, z), .02)
        P = np.array([p[:3] for p in pts] + [wr + d*.2*B.k + pn*.06, wr + d*.1 + th*.06, wr + d*.1 - pn*.03 - th*.05]); start = P[0]; ax = _unit((el if t0 < 1 else wr) - start)
        reg = lambda p: ((p - wr) @ d > .03).astype(int)
        v, t, nr = B.sculpt(fn, P.min(0) - .06, P.max(0) + .06, .0027, {0: int(130 + 130*(2-t0)), 1: 480}, reg, drop=lambda p: (p - start) @ ax < .004)
        palm = sstep(.2, .8, nr @ pn)*sstep(.02, .06, (v - wr) @ d); knuck = sstep(.3, .9, -nr @ pn)*np.exp(-((((v - wr) @ d) - .093*B.k)/.012)**2)
        c = B.skin_c[None]/SKIN_GAIN*(1 + palm[:, None]*np.array([.75, .72, .70]) - knuck[:, None]*.28)
        B.add(v, t, B.skin_mat, c, uv=np.full((len(t), 3, 2), (.5, .008)), nrm=nr)

def put_legs(B, t0):
    """Bare legs from under the hem (t0) to the ankle."""
    for n in 'LR':
        pts = B.leg_pts(n, 0, 2.0, max(0, t0 - .12)); fn = lambda x, y, z: chain(x, y, z, pts, .02)
        P = np.array([p[:3] for p in pts]); start = P[0]; ax = _unit(P[1] - P[0])
        v, t, nr = B.sculpt(fn, P.min(0) - .11, P.max(0) + .11, .008, int(120 + 130*(2-t0)), drop=lambda p: (p - start) @ ax < .006)
        B.add(v, t, B.skin_mat, B.skin_c/SKIN_GAIN, uv=np.full((len(t), 3, 2), (.5, .008)), nrm=nr)

# ------------------------------------------------------------------ garments
NECK = {'crew': ((0, -.012, 1.512), (.078, .088, .062)), 'vee': ((0, .02, 1.497), (.070, .098, .078)), 'scoop': ((0, .012, 1.500), (.108, .108, .088)), 'collar': ((0, .012, 1.507), (.066, .085, .066)), 'boat': ((0, .0, 1.507), (.122, .095, .072))}

class Garment:
    """An offset of the body with ease, drape and creases; knows how to unwrap and trim itself."""
    def __init__(self, B, ease=.011, hem=.86, sleeve=.62, s_ease=.012, neck='crew', drape=.5, crease=.010, seed=0, gown=None, arms=True, under=None):
        self.under = under; self.tuck = False
        self.B, self.ease, self.hem, self.sleeve, self.neck, self.drape, self.crease, self.seed, self.gown = B, ease, hem, sleeve, NECK[neck], drape, crease, seed, gown
        self.arms = {n: B.arm_pts(n, s_ease, sleeve) for n in 'LR'} if arms else {}
        self.ends = {n: B.arm_at(n, sleeve) for n in self.arms}
        fem = B.fem; hw, hd = _TP[fem]; bust = np.interp(1.27, _CR, hw), np.interp(1.27, _CR, hd) + (.030 if fem else .008)
        self.col = (bust[0]*(.98 if fem else .97), bust[1])
    def body(self, x, y, z):
        B = self.B; xc, yc, zc = B.tors(x, y, z); d = B.chest(x, y, z) - self.ease
        if self.drape:                                        # cloth falls from the chest instead of hugging the waist
            t = sstep(1.30, .92, zc); a = self.col[0]*(1 + (.24 if B.fem and not self.gown else -.02)*t); b = self.col[1]*(1 + .04*t); th = np.arctan2(yc/b, xc/a)
            g = (np.sqrt((xc/a)**2 + ((yc-.006)/b)**2) - 1)*b*B.k + .016*t*np.sin(th*7 + self.seed + 1.5*np.sin(th*2 + self.seed))*.5
            d = smin(d, np.maximum(g, (zc - 1.29)*B.k) + (1-self.drape)*.05, .06)
        if B.fem: d = smin(d, ell(xc, yc, zc, (0, .052, 1.245), (.128, .074, .105))*B.k - self.ease*.6, .05)      # cloth spans the bust instead of moulding it
        if self.under is not None: d = smin(d, np.maximum(self.under(x, y, z) - .007, (zc - 1.06)*B.k), .03)
        if self.tuck: d = d + .013*sstep(1.05, 1.012, zc)
        if self.crease:
            m = 1 - sstep(1.36, 1.44, zc)
            lap = sstep(1.12, .92, zc); pit = np.exp(-(((np.abs(xc) - .125)/.06)**2 + ((zc - 1.27)/.10)**2))
            d = d - self.crease*(wrinkle(xc, yc, zc, 1, self.seed, 5, 9, 16)*.55 + wrinkle(xc, yc, zc, 1, self.seed+7, 11, 4, 5)*.55*lap + wrinkle(xc, yc, zc, 1, self.seed+9, 4, 20, 34)*.7*pit)*m
        return d
    def sleeves(self, x, y, z):
        B = self.B
        d = np.full(np.shape(x), 9.0, np.float32)
        for n, pts in self.arms.items():
            o, ax = self.ends[n]; e = chain(x, y, z, pts, .02)
            t = (x-o[0])*ax[0] + (y-o[1])*ax[1] + (z-o[2])*ax[2]
            el = B.J['el'+n]; bend = np.exp(-((x-el[0])**2 + (y-el[1])**2 + (z-el[2])**2)/.075**2)
            e = e - self.crease*(.55 + .55*bend)*wrinkle(x, y, z, 1, self.seed+5, 7, 17, 26)*sstep(0, -.05, t)
            d = np.minimum(d, smax(e, t, .004))
        return d
    def __call__(self, x, y, z):
        B = self.B; xc, yc, zc = B.tors(x, y, z); d = self.body(x, y, z)
        d = smax(d, (self.hem - zc)*B.k, .006)
        if self.gown: d = smin(d, self.gown(x, y, z), .06)
        if self.arms:
            a = self.sleeves(x, y, z); m = sstep(1.27, 1.36, zc); d = np.minimum(d, a)*(1-m) + smin(d, a, .045)*m
        hole = ell(xc, yc, zc, *self.neck)*B.k; skin = B.torso(x, y, z)
        return smax(d, -np.maximum(hole, -(skin + .006)), .004)
    def hidden(self, p):
        B = self.B; xc, yc, zc = B.tors(p[:, 0], p[:, 1], p[:, 2])
        return (ell(xc, yc, zc, *self.neck) < -.004) & (B.torso(p[:, 0], p[:, 1], p[:, 2]) < -.003)
    def bounds(self):
        B = self.B; P = [B.world(np.array([[a, b, c]]))[0] for a in (-.3, .3) for b in (-.24, .24) for c in (self.hem - .02, 1.53)]
        for pts in self.arms.values(): P += [np.array(p[:3]) + e for p in pts for e in (-.09, .09)]
        if self.gown: P += [np.array(c) for c in self.gown.box]
        P = np.array(P); return P.min(0), P.max(0)
    def neck_ring(self, scale, off, nseg=30, a0=0.0, a1=2*math.pi):
        """Points of the garment surface along the neck opening scaled about its centre."""
        B = self.B; c, r = self.neck; out = []
        closed = a1 - a0 > 6.28; A = np.linspace(a0, a1, nseg, endpoint=not closed) + math.pi/2
        lo, hi = np.full(nseg, -1.45), np.full(nseg, .9)
        def P(phi):
            q = np.stack([c[0] + r[0]*scale*np.cos(phi)*np.cos(A), c[1] + r[1]*scale*np.cos(phi)*np.sin(A), c[2] + r[2]*scale*np.sin(phi)], -1)
            return B.world(q)
        f = lambda p: self.body(p[:, 0], p[:, 1], p[:, 2]) if not self.arms else smin(self.body(p[:, 0], p[:, 1], p[:, 2]), self.sleeves(p[:, 0], p[:, 1], p[:, 2]), .045)
        for _ in range(22):
            m = (lo+hi)/2; inside = f(P(m)) < 0; lo = np.where(inside, m, lo); hi = np.where(inside, hi, m)
        p = P((lo+hi)/2); return p + sdf_grad(lambda x, y, z: f(np.stack([x, y, z], -1)), p, .004)[0]*off

def ring_uv(p, fc, o, ax, rep, size):
    """Cylindrical UVs for corner points p (F x K x 3) around axis o, ax; continuous across the seam."""
    s = _unit(np.cross(ax, (0, 1, 0) if abs(ax[1]) < .8 else (0, 0, 1))); u = np.cross(s, ax); q = p - o
    a = np.arctan2(q @ s, q @ u)/(2*np.pi); ref = np.arctan2((fc - o) @ s, (fc - o) @ u)/(2*np.pi)
    a = a - np.round(a - ref[:, None]); return np.stack([a*rep, (q @ ax)/size], -1)

def seam(v, t, n, s):
    """Cut triangles along the zero line of the per-vertex scalar s, so two fabrics or grains meet on a clean seam."""
    s = np.where(np.abs(s) < 1e-5, 1e-5, s); side = s[t] > 0; mixed = side.any(1) & ~side.all(1); out = [t[~mixed]]; V_, N_ = [v], [n]; new = {}; cnt = len(v); add = []
    def cut(a, b):
        nonlocal cnt
        k = (min(a, b), max(a, b))
        if k not in new:
            f = s[a]/(s[a]-s[b]); f = min(max(f, .03), .97); V_.append((v[a] + (v[b]-v[a])*f)[None]); q = n[a] + (n[b]-n[a])*f; N_.append((q/max(np.linalg.norm(q), 1e-9))[None]); new[k] = cnt; cnt += 1
        return new[k]
    for tri in t[mixed]:
        p = [s[i] > 0 for i in tri]; o = next(i for i in range(3) if p[i] != p[(i+1) % 3] and p[i] != p[(i+2) % 3])
        a, b, c = int(tri[o]), int(tri[(o+1) % 3]), int(tri[(o+2) % 3]); ab, ac = cut(a, b), cut(a, c); add += [(a, ab, ac), (ab, b, c), (ab, c, ac)]
    if add: out.append(np.array(add))
    return np.concatenate(V_), np.concatenate(out), np.concatenate(N_)

def grain_uv(B, p, fc, size):
    """Fabric laid flat on the front and back with side seams: motifs keep their size and stay upright."""
    q = p.reshape(-1, 3) - B.P; h = q @ B.up; x = q[:, 0]; b = np.round(h/.03).astype(int); lo = b.min(); w = np.zeros(b.max()-lo+1)
    np.maximum.at(w, b-lo, np.abs(x)); w = np.maximum(w, .05)
    zz = np.arange(len(w)) + lo; c = np.polyfit(zz, w, 2 if len(w) > 14 else 1); A = np.polyval(c, h/.03) + max(0, (w - np.polyval(c, zz)).max()) + .012; u = A*np.arcsin(np.clip(x/A, -1, 1))
    if B.sit: h = h - np.where(h < .22, np.clip(p.reshape(-1, 3)[:, 1] - B.P[1] - .05, 0, B.J['kneeR'][1] + .05), 0)                # follow the lap, then the shins
    uv = np.stack([u, h], -1).reshape(p.shape[0], 3, 2)/size; uv[fc[:, 1] < B.P[1]] += [.37, 0]; return uv

def dress_up(B, g, mat, col, tris, vox=.0075, rep=5, size=.20, region=None):
    """Sculpt a garment, unwrap it and shade the inside of its openings."""
    lo, hi = g.bounds(); v, t, n = B.sculpt(g, lo, hi, vox, tris, region, drop=g.hidden)
    trunk = lambda q: g.body(q[:, 0], q[:, 1], q[:, 2]) if not g.gown else np.minimum(g.body(q[:, 0], q[:, 1], q[:, 2]), g.gown(q[:, 0], q[:, 1], q[:, 2]))
    def armhole(q, k):                                        # negative on the sleeve
        side = (-1 if k == 'L' else 1)*B.tors(q[:, 0], q[:, 1], q[:, 2])[0]
        return np.maximum(chain(q[:, 0], q[:, 1], q[:, 2], g.arms[k], .02) - trunk(q) + .004, .095 - side)
    if ':' in mat:
        for k in g.arms: v, t, n = seam(v, t, n, armhole(v, k))
        v, t, n = seam(v, t, n, v[:, 1] - B.P[1])
    p = v[t]; fc = p.mean(1); fn = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    uv = grain_uv(B, p, fc, size); dark = np.ones(len(t))
    for k, pts in g.arms.items():
        o, ax = g.ends[k]; m = armhole(fc, k) < 0
        uv[m] = ring_uv(p[m], fc[m], o, _unit(min(1.0, g.sleeve)*(B.J['el'+k] - B.J['sh'+k])), 2, size)
        if g.sleeve > 1.1: w_ = m & ((fc - B.J['el'+k]) @ ax > 0); uv[w_] = ring_uv(p[w_], fc[w_], o, ax, 2, size)
        dark[(np.abs((fc - o) @ ax) < .004) & (fn @ ax > .8) & (np.linalg.norm(fc - o, axis=1) < .11) & m] = .22
    low = g.gown.hem if g.gown else None
    if low is not None: dark[(fn[:, 2] < -.8) & (np.abs(fc[:, 2] - low) < .008)] = .22
    else: dark[(fn @ B.up < -.8) & (np.abs(B.tors(fc[:, 0], fc[:, 1], fc[:, 2])[2] - g.hem) < .01)] = .3
    B.add(v, t, mat, col, uv=uv if ':' in mat else None, nrm=n, face_col=dark)
    return v, t

def band(B, rows, mat, col, closed=True, rep=8, two=False):
    v, f = strip(rows, closed); n = len(rows[0]); m = len(rows)
    fi = np.arange(len(f)); w = n if closed else n-1; i, r = fi % w, fi // w
    uv = np.stack([np.stack([(i+a)/w*rep, (r+b)/max(1, m-1)*.25], -1) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    nr = vertex_normals(v, f[w:(m-2)*w] if m > 3 else f)      # flat tape, not a tube
    q = v - (v.mean(0) if closed else B.P + ((v - B.P) @ B.up)[:, None]*B.up)
    if np.sum(q*nr) < 0: nr = -nr
    if m > 3: nr[:n] = nr[n:2*n]; nr[-n:] = nr[-2*n:-n]
    B.add(v, f, mat, col, uv=uv if ':' in mat else None, nrm=nr)

def cuff(B, g, n, t, h, off, mat, col, seg=16):
    """Band around a sleeve at parameter t, h metres tall."""
    rows = []
    for dt, o_ in ((-h, .0005), (-h, off), (0, off), (.001, -.004)):
        o, ax = B.arm_at(n, t); o = o + ax*dt; s = _unit(np.cross(ax, (0, 1, 0))); u = np.cross(ax, s)
        a = np.linspace(0, 2*np.pi, seg, endpoint=False); d = np.cos(a)[:, None]*s + np.sin(a)[:, None]*u
        rows.append(trace(lambda x, y, z: chain(x, y, z, g.arms[n], .02), np.tile(o - ax*(.004 if dt >= 0 else 0), (seg, 1)), d, .16, 0) + d*o_ + (ax*.004 if dt >= 0 else 0))
    band(B, rows, mat, col, rep=3)

def neckband(B, g, w, off, mat, col, seg=30):
    band(B, [g.neck_ring(.985, -.003, seg), g.neck_ring(.99, off, seg), g.neck_ring(1 + w, off, seg), g.neck_ring(1.01 + w, -.001, seg)], mat, col, rep=8)

def front(B, fn, pts, off):
    """Project canonical (x, z) points of the chest onto a garment, from the front."""
    c = np.array([(x, .0, z) for x, z in pts]); o = B.world(c); return trace(fn, o, np.tile(B.fy, (len(o), 1)), .30, off)

def shirt_front(B, g, col, top, bottom, open_to=None):
    zs = np.linspace(top, bottom, 20); w = .0145; dk = col*.80
    band(B, [front(B, g, [(-w, z) for z in zs], .0005), front(B, g, [(-w, z) for z in zs], .0055), front(B, g, [(w, z) for z in zs], .0055), front(B, g, [(w, z) for z in zs], .0005)], 'cloth', col*.93, closed=False)
    for z in np.linspace(top - .035, bottom + .05, 6):
        c = front(B, g, [(0, z)], .0072)[0]; a = np.linspace(0, 2*np.pi, 7)[:-1]
        B.add(np.array([c + (B.fx*math.cos(t) + B.up*math.sin(t))*.0052 for t in a]), np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]), 'cloth', np.array([.75, .72, .66]) if col.mean() < .5 else np.array([.35, .33, .3]))

def pocket(B, g, col, x0=.045, x1=.112, z0=1.232, z1=1.318):
    xs = np.linspace(x0, x1, 5); rows = [front(B, g, [(x, z) for x in xs], .0075) for z in (z1, z1-.018, (z0+z1)/2, z0+.02)] + [front(B, g, [(x + ((x0+x1)/2-x)*.12, z0 + .012*abs((x-(x0+x1)/2))/(x1-x0)*2) for x in xs], .0075)]
    v, f = strip(rows, False); c = np.tile(col*.96, (len(v), 1)); c[:5] = col*.72; B.add(v, f, 'cloth', c)

def collar(B, g, col, tall=.030, leaf=.046, spread=.30):
    """Shirt collar: a stand around the neck and a folded leaf ending in two points."""
    A = np.linspace(spread*.5, 2*math.pi - spread*.5, 31); fr = np.minimum(A, 2*math.pi - A); sg = np.where(A < math.pi, 1.0, -1.0)
    d = np.stack([np.sin(A), np.cos(A), 0*A], -1); tip = sstep(.95, spread*.5, fr)
    z0 = 1.447 + .044*sstep(.15, 2.2, fr); rx, ry = .0665*(.92 if B.fem else 1.04), .0715*(.92 if B.fem else 1.04)
    def ring(z, off, drop=0): return B.world(np.stack([np.sin(A)*(rx + off), -.012 + np.cos(A)*(ry + off) + .10*(1.50 - z), z], -1))
    def rest(p, gap):                                          # lie on the shirt
        for _ in range(10):
            e = g(p[:, 0], p[:, 1], p[:, 2]); p = p + (B.up*.75 + d*.5)*np.clip(gap - e, 0, .02)[:, None]
        return p
    top = z0 + tall; rows = [ring(z0 - .010, .001), ring(top - .004, .0), ring(top, .0025), ring(top - .004, .0055)]
    fall = leaf*(.70 + .75*tip); mid = rest(ring(top - fall*.5, .012), .005); low = rest(ring(top - fall, .019), .005) + (B.fx[None]*sg[:, None]*.010 + 0)*tip[:, None]
    low = rest(low, .005); rows += [mid, low, low - d*.003 - B.up*.0035]
    band(B, rows, 'cloth', col, closed=False)

class Skirt:
    """Skirt or gown from `top` (canonical height) to `hem` (world z), with vertical folds; wraps the lap when seated."""
    def __init__(self, B, top, hem, a0, a1, b0, b1, folds=9, amp=.012, seed=0, power=1.0):
        self.B, self.top, self.hem, self.d, self.n, self.amp, self.seed, self.power = B, top, hem, (a0, a1, b0, b1), folds, amp, seed, power
        J = B.J; k = B.k; self.zt = B.world(np.array([[0, 0, top]]))[0][2]
        zz = np.linspace(0, 1.1, 45); f = lambda n: np.interp(zz, [J['ankle'+n][2]-.1, J['ankle'+n][2], J['knee'+n][2], J['hip'+n][2]], [J['ankle'+n][1]+.02, J['ankle'+n][1], J['knee'+n][1], J['hip'+n][1]])
        self.zz, yl, yr = zz, f('L'), f('R'); self.yc, self.ys = (yl+yr)/2, np.abs(yl-yr)/2
        self.legs = {n: B.leg_pts(n, .014, 1.9, .3) for n in 'LR'}
        if B.sit: self.box = [(-.36, -.24, hem - .03), (.36, J['kneeL'][1] + .22, self.zt + .02)]
        else:
            m = max(a1, b1 + self.ys.max())*B.k*max(1, B.w) + .07; self.box = [(-m, -m, hem - .03), (m, m, self.zt + .02)]
    def __call__(self, x, y, z):
        B = self.B; k = B.k; a0, a1, b0, b1 = self.d; wd = .5 + .5*B.w
        if B.sit:
            J = B.J; hx = abs(J['kneeR'][0]); H, K, A = J['hipR'], J['kneeR'], J['ankleR']; q = np.maximum(np.abs(x) - hx*.95, 0)
            s = 1.5*np.sin(np.abs(x)*52 + self.seed)
            d = cap(q, y, z, (0, H[1], H[2]+.005), (0, K[1], K[2]+.002), .098*B.g + .012, .075*B.g + .016)
            low = cap(q, y, z, (0, K[1] + .004, K[2]), (0, A[1] + .035, self.hem - .05), .074*B.g + .016, .085 + .25*(a1 - .15))
            th = np.arctan2(y - A[1], x); fold = sstep(K[2] - .03, self.hem, z)
            low = low - self.amp*fold*np.sin(th*self.n + self.seed) ; d = d - .0022*s*sstep(.05, .2, y)
            return smax(smin(d, low, .05), self.hem - z, .005)
        t = np.clip((self.zt - z)/(self.zt - self.hem), 0, 1); tt = np.power(t, self.power)
        a = (a0 + (a1-a0)*tt)*k*wd; spread = np.interp(z, self.zz, self.ys); yc = np.interp(z, self.zz, self.yc)
        b = np.maximum((b0 + (b1-b0)*tt)*k*wd, spread + .068*k*wd + .012)
        X, Y = x - B.P[0]*(1-t), y - yc*sstep(.05, .4, t); th = np.arctan2(Y/b, X/a)
        f = np.sin(th*self.n + self.seed + .8*np.sin(th*2 + self.seed) + t*.6)*.65 + np.sin(th*(self.n*2-3) + self.seed*2.1)*.35
        e = 2.3 - .3*t; d = (np.power(np.power(np.abs(X)/a, e) + np.power(np.abs(Y)/b, e), 1/e) - 1)*np.minimum(a, b)
        d = d - self.amp*sstep(.05, .75, t)*f
        for n in 'LR': d = smin(d, chain(x, y, z, self.legs[n]), .05)            # a stride never pierces the cloth
        return smax(np.maximum(d, z - self.zt), self.hem - z, .005)

def ring_at(B, fn, z, off, seg=36, dz=0.0):
    a = np.linspace(0, 2*np.pi, seg, endpoint=False); c = np.array([0, (B.J['ankleL'][1] + B.J['ankleR'][1])/2 if not B.sit else B.J['ankleR'][1] - .02, z])
    if not B.sit: c[1] = float(np.interp(z, fn.zz, fn.yc)) if hasattr(fn, 'zz') else c[1]
    d = np.stack([np.cos(a), np.sin(a), 0*a], -1); p = trace(fn, np.tile(c, (seg, 1)), d, .75, off); p[:, 2] += dz; return p

class Bottom:
    """Skirt or wrapped pagne joined to the hips, worn under or over a top."""
    def __init__(self, B, skirt, waist=1.02, ease=.008): self.B, self.s, self.waist, self.ease = B, skirt, waist, ease; self.arms = {}; self.hem = skirt.hem
    def body(self, x, y, z):
        B = self.B; zc = B.tors(x, y, z)[2]
        d = smin(np.maximum(B.torso(x, y, z) - self.ease + .30*np.maximum(.88 - zc, 0)*(not B.sit), ((.84 if B.sit else .76) - zc)*B.k), self.s(x, y, z), .07); return smax(d, (zc - self.waist)*B.k, .006)
    __call__ = body
    gown = property(lambda self: self.s)
    def hidden(self, p): return np.zeros(len(p), bool)
    def bounds(self):
        P = np.array([self.B.world(np.array([[a, b, c]]))[0] for a in (-.29, .29) for b in (-.24, .24) for c in (.84, self.waist + .02)] + [np.array(q) for q in self.s.box]); return P.min(0), P.max(0)

def trousers(B, mat, col, fit=.012, cuff_t=1.93, waist=1.02, tris=1250, flare=0.0, short=False, seed=0):
    B_ = B; J = B.J; t1 = .86 if short else 2.0
    base = lambda t: np.interp(t, [a for a, _ in B.LEG], [b for _, b in B.LEG])*B.g*(1.04 if B.fem else 1)
    e = (lambda t: fit + .020*sstep(.3, .9, t)) if short else (lambda t: max(fit*.7, fit + (np.interp(t, [0, .5, 1, 1.4, 2], [.076, .062, .050, .047, .044]) + flare*sstep(1, 2, t))*B.k - base(t)))
    pts = {n: B.leg_pts(n, e, t1) for n in 'LR'}
    if not short:
        for n in 'LR':
            o, ax = B.leg_at(n, 2.0); q = o + ax*.030*B.k; pts[n].append(tuple(float(c) for c in q) + (pts[n][-1][3]*1.03,))
    ends = {n: (np.array(pts[n][-1][:3]), B.leg_at(n, min(t1, 2.0))[1]) for n in 'LR'}
    def fn(x, y, z):
        zc = B.tors(x, y, z)[2]; d = None
        for n in 'LR':
            o, ax = ends[n]; q = chain(x, y, z, pts[n], .03); t = (x-o[0])*ax[0] + (y-o[1])*ax[1] + (z-o[2])*ax[2]
            kn = np.exp(-(((x-J['knee'+n][0])**2 + (y-J['knee'+n][1])**2 + (z-J['knee'+n][2])**2)/.11**2)); an = 0 if short else sstep(-.20, -.02, t)
            q = q - (.0030 + .0060*kn)*wrinkle(x, y, z, 1, seed, 8, 24, 14) - .0075*an*wrinkle(x, y, z, 1, seed+2, 6, 40, 10)
            q = smax(q, t, .004); d = q if d is None else smin(d, q, .012)
        xc = np.abs(B.tors(x, y, z)[0]); p = np.maximum(np.maximum(B.torso(x, y, z) - .010 + .30*np.maximum(.90 - zc, 0)*(not B.sit), (.845 - (0 if B.sit else .085)*sstep(.03, .11, xc) - zc)*B.k), (zc - 1.10)*B.k)
        return smax(smin(d, p, .06), (zc - waist)*B.k, .005)
    P = np.array([p[:3] for n in 'LR' for p in pts[n]] + [B.world(np.array([[a, b, waist]]))[0] for a in (-.2, .2) for b in (-.18, .18)])
    v, t, n = B.sculpt(fn, P.min(0) - .13, P.max(0) + .10, .0075, tris)
    p = v[t]; fc = p.mean(1); fnm = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0]); fnm /= np.maximum(np.linalg.norm(fnm, axis=1, keepdims=True), 1e-12)
    uv = ring_uv(p, fc, B.P, B.up, 7, .16); dark = np.ones(len(t))
    for nm, s in (('L', -1), ('R', 1)):
        o, ax = ends[nm]; m = (np.sign(fc[:, 0] - B.P[0]) == s) & (B.tors(fc[:, 0], fc[:, 1], fc[:, 2])[2] < .86); uv[m] = ring_uv(p[m], fc[m], o, -_unit(o - np.array(pts[nm][0][:3])), 3, .16)
        dark[m & (fnm @ ax > .8) & (np.abs((fc - o) @ ax) < .006)] = .2
    c = np.tile(col, (len(v), 1))
    if 'denim' in mat:                                            # worn thighs and knees
        for nm in 'LR':
            o, _ = B.leg_at(nm, .62); c *= 1 + .45*np.exp(-(((v - o - [0, .07, 0])/[.05, .06, .17])**2).sum(1))[:, None]
    B.add(v, t, mat, c, uv=uv if ':' in mat else None, nrm=n, face_col=dark); return fn

def belt(B, fn, col, z=1.005, buckle=True):
    fn = fn or (lambda x, y, zz: B.torso(x, y, zz) - .010)
    a = np.linspace(0, 2*np.pi, 28, endpoint=False); rows = []
    for dz, off in ((-.0165, .0005), (-.016, .0055), (.013, .0055), (.0135, -.004)):
        o = B.world(np.stack([0*a, 0*a, 0*a + z + dz], -1)); d = np.cos(a)[:, None]*B.fx + np.sin(a)[:, None]*B.fy
        rows.append(trace(fn, o, d, .3, off))
    band(B, rows, 'cloth', col)
    if buckle:
        q = front(B, fn, [(-.02, z-.014), (.02, z-.014), (.02, z+.014), (-.02, z+.014)], .008); B.add(q, np.array([[0, 1, 2, 3]]), 'metal', np.array([.55, .5, .4]))

# ------------------------------------------------------------------ hair and headwear (head space, centimetres)
HAIR = np.array([.012, .009, .008]); GREY = np.array([.13, .13, .135])

def put_head(B, kind, shape, puff=0.0, cover=()):
    h = head(B.base); J = B.J; b = sstep(-9.5, -17, h.v[:, 2])[:, None]
    def place(v, blend=None):
        a = J['head'] + v/100*B.k*1.035*np.array([1 + (B.w-1)*.35, 1, 1])
        if blend is None: return a
        return a*(1-blend) + B.world(v/100 + HEAD_O)*blend
    B.place = place; B.shape = shape; B.skin_mat = 'skin:' + B.base + kind[1:]
    v = h.v + h.n*(puff*sstep(0, .9, h.hair)[:, None]); w = place(morph(v, shape), b); t = h.t
    c = w[t].mean(1); gone = h.v[t].mean(1)[:, 2] < -29
    for g in cover:
        xc, yc, zc = B.tors(c[:, 0], c[:, 1], c[:, 2]); gone |= (g.body(c[:, 0], c[:, 1], c[:, 2]) < -.003) & (ell(xc, yc, zc, *g.neck) > .012) & (zc < 1.50)
    t = t[~gone]; uv = h.uv[t].copy(); uv[..., 0] += (uv[..., 0].max(1, keepdims=True) - uv[..., 0] > .5); uv[h.v[t][..., 2] < -16] = (.5, .008)
    B.add(w, t, B.skin_mat, B.skin_c/SKIN_GAIN, uv=uv, nrm=vertex_normals(w, h.t)*.35 + h.n*.65, ao=.7)
    for s in (-1, 1):
        ev, ef, ec = eyeball(shape, s, B.fem); e = np.array([(f + (f[2],))[:4] if len(f) == 3 else f for f in ef]); ec = np.array(ec)
        tri = np.concatenate([e[:, [0, 1, 2]], e[len(ef)//6:, :][:, [0, 2, 3]]]); cc = np.concatenate([ec, ec[len(ef)//6:]])
        vv = place(ev)[tri].reshape(-1, 3); nn = (ev - ev.mean(0)); nn = ev - np.array([s*(EYE[0]+shape['eyex']), EYE[1], EYE[2]]); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        shade_ = 1 - .45*sstep(.25, .62, ev[tri].reshape(-1, 3)[:, 2])[:, None]                     # shadow of the upper lid
        B.add(vv, np.arange(len(vv)).reshape(-1, 3), 'eye', np.repeat(cc, 3, 0)*shade_, nrm=nn[tri].reshape(-1, 3), ao=0)
    if B.fem:                                                    # lashes
        ax = np.linspace(2.0, 4.72, 9); zu, _ = lid_curves(ax, FACES[B.base]); y = EYE[1] + np.sqrt(np.maximum((EYE_R+.17)**2 - (ax-EYE[0])**2 - zu**2, .02))
        for s in (-1, 1):
            a = np.stack([s*ax, y, zu], -1); ln = .16 + .20*np.linspace(0, 1, 9); bb = a + np.stack([s*.30*(ax-3.0)*ln*1.6, ln*.95, ln*.62], -1)
            vv, f = strip([place(morph(a, shape)), place(morph(bb, shape))], False); B.add(vv, f, 'cloth', np.array([.010, .008, .008]), ao=0)

def shell(B, fn, lo, hi, vox, tris, mat, col, rep=6, size=6.0, inner=.35, nrm=True):
    """Hair or headwear volume over the skull; faces buried in the head are dropped."""
    bf = base_field(B.base); v, q = sdf_mesh(fn, lo, hi, vox); m = v[q].mean(1); q = q[bf(m[:, 0], m[:, 1], m[:, 2]) > -inner]
    v, t = decimated(v, q, tris); n = sdf_grad(fn, v, vox*.6)[0]; p = v[t]; fc = p.mean(1)
    uv = ring_uv(p, fc, V((0, -1.5, 0)), V((0, 0, 1)), rep, size); w = B.place(morph(v, B.shape)); cc = col(v, n) if callable(col) else col
    B.add(w, t, mat, cc, uv=uv if ':' in mat else None, nrm=n if nrm else None, ao=.8); return v

def turban(B, style, mat, col, seed):
    bf = base_field(B.base); r = random.Random(seed); tilt = r.choice((-1, 1))
    def fn(x, y, z):
        d = bf(x, y, z) - .75
        s = z*.92 + y*.10 + np.abs(x + tilt*(y*.35))*.34; f = np.abs(np.sin(s*math.pi/2.5 + .6*np.sin(x*.4 + seed)))
        d = d - .55*f*sstep(1.0, 4.0, z + 2) - .25
        low = np.interp(y, [-10, -6.5, -2.5, 1.0, 4.5, 8.5], [-3.6, -2.6, .4, 2.0, 4.0, 5.3]); d = smax(d, low - z, .5)
        def fold(cx, cy, cz, amp, k): return amp*np.abs(np.sin(np.arctan2(x-cx, y-cy)*k + (z-cz)*.55))
        if style == 'top': e = ell(x, y, z, (0, -1.6, 11.6), (5.6, 5.4, 3.0)) - fold(0, -1.6, 11.6, .6, 2.5); d = smin(d, e, 1.6)
        elif style == 'tall': e = ell(x, y, z, (0, -5.6, 9.4), (7.0, 6.8, 4.9)) - fold(0, -5.6, 9.4, .55, 3); d = smin(d, e, 2.0)
        elif style == 'back': e = ell(x, y, z, (0, -11.2, 5.0), (5.0, 4.4, 5.2)) - fold(0, -11, 5, .45, 3); d = smin(d, e, 1.4)
        elif style == 'knot':
            sx = np.abs(x); e = ell(sx*.9 + (z-10.5)*.35, y, z*.94 - sx*.25, (3.2, 6.4, 9.3), (3.3, 1.5, 2.1)) - .25*np.sin(sx*3); d = smin(d, e, .7); d = smin(d, ell(x, y, z, (0, 7.2, 9.6), (1.4, 1.5, 1.5)), .4)
        elif style == 'kata':
            q = np.sqrt((np.sqrt(x*x + (y+.8)**2) - 5.2)**2 + (z-13.6)**2) - 2.0 - .22*np.sin(np.arctan2(y+.8, x)*14 + z*1.6); d = smin(d, q, .5)
        return d
    top = {'top': 16, 'tall': 16, 'back': 14, 'knot': 15.5, 'kata': 17}[style]
    shell(B, fn, (-10, -18, -5), (10, 11.5, top), .32, 820, mat, col, rep=4, size=15)

def afro(B, vol, seed, tris=1000, grey=False, flat=False):
    bf = base_field(B.base)
    def fn(x, y, z):
        q = 1 - vol*.72/np.maximum(np.sqrt(x*x + y*y + z*z), 5); p = np.stack([x*q, y*q, z*q], -1)
        h = hairline(p, B.fem); g = sstep(-.3, 2.2, h)*(sstep(.5, 6.5, z) if flat else 1)
        P = np.stack([x, y, z], -1); lump = vnoise(P, .85, seed)*.9 + vnoise(P, 1.9, seed+1)*.5 - .7
        return bf(x, y, z) - vol*g - lump*min(.55, vol*.35)*g + 1.1*(1-g)
    m = vol + 1.2; c = GREY if grey else HAIR
    shell(B, fn, (-8.5-m, -11-m, -7), (8.5+m, 10+m, 12.5+m), .3, tris, 'hair:curl', lambda v, n: c*2.2*(.75 + .5*vnoise(v, 1.9, seed+1))[:, None], rep=9, size=5.5)

def braids(B, length, seed, cloth=None, n=28, col=HAIR):
    """Box braids: tapered plaited strands hung from the scalp, kept clear of neck and shoulders."""
    r = random.Random(seed); h = head(B.base); bf = base_field(B.base); k = B.k
    for ring_, (count, z0) in enumerate(((n, 3.0), (n//2, 7.0))):
        for i in range(count):
            a = math.pi*(.40 + 1.20*(i + .5*ring_ + r.uniform(-.25, .25))/count)          # ear to ear round the back; 0 = front
            d = np.array([[math.sin(a), math.cos(a), 0]]); s = trace(lambda x, y, z: bf(x, y, z), np.array([[0, -1.5, z0 + 1.2*abs(math.cos(a/2))]]), d, 13, .35, 100)[0]
            L = length*r.uniform(.9, 1.06) + (z0-3); pts = []; q = s.copy(); vel = np.array([d[0][0]*.9, d[0][1]*.9, -.15])
            for j in range(8):
                pts.append(q.copy()); vel = vel*.42 + np.array([0, 0, -1.0]); q = q + vel/np.linalg.norm(vel)*L/7
                for _ in range(3):
                    g, dv = sdf_grad(bf, q[None], .4); q = q + g[0]*max(0, (.75 if q[2] > -11 else 1.9) - dv[0])
            w = np.array(pts); W = B.place(w)
            if cloth is not None:
                for _ in range(4):
                    gr, dv = sdf_grad(cloth, W, .004); W[2:] += (gr*np.clip(.009 - dv, 0, .03)[:, None])[2:]
            rad = np.array([.55, .62, .57, .60, .55, .55, .48, .28])/100*k
            v, f = tube_np(W, rad, 4, .8); c = np.tile(col*2.0, (len(v), 1))*(np.array([1.0, .55])[(np.arange(len(v))//4) % 2])[:, None]
            B.add(v, f, 'hair:braid', c, uv=np.tile(np.array([[0, 0], [1, 0], [1, 1], [0, 1.0]]), (len(f), 1, 1)))

def bun(B, seed, pos=(0, -10.3, 6.5), r_=(4.1, 3.6, 3.9)):
    def fn(x, y, z): 
        t = np.arctan2(z-pos[2], x-pos[0]); return ell(x, y, z, pos, r_) - .32*np.abs(np.sin(t*2.5 + np.sqrt((x-pos[0])**2 + (z-pos[2])**2)*1.9))
    shell(B, fn, (pos[0]-6, pos[1]-6, pos[2]-6), (pos[0]+6, pos[1]+6, pos[2]+6), .25, 420, 'hair:braid', HAIR*2.0, rep=5, size=2.5, inner=1.5)

def caps(B, kind, col, mat='cloth'):
    bf = base_field(B.base)
    if kind == 'cap':
        low = lambda y: np.interp(y, [-9, -3, 2, 8], [.6, 2.2, 3.6, 4.6])
        def fn(x, y, z):
            d = smax(bf(x, y, z*.97) - .75 - .25*sstep(6, 11, z), low(y) - z, .3)
            q = np.sqrt((x/6.9)**2 + (np.maximum(y - 5.8, 0)/8.6)**2) - 1; zc = 5.0 - .035*x*x*.9 - .10*(y-8)
            return smin(d, np.maximum(np.maximum(q*6, np.abs(z - zc) - .22), 6.0 - y), .25)
        shell(B, fn, (-9.5, -12, -.5), (9.5, 16, 14), .26, 900, mat, lambda v, n: col*(1 - .35*((v[:, 1] > 9.2) & (n[:, 2] < 0)))[:, None])
        zz = np.linspace(8, 15, 141); top = zz[np.argmax(fn(0*zz, 0*zz - 1.2, zz) > 0)]; a = B.place(morph(np.array([[0, -1.2, top - .15]]), B.shape)); v, f = tube_np(np.array([a[0], a[0] + [0, 0, .006]]), [.007, .004], 7); B.add(v, f, mat, col*.8)
    else:                                                          # kufi / chechia
        def fn(x, y, z):
            rr = (np.sqrt((x/7.75)**2 + ((y+1.3)/9.6)**2) - 1)*7.7 + .055*(z-5); return smax(smax(rr, z - 12.9 + .02*(x*x+y*y)*.3, 1.2), np.interp(y, [-9, 0, 8], [1.2, 3.2, 5.4]) - z, .3)
        shell(B, fn, (-9.5, -13, 0), (9.5, 10.5, 14.5), .28, 520, mat, col, rep=6, size=11)

def helmet(B, col):
    bf = base_field(B.base)
    def fn(x, y, z):
        d = smin(ell(x, y, z, (0, -1.0, 3.0), (10.2, 11.8, 10.6)), bf(x, y, z) - 2.2, 1.5)
        face = np.maximum(np.maximum(3.2 + .05*x*x - y, z - 5.6), -(z + 14)); return smax(smax(d, -face, .8), -5.4 + .28*np.maximum(-y - 2, 0) - z, .8)
    shell(B, fn, (-12, -14.5, -7), (12, 13, 15), .4, 900, 'car_gloss', lambda v, n: np.where((np.abs(v[:, :1]) < 1.6) & (v[:, 2:3] > 2), .75, 1)*col + 0, inner=1.2)

def earrings(B, col, big):
    for s in (-1, 1):
        c = B.place(morph(np.array([[s*7.15, -.75, -3.5]]), B.shape))[0]; R = (.015 if big else .0042)*B.k
        a = np.linspace(0, 2*np.pi, 13 if big else 7); v, f = tube_np(np.array([c + [0.002*s, math.sin(t)*R, -R + math.cos(t)*R] for t in a]), .0011 if big else .0024, 4); B.add(v, f, 'metal', col, ao=0)

def glasses(B):
    c = np.array([.02, .018, .017]); P = lambda q: B.place(np.array(q, float))
    for s in (-1, 1):
        a = np.linspace(0, 2*np.pi, 17); q = [[s*(3.2 + 2.35*np.sign(math.cos(t))*abs(math.cos(t))**.75), 9.45 - .10*(3.2+2.35*math.cos(t)) - .03*(3.2+2.35*math.cos(t))**2, -.25 + 1.75*np.sign(math.sin(t))*abs(math.sin(t))**.8] for t in a]
        v, f = tube_np(P(q), .0013, 4); B.add(v, f, 'cloth', c, ao=0); v, f = tube_np(P([[s*5.55, 7.95, .5], [s*7.0, 5.0, .6], [s*7.55, .4, .6], [s*7.4, -1.6, -.4]]), .0013, 4); B.add(v, f, 'cloth', c, ao=0)
    v, f = tube_np(P([[-.9, 9.35, .3], [0, 9.6, .5], [.9, 9.35, .3]]), .0012, 4); B.add(v, f, 'cloth', c, ao=0)

# ------------------------------------------------------------------ printed cloth (tileable, generated)
def _tile(W): 
    u, v = np.meshgrid((np.arange(W)+.5)/W, (np.arange(W)+.5)/W); return u, v
def _wrap(a): return a - np.round(a)

def paint_wax(arg, W=512):
    """Wax / ndop / toghu inspired prints. Every design tiles; hard dye edges with fine crackle."""
    u, v = _tile(W); P = np.stack([u.ravel(), v.ravel(), 0*u.ravel()], -1); L_ = lambda h: np.array(lin(h)[:3]); aa = 1.6/W
    img = np.zeros((W, W, 3)); ink = lambda m, h: img.__setitem__(slice(None), img*(1-m[..., None]) + L_(h)*m[..., None])
    E = lambda d, w=aa: sstep(w, -w, d)                                       # d<0 inside
    def cells(n, stagger=True):                                              # local polar coords on a brick grid
        y = v*n; row = np.floor(y); x = u*n + (.5*(row % 2) if stagger else 0); return x - np.floor(x) - .5, y - row - .5, (np.floor(x) + row*3)
    if arg == '0':                                                           # concentric medallions
        img[:] = L_('#12386B'); x, y, _ = cells(2); r = np.hypot(x, y); t = np.arctan2(y, x)
        ink(E(r - .46), '#F0E6CC'); ink(E(r - .425), '#D9861F'); ink(E(r - .33 - .025*np.cos(t*16)), '#12386B'); ink(E(r - .25), '#F0E6CC'); ink(E(r - .20 - .035*np.cos(t*8)), '#9E2B25'); ink(E(r - .075), '#F2C23A')
        q = np.hypot(_wrap(u*2*1 + .5*(np.floor(v*2) % 2)) , _wrap(v*2)); ink(E(np.abs(np.hypot(_wrap(u*8), _wrap(v*8)) - .16) - .04)*(r > .48), '#F2C23A')
    elif arg == '1':                                                         # overlapping feather scales
        img[:] = L_('#0E5A4C'); n = 4
        for row in range(2*n, -1, -1):
            cy = row/(2*n); yy = v - cy; x = _wrap((u + (.5/n if row % 2 else 0))*n)/n
            for off in (0, 1, -1):
                r = np.hypot(x, yy + off)*n; m = E(r - .60, aa*n)*(yy + off > -.62/n)
                for lim, h in ((.60, '#F3E8CE'), (.55, '#0E5A4C' if row % 2 else '#B5442C'), (.42, '#F0B62E'), (.35, '#1D2A3A'), (.20, '#F3E8CE'), (.12, '#B5442C')): ink(m*E(r - lim, aa*n), h)
    elif arg == '2':                                                         # ndop: indigo and white resist geometry
        img[:] = L_('#1B2A5C'); x, y, i = cells(2, False); a = np.abs(x) + np.abs(y)
        for lo, hi in ((.40, .45), (.27, .31), (.10, .15)): ink(E(np.abs(a - (lo+hi)/2) - (hi-lo)/2), '#EDE9DC')
        ink(E(np.hypot(x, y) - .055), '#EDE9DC'); c = np.hypot(np.abs(x) - .5, np.abs(y) - .5); ink(E(np.abs(c - .15) - .02), '#EDE9DC'); ink(E(c - .07), '#EDE9DC')
        dots = np.hypot(_wrap(u*24), _wrap(v*24)); ink(E(dots - .22, .06)*((a > .33) & (a < .38) | (a > .18) & (a < .24)), '#EDE9DC')
    elif arg == '3':                                                         # hibiscus with leaves
        img[:] = L_('#E9A21F'); x, y, i = cells(2); r = np.hypot(x, y); t = np.arctan2(y, x) + i*.7
        lt = t + .63; ink(E(r - .47*np.abs(np.cos(lt*2.5))**.6)*(r > .1), '#1D5B3A'); ink(E(np.abs(np.sin(lt*2.5)) - .06, .04)*E(r - .43)*(r > .3), '#E9A21F')
        pt = np.abs(np.cos(t*2.5))**.5; ink(E(r - .37*pt - .03), '#F4E9D2'); ink(E(r - .345*pt - .02), '#A3232B'); ink(E(np.abs(np.sin(t*5)) - .10 - .1*r, .05)*E(r - .28*pt)*(r > .1), '#E86A4A'); ink(E(r - .085), '#F2C23A'); ink(E(r - .04), '#5B1720')
        ink(E(np.hypot(_wrap(u*10), _wrap(v*10)) - .13, .03)*(r > .44), '#A3232B')
    elif arg == '4':                                                         # zigzag bands and seeds
        img[:] = L_('#5A1F56'); z = v*4 + np.abs(_wrap(u*4))*1.0; b = z - np.floor(z); k = np.floor(z) % 4
        for lo, hi, h in ((.0, .42, '#E3A32B'), (.06, .36, '#7A1F3D'), (.14, .28, '#F2E7CF')): ink(E(np.maximum(lo - b, b - hi), .02), h)
        ink(E(np.hypot(_wrap(u*16), (b - .70)*4) - .27, .06), '#E8732C')
    elif arg == '5':                                                         # toghu: black velvet, bright embroidery
        img[:] = L_('#101014'); x, y, i = cells(2, False); a = np.maximum(np.abs(x), np.abs(y)); r = np.hypot(x, y); t = np.arctan2(y, x)
        ink(E(np.abs(a - .455) - .017), '#D98A1F'); ink(E(np.abs(a - .405) - .010), '#F0E9D8'); s8 = r*(1 + .28*np.cos(t*8)); ink(E(np.abs(s8 - .27) - .022), '#C4271F'); ink(E(np.abs(s8 - .20) - .013), '#F0E9D8'); ink(E(np.abs(s8 - .13) - .018), '#E3A32B'); ink(E(r - .05), '#C4271F')
        st = .82 + .18*np.sin((u+v)*W*.9); img *= st[..., None]
    elif arg == '6':                                                         # small leaves, two-tone
        img[:] = L_('#C8502B'); x, y, i = cells(5); an = i*1.9; X, Y = x*np.cos(an) + y*np.sin(an), y*np.cos(an) - x*np.sin(an); lf = np.abs(Y) - .17*np.maximum(0, 1 - (X/.42)**2)
        ink(E(lf - .03, .012), '#2B1512'); ink(E(lf, .012), '#F3DFB4'); ink(E(np.maximum(np.abs(Y) - .012, np.abs(X) - .34), .01), '#2B1512'); ink(E(np.maximum(lf + .05, np.abs(np.sin((X + np.abs(Y))*28)) - .35), .02), '#1F6E6A')
    elif arg == '7':                                                         # rings on turquoise
        img[:] = L_('#0C7C86'); x, y, i = cells(3); r = np.hypot(x, y); t = np.arctan2(y, x)
        ink(E(r - .42 - .03*np.cos(t*12)), '#F4EAD0'); ink(E(r - .36), '#16243F'); ink(E(np.abs(r - .27) - .035)*(np.cos(t*10) > -.3), '#F08A2C'); ink(E(r - .17), '#F4EAD0'); ink(E(r - .11), '#C23A2E'); sp = np.hypot(np.abs(x) - .5, y); ink(E(sp - .07), '#F2C23A')
    elif arg in ('stripe', 'check'):                                          # shirtings: tint x vertex colour
        img[:] = .92; s = lambda a, n, w: E(np.abs(_wrap(a*n)) - w, .02)
        if arg == 'stripe': img *= (1 - .62*s(u, 14, .13))[..., None]*np.array([1, 1, 1])
        else:
            for a in (u, v): img *= (1 - .42*s(a, 4, .20))[..., None]; img *= (1 - .35*s(a + .125, 4, .03))[..., None]
    elif arg == 'plain': img[:] = (.93 + .07*vnoise(P*[W*.45, W*.45, 1], 1.0, 3).reshape(W, W))[..., None]
    elif arg == 'denim':
        n = vnoise(P*[1, .2, 1], 60, 1).reshape(W, W); m = .5 + .5*np.sin((u*W*.5 + v*W*.5)*np.pi*.5); img[:] = (.80 + .22*(n - .5) + .10*m)[..., None]
        img[:] = np.minimum(img, 1)
    if arg.isdigit():                                                        # crackle and ink variation
        th = 2*np.pi; X = np.stack([np.cos(u*th).ravel(), np.sin(u*th).ravel(), np.cos(v*th).ravel() + 3*np.sin(v*th).ravel()], -1)
        c = np.abs(vnoise(X, 5.0, int(arg)) - .5).reshape(W, W); img *= (.90 + .10*sstep(.0, .035, c))[..., None]; img *= (.94 + .10*vnoise(X, 2.0, 9).reshape(W, W))[..., None]
    return np.clip(img, 0, 1)

def paint_relief(arg, W=512):
    """Tileable tangent-space normal map: soft crumple and weave for cloth, coils for hair."""
    if arg == 'hair': W = 256
    u, v = _tile(W); th = 2*np.pi
    def tor(fu, fv, seed): return vnoise(np.stack([np.cos(u*th).ravel()*fu, np.sin(u*th).ravel()*fu + 3*np.cos(v*th).ravel()*fv, np.sin(v*th).ravel()*fv], -1), 1.0, seed).reshape(W, W)
    if arg == 'hair': h = (tor(9, 9, 1)*.6 + tor(18, 18, 2)*.4)*.012
    else:
        a = tor(1.1, .8, 3); b = tor(1.7, 1.2, 4); q = tor(.8, 1.4, 6)
        ridge = lambda n, w: np.exp(-((n-.5)/w)**2)                                 # creases follow the level lines of the noise
        h = ridge(a, .20)*.011*q*q + tor(2.2, 1.0, 7)*.010 + tor(4.5, 2.2, 5)*.0035 + .00022*(np.sin(u*W*np.pi*.5)*np.sin(v*W*np.pi*.5))
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1))*W/2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0))*W/2
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); return n/np.linalg.norm(n, axis=-1, keepdims=True)*.5 + .5

def paint_hair(arg, W=256):
    u, v = _tile(W)
    if arg == 'braid':                                                       # plait: alternating slanted lobes
        n = 2; y = v*n; a = np.abs(_wrap(u + .5*(np.floor(y*1) % 2)))*2; lob = np.sin(np.pi*np.clip((y + a*.45) % 1, 0, 1)); st = .82 + .18*np.sin((v*2 + a*.9)*2*np.pi*9)
        return np.clip((.25 + .75*lob*st), 0, 1)[..., None]*np.ones(3)
    th = 2*np.pi; X = np.stack([np.cos(u*th).ravel(), np.sin(u*th).ravel(), np.cos(v*th).ravel() + 3*np.sin(v*th).ravel()], -1)
    a = vnoise(X, 9, 1); b = vnoise(X, 17, 2); return np.clip(.18 + .95*sstep(.35, .85, a*.55 + b*.45), 0, 1).reshape(W, W, 1)*np.ones(3)

# ------------------------------------------------------------------ dressing
def human(mb, r, L, J):
    """Build one dressed character around joints J into mb."""
    if L['outfit'] in ('kaba', 'boubou') and J.get('pose') in ('stand', 'walk', 'carry'):
        J = {a: (b.copy() if isinstance(b, Vector) else b) for a, b in J.items()}
        for n, s in (('L', -1), ('R', 1)):
            if J['wr'+n].z < 1.2: J['el'+n].x += s*.045; J['wr'+n].x += s*.085
    B = Body(r, L, J); fem, o, k = B.fem, L['outfit'], B.k; old = L['age'] > 0; carry = J.get('pose') == 'carry'; seed = r.randrange(40)
    shape = face_shape(B.own, fem, L['age']); plain = LIN(r.choice(SOLID)); pant = LIN(r.choice(TROUSER)); wax = r.randrange(N_WAX); wax2 = (wax + r.randrange(1, N_WAX)) % N_WAX
    W1, W2 = f'wax:{wax}', f'wax:{wax2}'; one = np.ones(3); black, brown, white = LIN('#141415'), LIN(r.choice(['#3B2417', '#5A3A22', '#1B1716'])), LIN('#E4E1DA')
    trim = LIN(r.choice(['#F0E6CC', '#D9A92E', '#1B2A4A', '#8C2A25', '#101012'])); sit = B.sit; ground = min(B.J['ankleL'][2], B.J['ankleR'][2]) - .088*k
    if J.get('pose') is None: ground = -9
    cover = []; sleeve = .62; bare_leg = None; shoe = ('sneaker', LIN(r.choice(['#1C1C1F', '#D8D5CE', '#7E2620', '#2E4A73'])), white)
    top = lambda **q: Garment(B, seed=seed, **{**dict(ease=.011, hem=.85 if not sit else .93, sleeve=sleeve), **q})
    if o in ('shirt', 'tee', 'wax_shirt', 'jersey', 'shorts', 'office', 'jeans') and not (fem and o == 'office'):
        tucked = o == 'office'; coll = o in ('shirt', 'office') or (o == 'wax_shirt' and r.random() < .6)
        sleeve = {'office': 1.93, 'shirt': r.choice([.66, .66, 1.45, 1.92]), 'wax_shirt': .70, 'jeans': r.choice([.42, .60, 1.5])}.get(o, .66)
        if fem: g = top(neck=r.choice(['crew', 'vee', 'scoop']), sleeve=sleeve, ease=.011, s_ease=.011, drape=r.choice([.8, 1.0]), hem=.90 if not sit else .95)
        elif tucked: g = top(neck='collar', sleeve=sleeve, ease=.010, s_ease=.012, drape=.25, hem=.975); g.tuck = True
        else: g = top(neck='collar' if coll else ('vee' if o in ('jersey', 'wax_shirt') else 'crew'), sleeve=sleeve, s_ease=.014 if sleeve < 1 else .011, ease=.012, drape=.9)
        mat, col = 'wax:plain', plain
        if o == 'wax_shirt' or (fem and r.random() < .35): mat, col = W1, one
        elif o in ('shirt', 'office') and r.random() < .5: mat = 'wax:' + r.choice(['stripe', 'check'] if o == 'shirt' else ['stripe']); col = LIN(r.choice(['#C9D6E3', '#E6DFD0', '#D7A9A0', '#A9C1B0']))
        elif o == 'office': col = LIN(r.choice(['#D6D3CA', '#BFD0DE', '#D9CFC0', '#23304D']))
        elif o == 'jersey': col = LIN(r.choice(['#0F6B3C', '#0F6B3C', '#B3202A', '#D9A92E']))
        pc = col if mat == 'wax:plain' or ':s' in mat or ':c' in mat else LIN({0: '#12386B', 1: '#0E5A4C', 2: '#1B2A5C', 3: '#A3232B', 4: '#5A1F56', 5: '#101014', 6: '#C8502B', 7: '#0C7C86'}[wax])
        jean = o in ('jeans', 'tee', 'wax_shirt', 'jersey') or r.random() < .35; pm, pcl = ('wax:denim', LIN(r.choice(DENIM))*1.25) if jean and not tucked else ('wax:plain', pant)
        if o == 'shorts': pf = trousers(B, 'wax:plain', LIN(r.choice(TROUSER + SOLID[2:6])), fit=.022, short=True, seed=seed, tris=900); bare_leg = .84; shoe = ('sandal', LIN('#2A1C14'), LIN('#1A1614'))
        else: pf = trousers(B, pm, pcl, fit=.006 if fem else (.012 if jean else .017), flare=.004 if fem else .008, seed=seed)
        if not tucked: g.under = pf
        dress_up(B, g, mat, col, 1750 if sleeve < 1 else 2200); cover.append(g)
        for n in 'LR': cuff(B, g, n, sleeve, .055*k if sleeve > 1.8 else .020*k, .0035, 'cloth', pc*(.94 if o != 'jersey' else 1) if o != 'jersey' else LIN('#E0B52E'))
        if coll:
            collar(B, g, pc); shirt_front(B, g, pc, 1.435, g.hem + .012 if not tucked else 1.022)
            if r.random() < .7: pocket(B, g, pc)
        else: neckband(B, g, .13, .0035, 'cloth', pc*.88 if o != 'jersey' else LIN('#E0B52E'))
        if o == 'jersey':
            for sg in (-1, 1): band(B, [front(B, g, [(sg*x, z) for z in np.linspace(1.36, g.hem + .02, 10)], .0025) for x in (.118, .130)], 'cloth', LIN('#E0B52E'), closed=False)
        if tucked: belt(B, pf, brown); shoe = ('leather', brown, LIN('#17120F'))
        elif o in ('shirt', 'wax_shirt') and r.random() < .5: shoe = ('leather', brown, LIN('#17120F'))
        elif fem: shoe = r.choice([('sneaker', white, white), ('flat', black, black), ('sandal', brown, brown*.7)])
    elif o == 'boubou':
        hem = ground + .15*k; sk = Skirt(B, 1.24, hem, .185, .30, .135, .185, folds=10, amp=.030, seed=seed, power=.8)
        fine = r.choice(['wax:5', 'wax:plain', 'wax:plain', 'wax:2']); col = one if fine != 'wax:plain' else LIN(r.choice(['#D3CEC0', '#A9BFCC', '#2C5A78', '#5B2E4A', '#CDB98C', '#2F4A3C']))
        g = Garment(B, ease=.016, hem=1.0, sleeve=1.55, s_ease=lambda t: .020 + .050*t, neck='vee', drape=.8, gown=sk, seed=seed, crease=.006)
        g.under = trousers(B, 'cloth', col if fine == 'wax:plain' else black, fit=.014, seed=seed, tris=500, waist=1.02 if sit else .80)      # the hips are hidden by the gown: leave them out
        dress_up(B, g, fine, col, 2300, vox=.0085); cover.append(g); sleeve = 1.45
        emb = LIN('#D8B45A') if fine != 'wax:2' else LIN('#EDE9DC'); neckband(B, g, .20, .003, 'cloth', emb)
        z = np.linspace(1.395, 1.13, 12); th = np.linspace(-math.pi/2, math.pi*1.5, 40)
        for wd, dp in ((.052, .0045), (.034, .0045)):                     # embroidered plastron
            pts = [(wd*math.cos(t), 1.265 + (.135 if wd > .04 else .110)*math.sin(t)) for t in th]; p = front(B, g, pts, .001); v, f = tube_np(p, .0032, 4); B.add(v, f, 'cloth', emb)
        for i in range(5): p = front(B, g, [(.017*math.cos(t), 1.345 - i*.045 + .017*math.sin(t)) for t in np.linspace(0, 2*math.pi, 11)], .001); v, f = tube_np(p, .0024, 4); B.add(v, f, 'cloth', emb)
        shoe = ('sandal', brown, brown*.6)
    elif o in ('kaba', 'dress'):
        long = o == 'kaba'; hem = ground + (.10*k if long else (.42*k if not sit else .30*k)); full = r.uniform(.27, .33) if long else r.uniform(.21, .26)
        sk = Skirt(B, 1.215 if long else 1.06, hem, .150 if long else .128, full, .128 if long else .098, full*.80, folds=11 if long else 9, amp=.019 if long else .015, seed=seed, power=.85 if long else .75)
        nk = r.choice(['scoop', 'boat']) if long else r.choice(['vee', 'scoop']); sleeve = r.choice([.72, 1.0, 1.35]) if long else .45
        puff = (lambda t: .012 + .034*math.sin(math.pi*min(1, t/sleeve)**.8)) if long else (lambda t: .010 + .012*t)
        g = Garment(B, ease=.012 if long else .008, hem=1.0 if long else 1.055, sleeve=sleeve, s_ease=puff, neck=nk, drape=.8 if long else 0, gown=sk, seed=seed, crease=.004)
        dress_up(B, g, W1, one, 2500, vox=.0085); cover.append(g); neckband(B, g, .20 if long else .12, .004, 'cloth', trim)
        for n in 'LR': cuff(B, g, n, sleeve, .030*k, .004, 'cloth', trim)
        f = lambda x, y, z: g(x, y, z)
        for a, b in ((.012, .050),) + (((.075, .085),) if long else ()): band(B, [ring_at(B, sk, hem + a, .0005, 44), ring_at(B, sk, hem + a, .0085, 44), ring_at(B, sk, hem + b, .0085, 44), ring_at(B, sk, hem + b, .0005, 44)], 'cloth', trim)
        if not long: belt(B, g, trim, z=1.075, buckle=False)
        bare_leg = 1.25 if long else (.95 if not sit else 1.0); shoe = ('sandal', brown, brown*.6) if long or r.random() < .5 else ('flat', black, black)
    else:                                                           # pagne wrapper, or office skirt
        off = o == 'office'; hem = ground + ((.47 if not sit else .40)*k if off else r.uniform(.12, .24)*k)
        sk = Skirt(B, .95 if off and not sit else .92, hem, .186 if off else .176, .152 if off else .190, .124 if off else .118, .125 if off else .150, folds=3 if off else 5, amp=.003 if off else .009, seed=seed); b = Bottom(B, sk, waist=1.03 if off else 1.05, ease=.013 if off else .008)
        dress_up(B, b, 'wax:plain' if off else W1, pant if off else one, 1250, vox=.007)
        if not off:                                                 # overlapping edge of the wrapper
            zz = np.linspace(1.03, .93, 3); u0 = .055
            if not sit:
                zs = np.linspace(.90*k, hem + .004, 12); o_ = np.stack([0*zs + .06, np.interp(zs, sk.zz, sk.yc), zs], -1); d = np.tile([.18, .98, 0], (12, 1)); e = trace(b, o_, d, .6, 0)
                band(B, [e + [-.004, .001, 0], e + [-.003, .008, 0], e + [.006, .008, 0], e + [.012, -.001, 0]], 'cloth', trim, closed=False)
        same = r.random() < .5 and not off; sleeve = r.choice([.45, .62]) if not off else r.choice([.62, 1.4, 1.9])
        g = top(neck='collar' if off else r.choice(['crew', 'scoop', 'vee', 'boat']), sleeve=sleeve, ease=.009, s_ease=.011, drape=.55 if off else r.choice([.8, 1.0]), hem=.985 if off else (.925 if not sit else .96)); g.tuck = off
        tm, tc = (W1, one) if same else ('wax:plain', plain if not off else LIN(r.choice(['#D6D3CA', '#BFD0DE', '#7A2A26', '#D9CFC0']))); g.under = None if off else b; dress_up(B, g, tm, tc, 1650); cover.append(g)
        if off: collar(B, g, tc); shirt_front(B, g, tc, 1.435, 1.035); belt(B, b if not sit else (lambda x, y, zz: B.torso(x, y, zz) - .013), black, z=1.015)
        else:
            neckband(B, g, .14, .0035, 'cloth', trim if same else tc*.85)
            for n in 'LR': cuff(B, g, n, sleeve, .022*k, .0035, 'cloth', trim if same else tc*.9)
        bare_leg = 1.0 if off else 1.3; shoe = ('flat', black, black) if off else ('sandal', brown, brown*.6)
    # ---- head and hair
    if fem:
        style = 'kata' if carry else r.choices(['wrap', 'braids', 'bun', 'afro', 'puff', 'crop'], [34, 24, 18, 9, 8, 7] if o != 'office' else [6, 34, 32, 12, 8, 8])[0]
        if o in ('kaba', 'pagne') and style in ('afro', 'puff', 'crop') and r.random() < .6: style = 'wrap'
        kind = {'bun': 'Fc', 'braids': 'Fc', 'puff': 'Fc', 'crop': 'Fh', 'afro': 'Fh'}.get(style, 'F'); put_head(B, kind, shape, .16 if style == 'crop' else (.10 if kind == 'Fc' else 0), cover)
        if style in ('wrap', 'kata'):
            tm, tc = (W1, one) if o in ('kaba', 'pagne') and r.random() < .6 else ((W2, one) if r.random() < .5 else ('wax:plain', LIN(r.choice(['#8C2A25', '#D9A92E', '#23304D', '#5A1F56', '#1F6B5A', '#C8502B'])))); turban(B, 'kata' if carry else r.choice(['top', 'tall', 'back', 'knot']), tm, tc, seed)
        elif style == 'braids': braids(B, r.uniform(26, 42), seed, cover[0])
        elif style == 'bun': bun(B, seed, *r.choice([((0, -10.3, 6.0), (4.1, 3.6, 3.9)), ((0, -4.0, 13.2), (4.4, 4.2, 3.6))]))
        elif style == 'puff': bun(B, seed, (0, -7.5, 11.0), (6.0, 5.6, 5.4))
        elif style == 'afro': afro(B, r.uniform(2.6, 4.6), seed)
        if r.random() < .8: earrings(B, np.array([.80, .56, .20]), r.random() < .5)
    else:
        style = r.choices(['crop', 'twist', 'bald', 'cap'], [56, 16, 10, 18])[0]
        if o == 'boubou': style = 'kufi' if r.random() < .8 else 'crop'
        if o == 'office' and style == 'cap': style = 'crop'
        if L.get('helmet') is not None: style = 'helmet'
        if carry: style = 'crop'
        beard = r.choices(['', 's', 'b'], [45, 30, 25])[0]; kind = 'M' + ('' if style == 'bald' else 'h') + beard + ('g' if old and L['age'] > .75 else '')
        put_head(B, kind, shape, .07 if style != 'bald' else 0, cover)
        if style == 'twist': afro(B, 1.5, seed, 900, 'g' in kind, flat=True)
        elif style == 'cap': caps(B, 'cap', LIN(r.choice(['#1B1B1E', '#8C2A25', '#23304D', '#D8D5CE', '#2F5B46'])))
        if carry: shell(B, lambda x, y, z: np.sqrt((np.sqrt(x*x + (y+.8)**2) - 5.0)**2 + ((z-13.9)*.9)**2) - 2.1 - .2*np.sin(np.arctan2(y+.8, x)*13 + z*1.6), (-9, -10, 10), (9, 9, 18), .3, 420, W2, one, rep=4, size=15)
        elif style == 'kufi': caps(B, 'kufi', one, r.choice(['wax:5', 'wax:2']))
        elif style == 'helmet': helmet(B, L['helmet'])
    if r.random() < (.35 if o == 'office' or old else .06) and L.get('helmet') is None: glasses(B)
    put_arms(B, sleeve)
    if bare_leg is not None: put_legs(B, bare_leg)
    put_feet(B, *shoe); B.flush(mb); return B

def build(mb, seed, pose='stand'):
    r = random.Random(seed); L = look(r); J = standing_joints(L['h'], L['female'], pose, r)
    human(mb, r, L, J)
    return r, L, J
