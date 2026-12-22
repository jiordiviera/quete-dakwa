"""Shared helpers: logging, config/data loading, collections, MeshBuilder, vertex colours, geometry maths.
All generated content lives under collections prefixed AKWA_ (owned); nothing else is ever deleted."""
import bpy, bmesh, json, math, random, time, sys
from pathlib import Path
from mathutils import Vector, Matrix, noise
from mathutils import geometry as mgeo

ROOT = Path(__file__).resolve().parents[2]
OWN = 'AKWA_'
_t0 = time.time()
LOG_LINES = []

def log(msg):
    line = f"[{time.time()-_t0:6.1f}s] {msg}"
    print(line); LOG_LINES.append(line)

def load_cfg(): return json.load(open(ROOT / 'config/akwa.json'))
def load_data(): return json.load(open(ROOT / 'data/processed/akwa_local.json'))

# ---------------- collections ----------------
def purge_owned():
    """Remove only AKWA_* collections, their objects and orphaned data."""
    n = 0
    for c in list(bpy.data.collections):
        if c.name.startswith(OWN):
            for o in list(c.all_objects):
                bpy.data.objects.remove(o, do_unlink=True); n += 1
            bpy.data.collections.remove(c)
    for m in list(bpy.data.meshes):
        if m.users == 0: bpy.data.meshes.remove(m)
    for c in list(bpy.data.curves):
        if c.users == 0: bpy.data.curves.remove(c)
    log(f"purged {n} owned objects")

def coll(name, parent=None):
    full = name if name.startswith(OWN) else OWN + name
    c = bpy.data.collections.get(full)
    if c is None:
        c = bpy.data.collections.new(full)
        (parent or bpy.context.scene.collection).children.link(c)
    return c

# ---------------- materials ----------------
_mat_cache = {}
def hexrgb(h):
    h = h.lstrip('#'); r, g, b = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    c = lambda v: v/12.92 if v <= 0.04045 else ((v+0.055)/1.055)**2.4   # sRGB -> linear
    return (c(r), c(g), c(b))

def mat(name, color=(0.5, 0.5, 0.5), rough=0.8, metal=0.0, vcol=False, emit=None, spec=0.5, alpha=None, bump=None, grime=None, image=None, normal=None):
    """PBR material. vcol=True multiplies base colour by the 'Col' colour attribute (exports as COLOR_0)."""
    full = 'MAT_' + name
    if full in bpy.data.materials: return bpy.data.materials[full]
    m = bpy.data.materials.new(full); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (600, 0)
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.location = (300, 0)
    nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])
    col = tuple(color) + (1.0,) if len(color) == 3 else color
    bs.inputs['Base Color'].default_value = col
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    try: bs.inputs['Specular IOR Level'].default_value = spec
    except KeyError: pass
    if vcol:
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; vc.location = (-300, 100)
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.location = (50, 100)
        sock = lambda coll_, ident: next(k for k in coll_ if k.identifier == ident)
        sock(mx.inputs, 'Factor_Float').default_value = 1.0
        sock(mx.inputs, 'A_Color').default_value = col
        nt.links.new(vc.outputs['Color'], sock(mx.inputs, 'B_Color'))
        if image:                                    # texture x vertex colour (exports as baseColorTexture x COLOR_0)
            tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = image; tx.location = (-300, 350)
            nt.links.new(tx.outputs['Color'], sock(mx.inputs, 'A_Color'))
        nt.links.new(sock(mx.outputs, 'Result_Color'), bs.inputs['Base Color'])
    if vcol and grime:   # render-only weathering (stripped before glTF export): (scale_xyz, darkest)
        tc = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeVectorMath'); mp.operation = 'MULTIPLY'
        mp.inputs[1].default_value = grime[0]
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 7; nz.inputs['Roughness'].default_value = 0.65
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.38; mr.inputs['From Max'].default_value = 0.66
        mr.inputs['To Min'].default_value = grime[1]; mr.inputs['To Max'].default_value = 1.08
        dirt = nt.nodes.new('ShaderNodeVectorMath'); dirt.operation = 'SCALE'; dirt.name = 'GRIME_OUT'
        nt.links.new(tc.outputs['Position'], mp.inputs[0]); nt.links.new(mp.outputs[0], nz.inputs['Vector'])
        nt.links.new(nz.outputs['Fac'], mr.inputs['Value'])
        nt.links.new(sock(mx.outputs, 'Result_Color'), dirt.inputs[0]); nt.links.new(mr.outputs['Result'], dirt.inputs['Scale'])
        nt.links.new(dirt.outputs[0], bs.inputs['Base Color'])
        m['grime'] = True
    if normal:                                           # (image, strength): tangent-space relief, exports as normalTexture
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = normal[0]; tn.location = (-300, -300)
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = normal[1]; nm.location = (0, -300)
        nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    if emit:
        bs.inputs['Emission Color'].default_value = tuple(emit[:3]) + (1,)
        bs.inputs['Emission Strength'].default_value = emit[3]
    if alpha is not None: bs.inputs['Alpha'].default_value = alpha
    if bump:  # render-only micro relief (not exported to glTF)
        tc = nt.nodes.new('ShaderNodeTexCoord'); tc.location = (-700, -300)
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.location = (-450, -300)
        nz.inputs['Scale'].default_value = bump[0]; nz.inputs['Detail'].default_value = 6
        bp = nt.nodes.new('ShaderNodeBump'); bp.location = (0, -300); bp.inputs['Strength'].default_value = bump[1]
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], bs.inputs['Normal'])
    _mat_cache[name] = m
    return m

