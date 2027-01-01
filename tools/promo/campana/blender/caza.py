"""Planos de la fiera: OJO (abre los párpados de metal y te mira) y FAUCES (los goterones son colmillos).

    blender -b --factory-startup -P blender/caza.py -- OJO [--cuadros 1,40 --escala 50 --a carpeta]
Mismas opciones que planos.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
FUENTE = (Path(__file__).resolve().parent / 'planos.py').read_text(encoding='utf8')
CAB, FIN = FUENTE.split("if __name__ == '__main__':")
exec(compile(CAB, 'planos.py', 'exec'))  # las mismas utilidades, sin copiar


def iris():
    """Pupila vertical y fibras que arden. La apertura de la pupila es un nodo Value animable."""
    m = principled('iris', Base_Color=(.004, .002, .008, 1), Roughness=.22, Coat_Weight=.35, Coat_Roughness=.10, IOR=1.3)
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    N = lambda op, a, c, clamp=False: _mat(n, l, op, a, c, clamp)
    sep = n.new('ShaderNodeSeparateXYZ')
    l.new(n.new('ShaderNodeTexCoord').outputs['Object'], sep.inputs[0])
    x, z = sep.outputs[0], sep.outputs[2]
    r = N('SQRT', N('ADD', N('MULTIPLY', x, x), N('MULTIPLY', z, z)), 0)
    ang = N('ARCTAN2', z, x)
    cx = n.new('ShaderNodeCombineXYZ')
    l.new(N('MULTIPLY', N('COSINE', ang, 0), 7), cx.inputs[0])
    l.new(N('MULTIPLY', N('SINE', ang, 0), 7), cx.inputs[1])
    l.new(N('MULTIPLY', r, 1.6), cx.inputs[2])
    no = n.new('ShaderNodeTexNoise')
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 2.2, 6
    l.new(cx.outputs[0], no.inputs['Vector'])
    pup = n.new('ShaderNodeValue')
    pup.label = 'pupila'
    # ranura afilada: |x| < ancho·(1-(z/.56)²)
    borde = N('MULTIPLY', pup.outputs[0], N('SUBTRACT', 1, N('POWER', N('DIVIDE', z, .60), 2)))
    fuera = N('DIVIDE', N('SUBTRACT', N('ABSOLUTE', x, 0), borde), .035, True)
    dentro = N('DIVIDE', N('SUBTRACT', .66, r), .10, True)
    fibra = N('POWER', N('MULTIPLY', no.outputs[0], 1.75), 5)
    ramp = n.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .12, (1.0, .62, .12, 1)
    e[1].position, e[1].color = .62, (.10, .015, .9, 1)
    e.new(.34).color = (.75, .08, .75, 1)
    l.new(r, ramp.inputs[0])
    l.new(ramp.outputs[0], b.inputs['Emission Color'])
    l.new(N('MULTIPLY', N('MULTIPLY', N('MULTIPLY', fuera, dentro), N('ADD', fibra, .06)), 1.5), b.inputs['Emission Strength'])
    return m, pup


def _mat(n, l, op, a, c, clamp):
    q = n.new('ShaderNodeMath')
    q.operation, q.use_clamp = op, clamp
    for i, v in enumerate((a, c)):
        if hasattr(v, 'links'):
            l.new(v, q.inputs[i])
        else:
            q.inputs[i].default_value = v
    return q.outputs[0]


def parpado(nombre, lado, mat):
    """Piel de metal con una rendija que se abre: malla de rejilla con claves de forma 0…1 (sin booleanas ni SDF)."""
    nu, nv, H = 520, 420, 3.4
    u = np.linspace(-2.6, 2.6, nu)
    v = np.linspace(0, 1, nv) ** 1.7  # más detalle cerca del filo
    U, V = np.meshgrid(u, v)
    R = 1.03

    def forma(o):
        alto = .62 if lado > 0 else .5
        filo = np.clip(1 - (np.abs(U) / 1.12) ** 2.2, 0, None) * alto * o + .10 * U * (1 if lado > 0 else 1)  # rasgado: el lagrimal más bajo
        d = V * H
        Z = (filo if lado > 0 else .20 * U - filo) + lado * d
        hondo = np.sqrt(np.clip(R * R - U ** 2 - Z ** 2, 0, None))
        rad = np.sqrt(U ** 2 + Z ** 2)
        base = np.maximum(hondo, .42 - .30 * np.clip(rad - R, 0, None))
        k = 14
        base = np.log(np.exp(k * hondo) + np.exp(k * (.40 - .22 * np.clip(rad - .9, 0, None)))) / k
        pliegue = .055 * np.sin(17 * d ** .8 + 2.1 * np.sin(1.7 * U) + .9 * np.sin(4.3 * U + lado)) * np.exp(-d * .9) * np.clip(d / .10, 0, 1)
        grueso = .05 + .09 * np.exp(-(d / .09) ** 2)
        return np.stack([U, -(base + grueso + pliegue), Z], -1).reshape(-1, 3)

    a = forma(0.0)
    i = np.arange(nu * nv).reshape(nv, nu)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = D.meshes.new(nombre)
    me.from_pydata(a.tolist(), [], (q if lado > 0 else q[:, ::-1]).tolist())
    o = D.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o.shape_key_add(name='0')
    claves = []
    for e in (.33, .66, 1.0):
        s = o.shape_key_add(name=str(e), from_mix=False)
        s.data.foreach_set('co', forma(e).astype('f4').ravel())
        claves.append((e, s))
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    m = o.modifiers.new('grueso', 'SOLIDIFY')
    m.thickness, m.offset = .06, -1
    return claves


def abre(claves, puntos):
    """Reparte una apertura 0…1 entre las claves de forma (interpolación lineal por tramos)."""
    pos = [0, .33, .66, 1.0]
    fr = np.array([p[0] for p in puntos], float)
    va = np.array([p[1] for p in puntos], float)
    for f in range(1, int(fr[-1]) + 2):
        k = int(np.clip(np.searchsorted(fr, f, 'right') - 1, 0, len(fr) - 2))
        t = np.clip((f - fr[k]) / (fr[k + 1] - fr[k]), 0, 1)
        o = va[k] + (va[k + 1] - va[k]) * (1 - (1 - t) ** 3)
        for i, (e, s) in enumerate(claves):
            izq, der = pos[i], pos[i + 2] if i + 2 < 4 else 9
            s.value = float(np.clip((o - izq) / (e - izq), 0, 1) if o <= e else np.clip((der - o) / (der - e), 0, 1) if der < 9 else 1)
            s.keyframe_insert('value', frame=f)


# 1–24 cerrado que se entreabre · 40 abre de golpe · 58 la pupila se afila · 90 se acerca
def OJO():
    s = escena(100, 56)
    cielo(.55, .7, .7)
    panel('filo', (-3.4, -1.6, 2.6), (0, 0, .2), .3, 6, 26)
    panel('lomo', (3.8, -.6, 1.0), (0, 0, 0), .5, 5, 16, (.55, .3, 1))
    panel('bajo', (.5, -2.0, -4), (0, 0, 0), 3, .5, 7, (1, .35, .12))
    m, pup = iris()
    e = bola('ojo', 1.0, sub=7)
    e.data.materials.append(m)
    gira(e, [(1, (0, 0, -16)), (38, (0, 0, -16)), (43, (0, 0, 9)), (56, (0, 0, 9)), (59, (0, 0, 0)), (100, (0, 0, 0))])
    piel = cromo('piel', (.50, .50, .56), .13, 300, 1.35)
    claves = [(1, 0), (10, 0), (24, .22), (36, .20), (42, 1.0), (70, .92), (76, .66), (100, .70)]
    for lado in (1, -1):
        abre(parpado('parpado' + '+-'[lado < 0], lado, piel), claves)
    for f, v in ((1, .30), (40, .30), (47, .22), (58, .22), (62, .06), (84, .06), (89, .27), (100, .30)):
        pup.outputs[0].default_value = v
        pup.outputs[0].keyframe_insert('default_value', frame=f)
    cam, mira, foco = camara(80, 1.4)
    lleva(cam, [(1, (.5, -8.2, .1)), (40, (.3, -7.6, .05)), (58, (.1, -6.6, 0)), (100, (0, -3.9, 0))])
    lleva(mira, [(1, (0, 0, .05)), (100, (0, 0, .02))])
    lleva(foco, [(1, (0, -1.1, 0)), (100, (0, -1.0, 0))])
    return s


def colmillo(nombre, largo, ancho, curva_):
    """Un goterón a punto de caer: ancho arriba, cuello fino y punta. Cuelga hacia -Z desde el origen."""
    n, k = 26, 18
    vs, fs = [], []
    for i in range(n):
        t = i / (n - 1)
        r = ancho * ((1 - t) ** 1.35 * .92 + .10 * math.exp(-((t - .86) / .10) ** 2)) + .004
        for j in range(k):
            a = 2 * math.pi * j / k
            vs.append((r * math.cos(a), r * math.sin(a) + curva_ * t * t, -largo * t))
    for i in range(n - 1):
        for j in range(k):
            fs.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    fs += [tuple(range(k))[::-1], tuple((n - 1) * k + j for j in range(k))]
    me = D.meshes.new(nombre)
    me.from_pydata(vs, [], fs)
    o = D.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def labio(x, o, lado):
    """Altura del borde de la boca en x con apertura o."""
    return lado * np.clip(1 - (np.abs(x) / 1.32) ** 2.4, 0, None) ** .75 * (1.38 if lado > 0 else 1.22) * o + .05 * lado * 0


def hocico(nombre, lado, mat):
    nu, nv, H = 460, 380, 4.2
    U, V = np.meshgrid(np.linspace(-3.4, 3.4, nu), np.linspace(0, 1, nv) ** 1.7)

    def forma(o):
        d = V * H
        Z = labio(U, o, lado) + lado * d
        rad = np.sqrt(U ** 2 + (Z * .8) ** 2)
        base = .75 * np.exp(-(rad / 2.1) ** 2) - .5 * np.exp(-(d / .16) ** 1.5)  # el borde se mete hacia dentro
        pliegue = .10 * np.sin(11 * d ** .75 + 1.8 * np.sin(1.5 * U) + .8 * np.sin(3.7 * U + lado)) * np.exp(-d * .55) * np.clip(d / .2, 0, 1)
        return np.stack([U, -(base + pliegue), Z], -1).reshape(-1, 3)

    i = np.arange(nu * nv).reshape(nv, nu)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = D.meshes.new(nombre)
    me.from_pydata(forma(0.0).tolist(), [], (q if lado > 0 else q[:, ::-1]).tolist())
    o = D.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o.shape_key_add(name='0')
    claves = []
    for e in (.33, .66, 1.0):
        s = o.shape_key_add(name=str(e), from_mix=False)
        s.data.foreach_set('co', forma(e).astype('f4').ravel())
        claves.append((e, s))
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return claves


# 1 cerrada · 4–13 se abre de golpe · 13–22 tiembla · 22–44 la cámara entra
def FAUCES():
    s = escena(48, 56)
    cielo(.55, .7, .7)
    panel('filo', (-3.6, -2.6, 2.6), (0, 0, .2), .3, 6, 30)
    panel('lomo', (4.2, -1.6, 1.0), (0, 0, 0), .5, 5, 20, (.55, .3, 1))
    panel('frente', (.6, -5.5, 3.6), (0, .5, 0), 2.6, .35, 26)
    panel('dentro', (0, 3.4, 0), (0, -2, 0), 1.6, 1.6, 7, (1, .06, .03))
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=3, fill_type='NGON', location=(0, 5.5, 0), rotation=(math.pi / 2, 0, 0))
    g = bpy.context.object
    m = D.materials.new('brasa')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    gr, ra, em, sa, tc, mp = (n.new(x) for x in ('ShaderNodeTexGradient', 'ShaderNodeValToRGB', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexCoord', 'ShaderNodeMapping'))
    gr.gradient_type = 'SPHERICAL'
    mp.inputs['Scale'].default_value = (.36, .36, .36)
    l.new(tc.outputs['Object'], mp.inputs[0])
    l.new(mp.outputs[0], gr.inputs[0])
    l.new(gr.outputs[0], ra.inputs[0])
    e = ra.color_ramp.elements
    e[0].position, e[0].color = .05, (0, 0, 0, 1)
    e[1].position, e[1].color = 1, (1, .10, .015, 1)
    e.new(.55).color = (.16, .002, .004, 1)
    l.new(ra.outputs[0], em.inputs[0])
    em.inputs[1].default_value = 1.1
    l.new(em.outputs[0], sa.inputs[0])
    g.data.materials.append(m)

    piel, hueso = cromo('piel', (.50, .50, .56), .13, 300, 1.35), cromo('colmillo', (.95, .95, 1), .05)
    paso = [(1, 0), (3, 0), (13, 1.0), (16, .86), (19, .94), (22, .88), (30, 1.0), (48, 1.0)]
    fr, va = [p[0] for p in paso], [p[1] for p in paso]
    for lado in (1, -1):
        abre(hocico('hocico' + '+-'[lado < 0], lado, piel), paso)
        rnd = random.Random(3 if lado > 0 else 8)
        for fila, (y0, esc, xs) in enumerate(((.12, 1.0, (-1.12, -.86, -.56, -.27, 0, .27, .56, .86, 1.12)), (.75, .62, (-.95, -.62, -.3, .02, .34, .66, .97)))):
            for i, x in enumerate(xs):
                canino = 1.30 if fila == 0 and abs(abs(x) - .56) < .02 else .52 if abs(x) < .4 else .62
                c = colmillo(f'c{lado}{fila}{i}', esc * canino * rnd.uniform(.85, 1.1), .125 * esc * (1.25 if canino > 1 else .9), -.20)
                c.data.materials.append(hueso)
                c.data.polygons.foreach_set('use_smooth', [True] * len(c.data.polygons))
                c.rotation_euler = (0, x * .22 * lado + (math.pi if lado < 0 else 0), rnd.uniform(-.2, .2))
                for f in range(1, 49):
                    o = np.interp(f, fr, va)
                    c.location = (x, y0, float(labio(np.array(x), o, lado)) + lado * .30)
                    c.keyframe_insert('location', frame=f)
    cam, mira, foco = camara(40, 0)
    lleva(cam, [(1, (.12, -4.9, -.1)), (13, (.06, -4.3, -.05)), (22, (0, -4.0, 0)), (34, (0, -1.9, 0)), (44, (0, 1.6, 0)), (48, (0, 3.6, 0))])
    lleva(mira, [(1, (0, 5, 0)), (48, (0, 9, 0))])
    return s


exec(compile("if __name__ == '__main__':" + FIN, 'planos.py', 'exec'))
