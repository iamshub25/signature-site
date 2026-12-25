# Parametric shoe. Lengths in cm, written to Blender at 1 unit = 10 cm. Toe points to +X, right foot.
import bpy, sys, math, json, os
import numpy as np
from mathutils import Vector

K = 0.1
N = 480
OUT = np.array([(28.5,.9),(27.9,2.9),(26,4.4),(22.5,5.05),(19.5,4.9),(15,3.8),(10.5,3.3),(6,3.5),(2.5,3.2),(.6,1.9),(0,0),(.6,-1.9),(2.5,-3.2),(6,-3.6),(10.5,-4.1),(15,-4.75),(19.5,-5.2),(23,-4.9),(25.8,-3.4),(27.7,-1.2)], float)

def spline(P, u):
    n = len(P); f = (np.asarray(u) % 1) * n; i = np.floor(f).astype(int); t = (f - i)[..., None]
    a, b, c, d = P[(i-1) % n], P[i % n], P[(i+1) % n], P[(i+2) % n]
    return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3)

def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

def spring(x): return 1.9*np.clip((x-18.5)/10, 0, None)**2 + .55*np.clip((3-x)/3, 0, None)**2

class Shoe:
    def __init__(s, spec):
        s.k = spec
    def thick(s, x): return s.k.get('heel', 3.5) + (s.k.get('fore', 2.5)-s.k.get('heel', 3.5))*smooth(6, 20, x)
    def foot(s, u, off=0.):
        p = spline(OUT, u); e = 1e-3; d = spline(OUT, np.asarray(u)+e)-spline(OUT, np.asarray(u)-e)
        n = np.stack([d[..., 1], -d[..., 0]], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return p + n*np.asarray(off)[..., None] if np.ndim(off) else p+n*off, n
    def collar(s, u):
        a = 2*np.pi*np.asarray(u); c = np.cos(a); k = s.k
        side, front, back = k.get('side', 7.6), k.get('front', 11.2), k.get('back', 10.6)
        x = 7.7 + np.where(c > 0, k.get('open', 6.6), 6.3)*c
        y = k.get('cw', 3.0)*np.sin(a)
        z = side + np.where(c > 0, front-side, back-side)*np.abs(c)**1.8
        return np.stack([x, y, z], -1)
    def S(s, u, t, off=0.):
        """Upper surface. u around (0 toe, .5 heel), t from sole edge (0) to collar (1)."""
        u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
        a = 2*np.pi*u; f = np.clip(np.cos(a), 0, 1)**1.3; h = np.clip(-np.cos(a), 0, 1)
        p, n = s.foot(u, -.15); zb = s.thick(p[..., 0])+spring(p[..., 0])-.2
        P0 = np.concatenate([p, zb[..., None]], -1); C = s.collar(u)
        rise = 5.1*f + (1-f)*np.clip(.62*(C[..., 2]-zb), .3, 5)
        P1 = P0 + np.stack([n[..., 0]*(.5+.3*f), n[..., 1]*(.7+.2*f), rise], -1)
        d = np.stack([-.80*f + .16*h, -.34*np.sin(a)*(1-f*.4), .60*f+.94*(1-f)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
        L = 7.2*f + (1-f)*np.clip(.35*(C[..., 2]-zb), .1, 3)
        P2 = C - d*L[..., None]
        T = t[..., None]
        r = (1-T)**3*P0+3*(1-T)**2*T*P1+3*(1-T)*T**2*P2+T**3*C
        if np.any(off):
            e = 1e-3
            du = s.S(u+e, t)-s.S(u-e, t); dt = s.S(u, np.minimum(t+e, 1))-s.S(u, np.maximum(t-e, 0))
            m = np.cross(du, dt); m /= np.linalg.norm(m, axis=-1, keepdims=True)+1e-9
            r = r + m*np.asarray(off)[..., None] if np.ndim(off) else r+m*off
        return r

def mesh(name, V, uv, mat, wrap=False, solid=0, bevel=0, coll=None):
    """V: (rows, cols, 3) grid in cm."""
    R, C_, _ = V.shape; vs = (V.reshape(-1, 3)*K).tolist(); cols = C_ if wrap else C_-1; F = []; UV = []
    for r in range(R-1):
        for c in range(cols):
            c2 = (c+1) % C_; F.append((r*C_+c, r*C_+c2, (r+1)*C_+c2, (r+1)*C_+c))
            u0, u1 = uv[r, c], uv[r, c2]; w0, w1 = uv[r+1, c], uv[r+1, c2]
            if wrap and c2 == 0:
                sh = np.array([uv[r, -1, 0]*2-uv[r, -2, 0], 0]); u1 = np.array([sh[0], uv[r, 0, 1]]); w1 = np.array([sh[0], uv[r+1, 0, 1]])
            UV += [u0, u1, w1, w0]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], F); l = me.uv_layers.new(); l.data.foreach_set('uv', np.array(UV, float).ravel())
    me.polygons.foreach_set('use_smooth', [True]*len(F)); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['part'] = coll or name
    if solid:
        m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = solid*K; m.offset = 1; m.use_even_offset = False
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel*K; m.segments = 3; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(50)
    return o

def patch(sh, name, ufun, mat, a=60, b=60, off=.02, solid=.12, part='upper', uvs=1.):
    """ufun(p, q) gives (u, t) over the unit square."""
    p, q = np.meshgrid(np.linspace(0, 1, a), np.linspace(0, 1, b)); u, t = ufun(p, q)
    V = sh.S(u, t, off); return mesh(name, V, np.stack([u*70*uvs, t*14*uvs], -1), mat, solid=solid, bevel=.05, coll=part)

def stitches(sh, name, fn, n, mat, off=.2, part='upper'):
    """fn(s) gives (u, t) along a seam. One curve object with n short dashes."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .055*K; cu.bevel_resolution = 2; cu.use_fill_caps = True
    s0 = (np.arange(n)+.18)/n; s1 = (np.arange(n)+.82)/n; sm = (s0+s1)/2
    A, B, C = (sh.S(*fn(q), o_) for q, o_ in ((s0, off-.03), (sm, off+.05), (s1, off-.03)))
    for a, b, c in zip(A, B, C):
        sp = cu.splines.new('POLY'); sp.points.add(2)
        for i, p in enumerate((a, b, c)): sp.points[i].co = (*(p*K), 1)
    o = bpy.data.objects.new(name, cu); cu.materials.append(mat); bpy.context.scene.collection.objects.link(o); o['part'] = part

def tube(name, pts, r, mat, part, flat=1., cyclic=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r*K; cu.bevel_resolution = 5; cu.resolution_u = 8; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1)
    for i, p in enumerate(pts): sp.points[i].co = (p[0]*K, p[1]*K, p[2]*K, 1)
    sp.use_endpoint_u = not cyclic; sp.use_cyclic_u = cyclic; sp.order_u = 4
    if flat != 1:
        cu.bevel_mode = 'OBJECT'; c2 = bpy.data.curves.new(name+'p', 'CURVE'); c2.dimensions = '2D'; q = c2.splines.new('NURBS'); q.points.add(7)
        for i in range(8): an = i/8*2*math.pi; q.points[i].co = (math.cos(an)*r*K*1.15, math.sin(an)*r*K*flat*1.15, 0, 1)
        q.use_cyclic_u = True; q.order_u = 4; bo = bpy.data.objects.new(name+'p', c2); bpy.context.scene.collection.objects.link(bo); bo.hide_render = True; cu.bevel_object = bo
    o = bpy.data.objects.new(name, cu); cu.materials.append(mat); bpy.context.scene.collection.objects.link(o); o['part'] = part; return o

# ---------- materials
def lin(h): h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]; return tuple([(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in c]+[1])

def knit_image():
    if 'knit' in bpy.data.images: return bpy.data.images['knit']
    n = 256; y, x = np.mgrid[0:n, 0:n]/n; w = np.zeros((n, n))
    cx = (x*4) % 1; cy = (y*4) % 1
    for sx in (.27, .73):
        slope = (cx-sx)*(1.1 if sx < .5 else -1.1)
        for k in (-1, 0, 1):
            dy = cy-.5-k-slope*1.0; w = np.maximum(w, np.clip(1-((cx-sx)/.25)**2-(dy/.52)**2, 0, 1)**.5)
    im = bpy.data.images.new('knit', n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.stack([w, w, w, np.ones_like(w)], -1).astype('f').ravel()); im.pack(); return im

def material(name, col, kind):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; L = nt.links.new
    c = lin(col); b.inputs['Base Color'].default_value = c
    bump = nt.nodes.new('ShaderNodeBump'); L(bump.outputs[0], b.inputs['Normal'])
    def mixcol(fac, dark):
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = tuple([v*dark for v in c[:3]]+[1]); mx.inputs[7].default_value = c; L(fac, mx.inputs[0]); L(mx.outputs[2], b.inputs['Base Color'])
    if kind == 'knit':
        tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.34, .42, 1); im = nt.nodes.new('ShaderNodeTexImage'); im.image = knit_image()
        L(tc.outputs['UV'], mp.inputs[0]); L(mp.outputs[0], im.inputs[0]); L(im.outputs[0], bump.inputs['Height']); bump.inputs['Strength'].default_value = .75; bump.inputs['Distance'].default_value = .008
        mixcol(im.outputs[0], .5); b.inputs['Roughness'].default_value = .85; b.inputs['Sheen Weight'].default_value = .25; b.inputs['Sheen Roughness'].default_value = .4
    elif kind in ('suede', 'foam', 'rubber', 'fleece'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); L(tc.outputs['Object'], no.inputs['Vector'])
        sc, st, di, ro = {'suede': (90, .35, .006, .95), 'foam': (170, .22, .004, .62), 'rubber': (120, .12, .003, .42), 'fleece': (42, 1, .05, 1)}[kind]
        no.inputs['Scale'].default_value = sc; no.inputs['Detail'].default_value = 5; L(no.outputs[0], bump.inputs['Height']); bump.inputs['Strength'].default_value = st; bump.inputs['Distance'].default_value = di
        b.inputs['Roughness'].default_value = ro
        if kind in ('suede', 'fleece'):
            n2 = nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 9 if kind == 'suede' else 40; L(tc.outputs['Object'], n2.inputs['Vector']); r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; L(n2.outputs[0], r.inputs[0]); mixcol(r.outputs[0], .78)
            b.inputs['Sheen Weight'].default_value = .5; b.inputs['Sheen Roughness'].default_value = .5; b.inputs['Sheen Tint'].default_value = c
        if kind == 'foam': b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (.06, .04, .03); b.inputs['Subsurface Scale'].default_value = .3
    elif kind == 'lace':
        tc = nt.nodes.new('ShaderNodeTexCoord'); wv = nt.nodes.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 38; wv.bands_direction = 'DIAGONAL'; L(tc.outputs['Object'], wv.inputs[0]); L(wv.outputs[0], bump.inputs['Height']); bump.inputs['Strength'].default_value = .4; bump.inputs['Distance'].default_value = .005; b.inputs['Roughness'].default_value = .8
    return m

# ---------- assembly
def build(model, col):
    k = MODELS[model]; sh = Shoe(k)
    M = {n: material(n, col[n], kd) for n, kd in (('knit', k.get('fabric', 'knit')), ('over', 'suede'), ('foam', 'foam'), ('out', 'rubber'), ('lace', 'lace'), ('lining', k.get('liner', 'suede')), ('accent', 'rubber'))}
    u = np.arange(N)/N
    # Upper with rolled collar and lining
    ts = np.linspace(0, 1, 90); U, T = np.meshgrid(u, ts); V = sh.S(U, T)
    mesh('upper', V, np.stack([U*70, T*14], -1), M['knit'], wrap=True)
    C = sh.S(u, np.ones(N)); cen = C.mean(0); inw = cen-C; inw[:, 2] = 0; inw /= np.linalg.norm(inw, axis=1, keepdims=True)+1e-9
    roll = []; pad = k.get('pad', .42)
    for a in np.linspace(-.25*math.pi, 1.0*math.pi, 16): roll.append(C + inw*(pad*(1-math.cos(a)))[..., None] + np.array([0, 0, 1])*pad*math.sin(a) if np.ndim(pad*(1-math.cos(a))) else C+inw*pad*(1-math.cos(a))+np.array([0, 0, 1.])*pad*math.sin(a))
    base = np.concatenate([sh.foot(u, -1.0)[0], (sh.thick(sh.foot(u)[0][:, 0])+spring(sh.foot(u)[0][:, 0])+.35)[:, None]], 1)
    e = roll[-1]
    for q in np.linspace(.06, 1, 20):
        tgt = sh.S(u, np.full(N, 1-q*.98), -.32); roll.append(e*(1-smooth(0, .25, q))+tgt*smooth(0, .25, q))
    R = np.array(roll); mesh('lining', R, np.stack([np.tile(u*70, (len(R), 1)), np.tile(np.linspace(0, 8, len(R))[:, None], (1, N))], -1), M['lining'], wrap=True, coll='upper')
    c0 = np.array([13., 0, 0]); rings = [base*(1-q)+np.stack([np.clip(base[:, 0], 5, 22), base[:, 1]*0, sh.thick(np.clip(base[:, 0], 5, 22))+spring(np.clip(base[:, 0], 5, 22))+.35], -1)*q for q in np.linspace(0, 1, 10)]
    mesh('insole', np.array(rings), np.zeros((10, N, 2)), M['lining'], wrap=True, coll='insole')
    # Sole
    prof = [(-1.4, 1.0, 0), (-.5, 1.04, 0), (-.02, 1.10, 0), (.16, 1.07, .1), (.30, .96, .25), (.46, .80, .6), (.62, .60, 1), (.70, .42, 1), (.66, .26, 1), (.46, .12, 1), (.12, .03, .9), (-.4, 0, .6), (-1., 0, .2)]
    pw = np.array(prof); w = np.linspace(0, len(prof)-1, 110); o = np.interp(w, range(len(prof)), pw[:, 0]); z = np.interp(w, range(len(prof)), pw[:, 1]); g = np.interp(w, range(len(prof)), pw[:, 2])
    ker = np.array([1, 4, 6, 4, 1])/16
    for _ in range(6): o[2:-2] = np.convolve(o, ker, 'valid'); z[2:-2] = np.convolve(z, ker, 'valid')
    p0, n0 = sh.foot(u); seg = np.linalg.norm(np.roll(p0, -1, 0)-p0, axis=1); arc = np.concatenate([[0], np.cumsum(seg)[:-1]])/seg.sum()
    lip = .55*smooth(.35, .5, np.abs(((u+.5) % 1)-.5)) + .45*(1-smooth(0, .12, np.abs(((u+.5) % 1)-.5)))
    rows = []
    for oi, zi, gi, wi in zip(o, z, g, np.linspace(0, 1, 110)):
        st = k['sole']
        if st == 'pods': d = gi*1.05*(np.abs(np.sin(np.pi*17*arc))**.5-1)
        elif st == 'ribs': d = .24*math.sin(zi*math.pi*2*6.5)*(1 if .1 < zi < .95 else 0)*np.ones(N)
        elif st == 'lugs': d = gi*.75*(smooth(.25, .42, np.abs(((arc*24+(.35 if zi > .4 else 0)) % 1)-.5)*2)*-1)
        else: d = .16*gi*np.sin(2*np.pi*(arc*9+zi*.9))
        p = p0+n0*(oi*k.get('flare', 1.)+d)[:, None]; tk = sh.thick(p0[:, 0]); sp = spring(p0[:, 0])
        zz = zi*tk+sp+(lip*smooth(.75, 1.05, zi)); rows.append(np.concatenate([p, zz[:, None]], 1))
    last = rows[-1]; mid = np.stack([np.clip(last[:, 0], 4, 23), last[:, 1]*0-.1, spring(np.clip(last[:, 0], 4, 23))], -1)
    for q in np.linspace(.1, 1, 10): rows.append(np.concatenate([(last*(1-q)+mid*q)[:, :2], spring((last*(1-q)+mid*q)[:, 0])[:, None]], 1))
    R = np.array(rows); mesh('sole', R, np.zeros((len(R), N, 2)), M['foam'], wrap=True)
    # Outsole pads
    poly = sh.foot(np.arange(200)/200, -.55)[0]; me = None; i = 0
    def inside(x, y):
        c = False; j = len(poly)-1
        for a in range(len(poly)):
            if (poly[a][1] > y) != (poly[j][1] > y) and x < (poly[j][0]-poly[a][0])*(y-poly[a][1])/(poly[j][1]-poly[a][1])+poly[a][0]: c = not c
            j = a
        return c
    step = 1.75; row = 0; x = .9
    while x < 28.4:
        y = -6+(step/2 if row % 2 else 0)
        while y < 6:
            rad = .74 if (x < 9 or x > 16) else .5
            if all(inside(x+math.cos(a)*rad*.8, y+math.sin(a)*rad*.8) for a in (0, 1.57, 3.14, 4.71)):
                if me is None:
                    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=1, depth=1); ob = bpy.context.object; me = ob.data; me.materials.append(M['out']); me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); bpy.context.scene.collection.objects.unlink(ob) if ob.name in bpy.context.scene.collection.objects else None
                q = bpy.data.objects.new('pad', me); bpy.context.scene.collection.objects.link(q); s = spring(np.array(x)); sl = (spring(np.array(x+.1))-spring(np.array(x-.1)))/.2
                q.location = (x*K, y*K, float(s-.02)*K); q.scale = (rad*K, rad*K, .5*K); q.rotation_euler = (0, -math.atan(float(sl)), 0); q['part'] = 'outsole'
                bv = q.modifiers.new('b', 'BEVEL'); bv.width = .12*K; bv.segments = 3
            y += step
        x += step*.87; row += 1
    # Overlays
    if k.get('toe', 1):
        patch(sh, 'toecap', lambda p, q: ((p-.5)*.30, q*(k.get('toeh', .30)-.10*np.abs(2*p-1)**2.2)), M['over'], 120, 40)
    hh = k.get('counter', .62)
    if k.get('toe', 1): stitches(sh, 'st1', lambda q: ((q-.5)*.27, (k.get('toeh', .30)-.10*np.abs(2*(.05+.9*q)-1)**2.2)-.022), 46, M['lace'], .16)
    if hh: stitches(sh, 'st2', lambda q: (.5+(q-.5)*.31, (hh-(hh-.16)*np.abs(2*(.045+.91*q)-1)**2.4)-.025), 60, M['lace'], .16)
    if hh: patch(sh, 'counter', lambda p, q: (.5+(p-.5)*.34, q*(hh-(hh-.16)*np.abs(2*p-1)**2.4)), M['over'], 120, 50)
    if k.get('laces'):
        n = k['laces']; t0, t1 = .56, .985
        wid = lambda t: .035+.055*smooth(t0, 1, t)
        for sgn in (1, -1):
            patch(sh, f'stay{sgn}', lambda p, q, g=sgn: (g*(wid(t0+(t1-t0)*q)*(1+0*p)+p*(.042+.03*q)), t0-.05+(t1-t0+.05)*q-.0*p), M['over'], 24, 70, off=.06, solid=.2)
            stitches(sh, f'st{sgn}', lambda q, g=sgn: (g*(wid(t0+(t1-t0)*q)+.9*(.042+.03*q)), t0-.03+(t1-t0+.03)*q), 34, M['lace'], .28)
        # Tongue
        p, q = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(0, 1, 70)); t = .50+q*.5; uu = p*(wid(t)+.030); T_ = sh.S(uu, t, -.05+.10*smooth(0,.25,q)+.16*(1-p**2)*smooth(0,.3,q))
        ext = []; top = T_[-1]; dirv = T_[-1]-T_[-6]; dirv = dirv/np.linalg.norm(dirv, axis=1, keepdims=True); dirv = dirv*.55+np.array([.12, 0, .8]); H = k.get('tongue', 2.6)
        for e_ in np.linspace(.06, 1, 26): r = top+dirv*H*e_; sc = 1-.35*max(0, e_-.72)**1.4*4; r[:, 1] = r[:, 1]*(1+.06*e_)*sc; r = r-dirv*(H*.42*e_*np.abs(np.linspace(-1, 1, 40))**3.5)[:, None]; ext.append(r)
        TT = np.concatenate([T_, np.array(ext)]); a_, b_ = np.meshgrid(np.linspace(0, 7, 40), np.linspace(0, 11, len(TT))); mesh('tongue', TT, np.stack([a_, b_], -1), M['knit'], solid=.16, bevel=.06, coll='upper')
        # Laces
        rowsT = np.linspace(t0+.05, t1-.05, n); r = .30
        L = lambda uu, t, off: sh.S(np.array(uu), np.array(t), off)
        for i, t in enumerate(rowsT):
            w0 = float(wid(t))+.024
            t2 = rowsT[min(i+1, n-1)]; w2 = float(wid(t2))+.024
            bar = [L(-w0+2*w0*s_, t, .42+.30*math.sin(math.pi*s_)) for s_ in np.linspace(0, 1, 13)]
            bar[0] = L(-w0, t, -.05); bar[-1] = L(w0, t, -.05); tube(f'lace{i}', bar, r, M['lace'], 'laces', flat=.62)
            for g in (1, -1):
                e = L(g*w0, t, .27); nn = L(g*w0, t, .4)-e
                bpy.ops.mesh.primitive_torus_add(major_radius=.27*K, minor_radius=.075*K, location=(e*K).tolist(), rotation=Vector(nn).to_track_quat('Z', 'Y').to_euler(), major_segments=28); ob = bpy.context.object; ob.data.materials.append(M['accent']); ob['part'] = 'upper'; ob.data.polygons.foreach_set('use_smooth', [True]*len(ob.data.polygons))
        t = rowsT[-1]; c = L(0, t, .72); up = (L(0, t, .95)-c); up /= np.linalg.norm(up); fw = np.array([.72, 0, -.5]);
        for g in (1, -1):
            sd = np.array([0, g*1., 0])
            loop = [c, c+sd*.7+up*.55, c+sd*2.0+up*.75+fw*.4, c+sd*3.0+up*.1+fw*1.3, c+sd*2.7-up*.35+fw*2.0, c+sd*1.5+up*.15+fw*1.4, c+sd*.35+up*.15+fw*.35, c]
            tube(f'bow{g}', loop, r*.95, M['lace'], 'laces', flat=.62)
            end = [c+up*.1, c+sd*.5+up*.4+fw*.6, c+sd*1.1+up*.25+fw*2.0, c+sd*1.6-up*.1+fw*3.3, c+sd*1.9-up*.45+fw*4.3]
            tube(f'tail{g}', end, r*.9, M['lace'], 'laces', flat=.62)
        kn = [c+np.array([0, -.42, 0])+up*.05, c+up*.42+np.array([0, -.2, 0]), c+up*.46+np.array([0, .2, 0]), c+np.array([0, .42, 0])+up*.05]; tube('knot', kn, r*1.25, M['lace'], 'laces', flat=.8)
    if k.get('gusset'):
        for g in (1, -1): patch(sh, f'gus{g}', lambda p, q, g=g: (g*(.135+.10*p+.03*(1-q)*(p-.5)), .50+.485*q), M['accent'], 60, 40, solid=.10, uvs=1)
        for g in (1, -1):
            for j in range(9): pp = (j+.5)/9; tube(f'gr{g}{j}', [sh.S(np.array(g*(.135+.10*pp+.03*(1-q)*(pp-.5))), np.array(.52+.45*q), .16) for q in np.linspace(0, 1, 12)], .07, M['accent'], 'upper')
    if k.get('strap'):
        patch(sh, 'strap', lambda p, q: ((p-.5)*.46, .63+.15*q+.05*np.abs(2*p-1)), M['over'], 160, 26, off=.10, solid=.22)
        for g in (1, -1):
            e = sh.S(np.array(g*.2), np.array(.73), .30); nn = sh.S(np.array(g*.2), np.array(.73), .6)-e
            bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.62*K, depth=.3*K, location=(e*K).tolist(), rotation=Vector(nn).to_track_quat('Z', 'Y').to_euler()); ob = bpy.context.object; ob.data.materials.append(M['accent']); ob['part'] = 'upper'; bv = ob.modifiers.new('b', 'BEVEL'); bv.width = .1*K; bv.segments = 4; ob.data.polygons.foreach_set('use_smooth', [True]*len(ob.data.polygons))
    if k.get('loop', 1):
        h0 = sh.S(np.array(.5), np.array(.74), .16); h1 = sh.S(np.array(.5), np.array(1.), .1); tube('pull', [h0, h0+(h1-h0)*.4+np.array([-.45, 0, 0]), h1+np.array([-.75, 0, .5]), h1+np.array([-.35, 0, 1.45]), h1+np.array([.35, 0, 1.2]), h1+np.array([.55, 0, .1])], .62, M['accent'], 'upper', flat=.17)

MODELS = {
    'amble': dict(sole='pods', laces=6),
    'saunter': dict(sole='ribs', gusset=1, toe=0, counter=.5, front=10.6, open=5.6, side=7.9, back=10.4, heel=3.2, fore=2.5),
    'trudge': dict(sole='lugs', laces=8, side=12.6, front=15.2, back=14.6, open=5.7, cw=3.25, tongue=2.4, counter=.42, heel=4.0, fore=3.0, toeh=.36, pad=.55),
    'potter': dict(sole='waves', strap=1, toe=0, counter=0, side=6.6, front=10.4, back=5.6, open=5.0, cw=3.2, heel=3.4, fore=2.7, loop=0, fabric='suede', liner='fleece', pad=.62),
}

def scene(res, samples, engine='CYCLES'):
    sc = bpy.context.scene; sc.render.engine = engine; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .05
    sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .03; sc.cycles.max_bounces = 5; sc.render.use_persistent_data = True
    dev = 'CPU'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        for t in ('OPTIX', 'CUDA', 'HIP'):
            try: pr.compute_device_type = t
            except TypeError: continue
            pr.get_devices(); g = [d for d in pr.devices if d.type == t]
            if g:
                for d in pr.devices: d.use = d.type == t
                sc.cycles.device = 'GPU'; dev = t; break
    except Exception as ex: print('dev', ex)
    print('DEVICE', dev)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
    def area(loc, size, e, col=(1, 1, 1)):
        l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector((1.4, 0, .4))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    area((-.5, -3.5, 5.5), 2.2, 330, (1, .97, .93)); area((5.5, -2.5, 2.2), 3, 90); area((1.5, 4.5, 3.5), 3, 200, (.93, .96, 1)); area((-4, .5, 2), 2, 80)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.lens = 85
    return co

def aim(co, az, el, dist, tgt=(1.42, 0, .62), roll=0):
    a, e = math.radians(az), math.radians(el); t = Vector(tgt); d = Vector((math.sin(a)*math.cos(e), -math.cos(a)*math.cos(e), math.sin(e)))
    co.location = t+d*dist; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()

def floor():
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -.028)); f = bpy.context.object; f.is_shadow_catcher = True; f['part'] = 'floor'; return f