def make_image(name, rgb, data=False):
    """Pack a generated linear-RGB array (H x W x 3, row 0 = bottom) as an sRGB image."""
    import numpy as np
    h, w = rgb.shape[:2]
    old = bpy.data.images.get(name)
    if old: bpy.data.images.remove(old)
    im = bpy.data.images.new(name, w, h, alpha=False)
    c = np.clip(rgb, 0, 1); px = np.ones((h, w, 4), np.float32)
    px[..., :3] = c if data else np.where(c <= 0.0031308, c*12.92, 1.055*np.power(np.maximum(c, 1e-6), 1/2.4) - 0.055)
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(px.ravel()); im.update()
    # keep the compressed JPEG bytes in the .blend so the glTF exporter embeds them as they are
    import tempfile, os
    tmp = os.path.join(tempfile.mkdtemp(prefix='akwa_tex_'), name + '.jpg')
    im.filepath_raw = tmp; im.file_format = 'JPEG'; im.save(quality=92); bpy.data.images.remove(im)
    im = bpy.data.images.load(tmp); im.name = name; im.pack(); os.remove(tmp); os.rmdir(os.path.dirname(tmp))
    if data: im.colorspace_settings.name = 'Non-Color'
    return im

# ---------------- MeshBuilder ----------------
class MB:
    """bmesh wrapper with material slots and per-face vertex colour."""
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new(); self.mats = []
        self.col = self.bm.loops.layers.float_color.new('Col')
    def mi(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)
    def poly(self, pts, m, color=(1, 1, 1, 1), colors=None):
        try:
            vs = [self.bm.verts.new(Vector(p)) for p in pts]
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        for i, l in enumerate(f.loops):
            c = colors[i] if colors else color
            l[self.col] = (c[0], c[1], c[2], c[3] if len(c) > 3 else 1.0)
        return f
    def quad(self, a, b, c, d, m, color=(1, 1, 1, 1), colors=None): return self.poly([a, b, c, d], m, color, colors)
    def box(self, center, size, m, color=(1, 1, 1, 1), rot_z=0.0, mats=None, tilt_x=0.0):
        """Axis box; size=(x,y,z); centre is bottom-centre if bottom=True semantics not used: centre = geometric centre.
        mats: optional dict face->material for 'top','bottom','front','back','left','right' (front=+Y)."""
        sx, sy, sz = size[0]/2, size[1]/2, size[2]/2
        R = Matrix.Rotation(rot_z, 3, 'Z') @ Matrix.Rotation(tilt_x, 3, 'X')
        cv = Vector(center)
        P = lambda x, y, z: cv + R @ Vector((x, y, z))
        v = {k: P(*s) for k, s in {'a': (-sx, -sy, -sz), 'b': (sx, -sy, -sz), 'c': (sx, sy, -sz), 'd': (-sx, sy, -sz),
                                   'e': (-sx, -sy, sz), 'f': (sx, -sy, sz), 'g': (sx, sy, sz), 'h': (-sx, sy, sz)}.items()}
        mm = lambda k: (mats or {}).get(k, m)
        self.quad(v['e'], v['f'], v['g'], v['h'], mm('top'), color)
        self.quad(v['d'], v['c'], v['b'], v['a'], mm('bottom'), color)
        self.quad(v['d'], v['h'], v['g'], v['c'], mm('front'), color)
        self.quad(v['b'], v['f'], v['e'], v['a'], mm('back'), color)
        self.quad(v['c'], v['g'], v['f'], v['b'], mm('right'), color)
        self.quad(v['a'], v['e'], v['h'], v['d'], mm('left'), color)
    def cyl(self, center, r, h, m, color=(1, 1, 1, 1), seg=8, axis='z', r2=None, caps=True, rot=0.0):
        """Cylinder/cone along axis ('x','y','z'), centre = geometric centre. r2 = top radius."""
        r2 = r if r2 is None else r2
        def P(a, rr, t):
            x, y = math.cos(a)*rr, math.sin(a)*rr
            p = {'z': Vector((x, y, t)), 'x': Vector((t, x, y)), 'y': Vector((x, t, y))}[axis]
            return Vector(center) + p
        for i in range(seg):
            a0, a1 = 2*math.pi*i/seg + rot, 2*math.pi*(i+1)/seg + rot
            self.quad(P(a0, r, -h/2), P(a1, r, -h/2), P(a1, r2, h/2), P(a0, r2, h/2), m, color)
        if caps:
            for t, rr, flip in ((-h/2, r, True), (h/2, r2, False)):
                if rr <= 0: continue
                pts = [P(2*math.pi*i/seg + rot, rr, t) for i in range(seg)]
                self.poly(pts[::-1] if flip else pts, m, color)
    def sphere(self, center, r, m, color=(1, 1, 1, 1), seg=8, rings=5, scale=(1, 1, 1)):
        cv = Vector(center)
        P = lambda a, b: cv + Vector((math.cos(a)*math.sin(b)*r*scale[0], math.sin(a)*math.sin(b)*r*scale[1], math.cos(b)*r*scale[2]))
        for j in range(rings):
            b0, b1 = math.pi*j/rings, math.pi*(j+1)/rings
            for i in range(seg):
                a0, a1 = 2*math.pi*i/seg, 2*math.pi*(i+1)/seg
                if j == 0: self.poly([P(a0, b1), P(a1, b1), P(0, 0)], m, color)
                elif j == rings-1: self.poly([P(a1, b0), P(a0, b0), P(0, math.pi)], m, color)
                else: self.quad(P(a0, b1), P(a1, b1), P(a1, b0), P(a0, b0), m, color)
    def loft(self, rings, m, color=(1, 1, 1, 1), cap=True, colors=None, mat_per_seg=None):
        """rings: list of equal-length vertex lists (closed rings); faces between consecutive rings (outward = CCW ring order)."""
        n = len(rings[0])
        for r in range(len(rings)-1):
            for i in range(n):
                j = (i+1) % n
                mm = mat_per_seg(r, i) if mat_per_seg else m
                self.quad(rings[r][i], rings[r][j], rings[r+1][j], rings[r+1][i], mm, colors(r, i) if colors else color)
        if cap:
            self.poly(rings[0][::-1], m, colors(0, 0) if colors else color); self.poly(rings[-1], m, colors(len(rings)-2, 0) if colors else color)
    def tube(self, pts, r, m, color=(0, 0, 0, 1), seg=4):
        rings = []
        for k, p in enumerate(pts):
            p = Vector(p)
            t = (Vector(pts[min(k+1, len(pts)-1)]) - Vector(pts[max(k-1, 0)])).normalized()
            up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            s = t.cross(up).normalized(); u = s.cross(t).normalized()
            rings.append([p + (s*math.cos(2*math.pi*i/seg) + u*math.sin(2*math.pi*i/seg))*r for i in range(seg)])
        self.loft(rings, m, color, cap=False)
    def append_arrays(self, v, faces, m, colors, uv=None, normals=None):
        """Add numpy geometry. colors: Nx3 per vertex or FxKx3 per corner; uv: FxKx2 per corner; normals: exact vertex
        normals, kept as custom normals by finish() so coarse meshes still shade like the sculpt."""
        bm = self.bm
        lay = bm.loops.layers.uv.verify() if uv is not None else None
        nl = bm.verts.layers.float_vector.get('nrm') or bm.verts.layers.float_vector.new('nrm')
        self.col = bm.loops.layers.float_color['Col']            # adding a layer invalidates handles
        vs = [bm.verts.new(p) for p in v.tolist()]; mi = self.mi(m)
        if normals is not None:
            for b, n in zip(vs, normals.tolist()): b[nl] = n
        percorner = colors.ndim == 3
        for i, f in enumerate(faces.tolist() if hasattr(faces, 'tolist') else faces):
            try: bf = bm.faces.new([vs[j] for j in f])
            except ValueError: continue
            bf.material_index = mi; bf.smooth = True
            for k, l in enumerate(bf.loops):
                c = colors[i, k] if percorner else colors[f[k]]
                l[self.col] = (c[0], c[1], c[2], 1.0)
                if lay is not None: l[lay].uv = uv[i, k]
    def finish(self, coll_, loc=(0, 0, 0), rot=0.0, props=None, smooth=False, remove_doubles=False):
        bm = self.bm
        if remove_doubles: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(self.name); bm.to_mesh(me); bm.free()
        for m in self.mats: me.materials.append(m)
        for p in me.polygons: p.use_smooth = smooth or p.use_smooth
        if 'nrm' in me.attributes:
            n = [tuple(d.vector) for d in me.attributes['nrm'].data]
            me.attributes.remove(me.attributes['nrm'])
            me.normals_split_custom_set([n[l.vertex_index] for l in me.loops])      # zero vector = keep the automatic normal
        # glTF exporter prefers the active colour attribute
        if 'Col' in me.color_attributes:
            me.color_attributes.active_color = me.color_attributes['Col']; me.color_attributes.default_color_name = 'Col'
        ob = bpy.data.objects.new(self.name, me)
        coll_.objects.link(ob); ob.location = loc; ob.rotation_euler[2] = rot
        for k, v in (props or {}).items(): ob[k] = _idprop(v)
        return ob

def _idprop(v):
    return str(v) if isinstance(v, int) and abs(v) > 2**31-1 else ('' if v is None else v)

def link_obj(name, mesh, coll_, loc=(0, 0, 0), rot=0.0, scale=1.0, props=None):
    ob = bpy.data.objects.new(name, mesh); coll_.objects.link(ob)
    ob.location = loc; ob.rotation_euler[2] = rot; ob.scale = (scale,)*3 if not isinstance(scale, tuple) else scale
    for k, v in (props or {}).items(): ob[k] = _idprop(v)
    return ob

# ---------------- implicit surfaces ----------------
def sdf_mesh(f, lo, hi, vox, block=8, relax=2):
    """Polygonise a signed distance function f(x, y, z)->d (numpy arrays) inside the box lo..hi.
    Only blocks near the surface are sampled at full resolution. Returns (verts Nx3, quads Mx4), outward winding."""
    import numpy as np, openvdb as vdb
    lo = np.asarray(lo, np.float32); n = np.ceil((np.asarray(hi, np.float32) - lo)/vox/block).astype(int)
    c = [lo[a] + (np.arange(n[a], dtype=np.float32) + 0.5)*block*vox for a in range(3)]
    gx, gy, gz = np.meshgrid(*c, indexing='ij')
    d = f(gx.ravel(), gy.ravel(), gz.ravel()).reshape(n)
    far = block*vox
    arr = np.repeat(np.repeat(np.repeat(np.where(d > 0, far, -far).astype(np.float32), block, 0), block, 1), block, 2)
    act = np.argwhere(np.abs(d) < far*1.25)
    o = (np.stack(np.meshgrid(*[np.arange(block)]*3, indexing='ij'), -1).reshape(-1, 3))
    for part in np.array_split(act, max(1, len(act)//600)):
        idx = (part[:, None, :]*block + o[None]).reshape(-1, 3)
        p = (lo + (idx + 0.5)*vox).astype(np.float32)
        arr[idx[:, 0], idx[:, 1], idx[:, 2]] = np.clip(f(p[:, 0], p[:, 1], p[:, 2]), -far, far)
    arr[[0, -1]] = far; arr[:, [0, -1]] = far; arr[:, :, [0, -1]] = far     # always closed
    g = vdb.FloatGrid(far); g.copyFromArray(arr)
    v, q = g.convertToQuads(isovalue=0.0)
    v = lo + (v.astype(np.float32) + 0.5)*vox
    for _ in range(relax):                                   # pull the dual vertices back onto the true surface
        g_ = sdf_grad(f, v, vox*0.5); v = v - g_[0]*np.clip(g_[1], -vox, vox)[:, None]*0.8
    a, b, c_ = v[q[:, 0]], v[q[:, 1]], v[q[:, 2]]
    nrm = np.cross(b - a, c_ - a); mid = v[q].mean(1)
    if np.sum(nrm*sdf_grad(f, mid[:4000], vox)[0], axis=1).sum() < 0 if len(q) <= 4000 else np.sum(nrm[:4000]*sdf_grad(f, mid[:4000], vox)[0]) < 0:
        q = q[:, ::-1]
    return v, q

def sdf_grad(f, p, h):
    """(unit gradient Nx3, value N) of an SDF at points p."""
    import numpy as np
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    g = np.stack([f(x+h, y, z) - f(x-h, y, z), f(x, y+h, z) - f(x, y-h, z), f(x, y, z+h) - f(x, y, z-h)], -1)
    return g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9), f(x, y, z)

def _collapse(v, f, tris, free=None):
    """One quadric-collapse pass; only vertices flagged in `free` may move."""
    import numpy as np
    me = bpy.data.meshes.new('tmp_dec'); me.from_pydata(v, [], np.asarray(f)); f = np.asarray(f)
    ob = bpy.data.objects.new('tmp_dec', me); bpy.context.scene.collection.objects.link(ob)
    n = len(f)*(f.shape[1]-2)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, max(0.0, tris/max(1, n)))
    if free is not None:
        vg = ob.vertex_groups.new(name='w'); vg.add(np.nonzero(free)[0].tolist(), 1.0, 'REPLACE'); m.vertex_group = 'w'; m.vertex_group_factor = 1.0
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out.calc_loop_triangles()
    V = np.empty(len(out.vertices)*3, np.float32); out.vertices.foreach_get('co', V)
    T = np.empty(len(out.loop_triangles)*3, np.int32); out.loop_triangles.foreach_get('vertices', T)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(out)
    return V.reshape(-1, 3), T.reshape(-1, 3)

def decimated(v, q, tris, region=None):
    """Reduce a quad mesh to triangles. tris = total, or {region id: budget} with region(points)->ids (detail where it matters)."""
    import numpy as np
    if region is None: return _collapse(v, q, tris)
    q = np.asarray(q); t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    for k, budget in tris.items():
        free = region(v) == k; mine = free[t].sum(1) >= 2
        v, t = _collapse(v, t, int((~mine).sum()) + budget, free)
    return v, t

# ---------------- colour helpers ----------------
def shade(c, f): return (min(1, c[0]*f), min(1, c[1]*f), min(1, c[2]*f), 1.0)
def mix(a, b, t): return tuple(a[i]*(1-t) + b[i]*t for i in range(3)) + (1.0,)
def lin(h): return hexrgb(h) + (1.0,)
def n3(x, y, z=0.0, s=1.0): return noise.noise(Vector((x*s, y*s, z*s)))   # [-1,1]
def smooth(a, b, x):
    t = max(0.0, min(1.0, (x-a)/(b-a))); return t*t*(3-2*t)

# ---------------- geometry ----------------
def pt_seg(p, a, b):
    ax, ay = a; bx, by = b; px, py = p
    dx, dy = bx-ax, by-ay; L = dx*dx + dy*dy
    t = 0 if L == 0 else max(0, min(1, ((px-ax)*dx + (py-ay)*dy)/L))
    return math.hypot(px-(ax+t*dx), py-(ay+t*dy)), t

def dist_polyline(p, coords):
    return min(pt_seg(p, coords[i], coords[i+1])[0] for i in range(len(coords)-1))

def in_poly(p, ring):
    x, y = p; c = False; n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]; x2, y2 = ring[(i+1) % n]
        if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1) + x1: c = not c
    return c

def resample(coords, step):
    out = []; carry = 0.0
    for i in range(len(coords)-1):
        a, b = Vector(coords[i]), Vector(coords[i+1]); L = (b-a).length
        if L == 0: continue
        d = (b-a)/L; s = carry
        while s < L:
            out.append(((a + d*s).to_tuple()[:2], (d.x, d.y))); s += step
        carry = s - L
    return out

def obb(ring):
    """Min-area oriented bounding box over edge directions. Returns (cx, cy, ang, long_len, short_len, fill)."""
    best = None; area = abs(sum(ring[i][0]*ring[(i+1) % len(ring)][1] - ring[(i+1) % len(ring)][0]*ring[i][1] for i in range(len(ring))))/2
    for i in range(len(ring)):
        a, b = ring[i], ring[(i+1) % len(ring)]; ang = math.atan2(b[1]-a[1], b[0]-a[0]); c, s = math.cos(-ang), math.sin(-ang)
        pts = [(x*c - y*s, x*s + y*c) for x, y in ring]
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts); y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        A = (x1-x0)*(y1-y0)
        if best is None or A < best[0]: best = (A, ang, x0, x1, y0, y1)
    A, ang, x0, x1, y0, y1 = best
    cxr, cyr = (x0+x1)/2, (y0+y1)/2; c, s = math.cos(ang), math.sin(ang)
    cx, cy = cxr*c - cyr*s, cxr*s + cyr*c
    w, h = x1-x0, y1-y0
    if h > w: ang += math.pi/2; w, h = h, w
    return cx, cy, ang, w, h, area/max(A, 1e-6)

def tess(ext, holes=()):
    """Triangulate polygon with holes -> (verts2d, tris)."""
    rings = [ext] + list(holes)
    polys = [[Vector((x, y, 0)) for x, y in r] for r in rings]
    tris = mgeo.tessellate_polygon(polys)
    verts = [p for r in rings for p in r]
    return verts, tris

def poly_mesh_faces(mb, ext, holes, z, m, colorfn=None, subdiv=None):
    """Add a flat triangulated polygon at height z. colorfn(x,y)->rgba per vertex. subdiv: max edge length for refinement."""
    verts, tris = tess(ext, holes)
    bm = mb.bm; bv = [bm.verts.new((x, y, z)) for x, y in verts]
    fs = []
    for t in tris:
        try: f = bm.faces.new([bv[t[0]], bv[t[1]], bv[t[2]]])
        except ValueError: continue
        f.material_index = mb.mi(m); fs.append(f)
    if subdiv:
        for _ in range(8):
            es = [e for f in fs if f.is_valid for e in f.edges if e.calc_length() > subdiv]
            if not es: break
            es = list(set(es))
            res = bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True, smooth=0.0)
            fs = [g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)] + [f for f in fs if f.is_valid]
            fs = list(set(f for f in fs if f.is_valid))
        bmesh.ops.triangulate(bm, faces=[f for f in fs if f.is_valid and len(f.verts) > 3])
    for f in bm.faces:
        if f.material_index == mb.mi(m):
            for l in f.loops:
                p = l.vert.co
                l[mb.col] = colorfn(p.x, p.y) if colorfn else (1, 1, 1, 1)
