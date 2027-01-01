"""Planos CGI de la campaña. Cada función construye una escena editable.

    blender -b --factory-startup -P blender/planos.py -- P01                    secuencia completa
    ... -- P01 --cuadros 30,90 --escala 50 --muestras 24 --a carpeta            pruebas
    ... -- P01 --guardar                                                       solo guarda blender/escenas/P01.blend
"""
import argparse
import math
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nucleo import *  # noqa: E402,F403
import nucleo as N0  # noqa: E402


def alfa(s):
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.compression = 30


def fiel(s):
    """Con pantallas de la app: sin curva de cine, para que sus colores sean los de verdad."""
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'


# ---------- P01 · cimática: el metal dibuja la canción ----------
def P01():
    s = escena(119, 72)
    cielo(1.1, .22, .85)
    panel('tira', (-3.5, 3.5, 2.2), (0, 0, 0), .35, 6, 12)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=700, y_subdivisions=700, size=7)
    o = bpy.context.object
    o.name = 'metal'
    o.data.materials.append(cromo('mercurio', (.88, .88, .92), .03))
    N = Nodos('cimatica')
    pos = N.n('GeometryNodeInputPosition').outputs[0]
    fase, amp, fina = (N.n('ShaderNodeValue') for _ in range(3))
    fase.label, amp.label, fina.label = 'fase', 'grave', 'onda fina'

    def onda(k, giro0, n):
        """Suma de n ondas planas: la figura que hace un líquido sobre un altavoz."""
        tot = None
        for i in range(n):
            a = giro0 + math.pi * i / n
            d = N.n('ShaderNodeVectorMath', {'operation': 'DOT_PRODUCT'}, i0=pos, i1=(k * math.cos(a), k * math.sin(a), 0)).outputs['Value']
            c = N.n('ShaderNodeMath', {'operation': 'COSINE'}, i0=d).outputs[0]
            tot = c if tot is None else N.n('ShaderNodeMath', {'operation': 'ADD'}, i0=tot, i1=c).outputs[0]
        return tot

    largo = N.n('ShaderNodeVectorMath', {'operation': 'LENGTH'}, i0=pos).outputs['Value']
    cae = N.n('ShaderNodeMapRange', {'interpolation_type': 'SMOOTHERSTEP'}, i0=largo, i1=.3, i2=2.6, i3=1.0, i4=.12).outputs[0]
    ruido = N.n('ShaderNodeTexNoise', {'noise_dimensions': '4D'}, Vector=pos, W=fase.outputs[0], Scale=.55, Detail=1.0).outputs[0]
    m = lambda op, a, b: N.n('ShaderNodeMath', {'operation': op}, i0=a, i1=b).outputs[0]
    z = m('MULTIPLY', m('MULTIPLY', onda(7.5, .2, 3), amp.outputs[0]), cae)
    z2 = m('MULTIPLY', m('MULTIPLY', onda(16, .55, 3), fina.outputs[0]), cae)
    mar = m('MULTIPLY', ruido, .35)
    tz = m('ADD', m('ADD', z, z2), mar)
    ent = N.ent.outputs[0]
    sp = N.n('GeometryNodeSetPosition', Geometry=ent, Offset=N.n('ShaderNodeCombineXYZ', Z=tz).outputs[0])
    N.une(N.n('GeometryNodeSetShadeSmooth', i0=sp.outputs[0]).outputs[0], N.sal.inputs[0])
    o.modifiers.new('c', 'NODES').node_group = N.g
    g = 0
    for i in range(0, 122):
        e = env('grave', 0, i)
        g = max(e, g * .86)  # sube de golpe, cae como un líquido denso
        sube = min(1, i / 14)
        for nodo, v in ((amp, .008 + .075 * g * sube), (fina, .001 + .006 * env('medio', 0, i) * sube), (fase, i * .008)):
            nodo.outputs[0].default_value = v
            nodo.outputs[0].keyframe_insert('default_value', frame=i + 1)
    cam, mira, foco = camara(85, 1.6)
    lleva(cam, [(1, (.3, -2.0, .95)), (60, (.1, -2.7, 1.6)), (119, (-.2, -3.3, 3.6))])
    lleva(mira, [(1, (.05, -.1, .22)), (119, (0, 0, .15))])
    lleva(foco, [(1, (.1, -.5, .25)), (119, (0, -.1, .2))])
    return s


# ---------- cintas: la escultura ----------
def cintas(p=2, q=3, m=30):
    """Un nudo de toro estirado en vertical, con el grosor que respira, y tres gotas que lo orbitan (la esfera del logotipo)."""
    c = D.curves.new('cinta', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u = '3D', 1, 10, 10
    sp = c.splines.new('NURBS')
    sp.points.add(m - 1)
    for i in range(m):
        a = 2 * math.pi * i / m
        r = .8 * (.78 + .40 * math.cos(q * a))
        sp.points[i].co = (r * math.cos(p * a), .5 * math.sin(q * a), 1.5 * r * math.sin(p * a), 1)
        sp.points[i].radius = .2 * (1 + .5 * math.sin(2 * a + .7))
    sp.use_cyclic_u, sp.order_u = True, 4
    o = D.objects.new('cinta', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    x = D.objects.new('cinta_m', D.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    bpy.context.scene.collection.objects.link(x)
    D.objects.remove(o)
    return [x, bola('sat1', .17, (.95, -.1, 1.25)), bola('sat2', .08, (-1.0, .2, -1.2)), bola('sat3', .055, (-.82, .1, -1.42))]


def fluye(w, fu, cuadros, desde_s, base=.32, golpe=.16, vel=.011):
    g = 0
    for i in range(cuadros + 2):
        g = max(env('grave', desde_s, i), g * .88)
        w.outputs[0].default_value = i * vel
        w.outputs[0].keyframe_insert('default_value', frame=i + 1)
        fu.outputs[0].default_value = base + golpe * g
        fu.outputs[0].keyframe_insert('default_value', frame=i + 1)


# ---------- P02 · escultura ----------
def P02():
    s = escena(119, 48)
    alfa(s)
    estudio(1.0)
    cielo(1.1, .32, .6)
    ps = cintas()
    o, w, fu = liquido(ps, cromo('cromo', (.95, .95, .97), .015, 420, 1.35), .02, .035, 5, .3, .8)
    fluye(w, fu, 119, 3.967)
    gira(o, [(1, (0, 0, -70)), (119, (8, 0, 60))])
    cam, mira, foco = camara(70, 2.0)
    lleva(cam, [(1, (.2, -2.6, .3)), (50, (.1, -6.2, .2)), (119, (0, -7.4, 0))])
    lleva(mira, [(1, (.1, 0, .35)), (119, (0, 0, 0))])
    lleva(foco, [(1, (0, -.5, .2)), (119, (0, -.4, 0))])
    return s


# ---------- P03 · Li/qu/id ----------
def P03():
    s = escena(119, 48)
    alfa(s)
    estudio(1.0)
    cielo(1.1, .38, .7)
    fuentes = []
    y0 = 0
    filas = [letras(x, 2.3, .2) for x in ('Li', 'qu', 'id')]
    total = sum(f['alto'] for f in filas) + 2 * .13
    y0 = total / 2
    for f in filas:
        f.location.z = y0 - f['alto'] / 2
        y0 -= f['alto'] + .13
        fuentes.append(f)
    rnd = random.Random(8)
    for k in range(11):
        r = rnd.uniform(.09, .24)
        fin = (rnd.uniform(-1.0, 1.0), rnd.uniform(-.1, .1), rnd.uniform(-1.6, 1.7))
        a = rnd.uniform(0, 6.28)
        b = bola(f'gota{k}', r)
        lleva(b, [(1, (1.0 * math.cos(a), -.3, 1.9 * math.sin(a))), (34 + k, fin), (119, (fin[0], fin[1], fin[2] - .12))])
        for c, e in ((1, 1.5), (34, 1), (52 + k, .05)):
            b.scale = (e, e, e)
            b.keyframe_insert('scale', frame=c)
        fuentes.append(b)
    o, w, fu = liquido(fuentes, cromo('cromo', (.95, .95, .97), .015, 420, 1.35), .018, .02, 2, .0, 1.5)
    # del caos a la palabra: la ondulación se apaga de golpe en el compás y late con el bajo
    g = 0
    for i in range(121):
        g = max(env('grave', 7.935, i), g * .85)
        k = max(0, 1 - i / 30)
        w.outputs[0].default_value = i * .02
        w.outputs[0].keyframe_insert('default_value', frame=i + 1)
        fu.outputs[0].default_value = 2.6 * k ** 2.2 + .05 + .06 * g + (.0 if i < 104 else ((i - 104) / 15) ** 2 * 1.2)
        fu.outputs[0].keyframe_insert('default_value', frame=i + 1)
    gira(o, [(1, (0, 0, -38)), (45, (0, 0, -7)), (119, (0, 0, 9))])
    cam, mira, foco = camara(75, 2.8)
    lleva(cam, [(1, (0, -7.6, .4)), (45, (0, -11.0, .1)), (119, (0, -11.6, 0))])
    lleva(mira, [(1, (0, 0, .05)), (119, (0, 0, .03))])
    lleva(foco, [(1, (0, -.2, 0)), (119, (0, -.2, 0))])
    return s


# ---------- P04 · macro del teléfono, luz rasante ----------
def P04():
    s = escena(119, 48)
    fiel(s)
    panel('rasante', (-3.4, 1.6, 1.1), (0, .1, 0), .35, 5, 16)
    panel('filo', (2.8, 2.6, .8), (0, 0, 0), .2, 4, 20, (.7, .5, 1))
    panel('fondo_v', (0, 5, 3), (0, 0, 0), 5, 2, 1.6, VIOLETA)
    t = telefono('tel', pantalla('ui', UI / 'sonando4', 1, 0, 1.15), (.16, .15, .2), 2.0)
    # una lámina de metal que se retira y deja ver la pantalla
    gotas = []
    rnd = random.Random(4)
    for k in range(14):
        b = bola(f'g{k}', rnd.uniform(.05, .13), sub=4)
        x, y = rnd.uniform(-.42, .42), rnd.uniform(-.25, .85)
        b.scale = (1, 1, .5)
        lleva(b, [(1, (x * .7, y * .8 + .1, .1)), (20 + k * 2, (x, y, .1)), (80 + k * 2, (x * 2.7, y * 1.3 + (1.1 if k % 2 else -.9), .16))])
        gotas.append(b)
    o, w, fu = liquido(gotas, cromo('cromo', (.95, .95, .97), .015), .008, .05, 2, .03, 3)
    fluye(w, fu, 119, 11.9, .03, .03, .02)
    cam, mira, foco = camara(80, 1.4)
    lleva(cam, [(1, (.75, -.95, .62)), (119, (-.55, -1.95, 1.55))])
    lleva(mira, [(1, (-.02, .42, .08)), (119, (0, .02, .08))])
    lleva(foco, [(1, (0, .34, .08)), (119, (0, .1, .08))])
    cam.rotation_mode = 'XYZ'
    return s


def luces_tel(k=1.0):
    cielo(.4, .3, .5)
    panel('izq', (-4, -2, 1.2), (0, 0, 0), .5, 7, 13 * k)
    panel('der', (4, -1.2, .4), (0, 0, 0), .35, 7, 17 * k)
    panel('alto', (0, -.5, 5), (0, 0, 0), 3.5, 1, 7 * k)
    panel('contra', (-2.4, 4, 2), (0, 0, 0), 2, 5, 7 * k, (.7, .55, 1))
    panel('bajo', (1, -1, -5), (0, 0, 0), 4, 1, 3 * k)


def de_pie(e):
    """El teléfono se modela tumbado: un padre lo pone de pie mirando a -Y."""
    p = D.objects.new(e.name + '_giro', None)
    bpy.context.scene.collection.objects.link(p)
    e.parent = p
    e.rotation_euler = (math.pi / 2, 0, 0)
    return p


# ---------- P05 · el producto entero (drop) ----------
def P05():
    s = escena(119, 40)
    alfa(s)
    fiel(s)
    luces_tel()
    p = de_pie(telefono('tel', cambia_pantalla(pantalla('ui', TOMAS / 'inicio', 1, 0, 1.05), UI / 'sonando4', 29)))
    p.children[0].name = 'tel'
    # cae en el drop y se asienta con peso; en el pulso 8 se inclina para enseñar el canto
    lleva(p, [(1, (0, -2.6, .9)), (12, (0, .1, -.06)), (24, (0, 0, 0)), (119, (0, 0, .03))])
    gira(p, [(1, (-58, 26, 80)), (13, (3, -3, -38)), (28, (0, 0, -27)), (60, (-2, 1, -17)), (72, (2, -4, 32)), (119, (0, -3, 17))])
    cam, mira, foco = camara(70, 0)
    lleva(cam, [(1, (0, -6.7, 0)), (119, (0, -6.15, .04))])
    cam.data.shift_y = .042  # deja el tercio alto para el titular
    return s


# ---------- P06 · la letra ----------
def P06():
    s = escena(119, 48)
    fiel(s)
    panel('rasante', (3.2, 1.8, 1.2), (0, 0, 0), .3, 5, 15)
    panel('filo', (-3, 2.4, .7), (0, 0, 0), .2, 4, 22, (.6, .4, 1))
    telefono('tel', pantalla('ui', UI / 'letra4', 1, 0, 1.5), (.16, .15, .2), 2.0)
    cam, mira, foco = camara(72, 2.2)
    # La línea que se canta queda hacia el 62 % de la altura de la pantalla
    lleva(cam, [(1, (-.75, -2.75, 1.55)), (59, (-.5, -2.7, 2.0)), (60, (.95, -2.35, 1.95)), (119, (.45, -2.6, 2.35))])
    lleva(mira, [(1, (0, -.12, .08)), (119, (0, -.16, .08))])
    lleva(foco, [(1, (0, -.24, .08)), (119, (0, -.24, .08))])
    for f in [f for capa in cam.animation_data.action.layers for t in capa.strips for b in t.channelbags for f in b.fcurves]:
        for k in f.keyframe_points:
            if abs(k.co.x - 59) < .5:
                k.interpolation = 'CONSTANT'
    return s


# ---------- P07 · cinco MP3 en carrusel, un color por compás ----------
def P07():
    s = escena(119, 40)
    alfa(s)
    fiel(s)
    luces_tel(.8)
    eje = D.objects.new('eje', None)
    bpy.context.scene.collection.objects.link(eje)
    eje.location = (0, 1.5, 0)
    tintes = {'mp3-arcade': (.5, .38, .85), 'mp3-casete': (.8, .45, .06), 'mp3-oceano': (.04, .12, .6), 'mp3-cereza': (.5, .01, .05)}
    for i, (n, tinte) in enumerate(tintes.items()):
        p = de_pie(telefono(n, pantalla(n, TOMAS / n, 1, i * 6, 1.0), tinte))
        a = math.radians(90 * i)
        p.parent = eje
        p.location = (1.5 * math.sin(a), -1.5 * math.cos(a), 0)
        p.rotation_euler = (0, 0, a)
    # salta en cada compás (29,75 cuadros) y se pasa un poco antes de asentarse
    cl = [(1, (0, 0, 14))]
    for i in range(4):
        c = round(1 + i * 29.75)
        if i:
            cl += [(c, (0, 0, -90 * i + 9))]
        cl += [(c + 7 if i else 9, (0, 0, -90 * i - 6)), (c + 14, (0, 0, -90 * i)), (c + 24, (0, 0, -90 * i - 3))]
    cl = [(c, r) for c, r in cl if c < 119]
    fin = []
    for i, (c, r) in enumerate(cl):
        fin.append((c, r))
    gira(eje, fin)
    cam, mira, foco = camara(70, 0)
    lleva(cam, [(1, (0, -6.7, .3)), (119, (0, -6.3, -.15))])
    cam.data.shift_y = .068  # deja el tercio alto para el titular
    return s


# ---------- P08 · juntos: Jam en dos teléfonos y la tele ----------
def P08():
    s = escena(119, 40)
    alfa(s)
    fiel(s)
    luces_tel()
    a = de_pie(telefono('jam', pantalla('jam', TOMAS / 'jam', 1, 90, 1.05)))
    b = de_pie(telefono('amigos', pantalla('amigos', TOMAS / 'amigos', 1, 40, 1.05)))
    lleva(a, [(1, (-1.25, -.6, -.7)), (9, (-.38, 0, -.2)), (59, (-.36, -.05, -.17)), (72, (-.16, -.35, -.72)), (119, (-.12, -.35, -.68))])
    gira(a, [(1, (0, -30, 45)), (10, (0, 4, 17)), (59, (0, 3, 12)), (73, (-6, -3, 14)), (119, (-5, -2, 8))])
    lleva(b, [(1, (1.7, .6, .9)), (12, (.42, .45, .3)), (59, (.4, .42, .27)), (72, (2.4, 1.2, .6)), (119, (2.6, 1.2, .6))])
    gira(b, [(1, (0, 32, -55)), (13, (0, -4, -17)), (59, (0, -3, -12)), (119, (0, 10, -40))])
    # la tele entra en el compás 3
    w, h = 1.92, 1.92 * 9 / 16
    e = D.objects.new('tele', None)
    bpy.context.scene.collection.objects.link(e)
    m = caja_redonda(w + .05, h + .05, .07, .035, .012, 'tele_marco')
    m.data.materials.append(principled('tele_m', Base_Color=(.05, .05, .06, 1), Metallic=1, Roughness=.3))
    q = caja_redonda(w, h, .002, .02, 0, 'tele_pantalla')
    q.location.z = .037
    q.data.materials.append(pantalla('tele', TOMAS / 'tele', 1, 260, 1.1))
    m.parent = q.parent = e
    p = de_pie(e)
    lleva(p, [(1, (.4, 9, 8)), (59, (.4, 6, 5.2)), (73, (.02, .5, .74)), (119, (0, .42, .72))])
    gira(p, [(59, (-30, 0, -50)), (74, (0, 0, -13)), (119, (0, 0, -7))])
    cam, mira, foco = camara(70, 0)
    lleva(cam, [(1, (0, -7.0, 0)), (119, (0, -6.7, .05))])
    cam.data.shift_y = .075  # deja el tercio alto para el titular
    return s


# ---------- P09 · la forma cambia de materia ----------
def P09():
    """120 cuadros: cuatro materias, una por compás, sobre la misma forma que no deja de moverse."""
    s = escena(119, 56)
    alfa(s)
    estudio(1.6)
    cielo(1.2, .35, .6)
    panel('calida', (3.4, 2.2, 3.4), (0, 0, 0), 1.4, 3, 9, (1, .25, .35))
    panel('fria', (-4, .5, -3), (0, 0, 0), 1.4, 3, 9, (.1, .35, 1))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=8, radius=1)
    o = bpy.context.object
    o.name = 'forma'
    N = Nodos('pliegues')
    pos = N.n('GeometryNodeInputPosition').outputs[0]
    w, am = N.n('ShaderNodeValue'), N.n('ShaderNodeValue')
    d1 = ruido_vector(N, pos, .75, w.outputs[0])
    e1 = N.n('ShaderNodeVectorMath', {'operation': 'SCALE'}, i0=d1)
    N.une(am.outputs[0], e1.inputs['Scale'])
    p1 = N.n('ShaderNodeVectorMath', {'operation': 'ADD'}, i0=pos, i1=e1.outputs[0]).outputs[0]
    d2 = ruido_vector(N, p1, 1.15, w.outputs[0])
    e2 = N.n('ShaderNodeVectorMath', {'operation': 'SCALE'}, i0=d2, Scale=1.15)
    p2 = N.n('ShaderNodeVectorMath', {'operation': 'ADD'}, i0=p1, i1=e2.outputs[0]).outputs[0]
    sp = N.n('GeometryNodeSetPosition', Geometry=N.ent.outputs[0], Position=p2)
    N.une(N.n('GeometryNodeSetShadeSmooth', i0=sp.outputs[0]).outputs[0], N.sal.inputs[0])
    o.modifiers.new('p', 'NODES').node_group = N.g
    g = 0
    for i in range(121):
        g = max(env('grave', 31.74, i), g * .84)
        w.outputs[0].default_value = i * .012 + (i // 30) * .83  # salto de forma en cada compás, con el corte
        w.outputs[0].keyframe_insert('default_value', frame=i + 1)
        am.outputs[0].default_value = 1.5 + .7 * g
        am.outputs[0].keyframe_insert('default_value', frame=i + 1)
    vidrio = principled('cristal', Base_Color=(.93, .9, 1, 1), Roughness=.0, IOR=1.42, Transmission_Weight=1.0)
    mats = [cromo('cromo', (.95, .95, .97), .015), irisado('aceite', 380, 420, .9, tornasol=((.02, .12, .9), (.9, .05, .55), (1, .32, .04), (.05, .7, .95), (.45, .1, 1))), vidrio, irisado('violeta', 250, 160, .6, (.55, .35, 1), 1.9, .12)]
    copias = [o]
    for m in mats[1:]:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        copias.append(c)
    for i, (c, m) in enumerate(zip(copias, mats)):
        c.data.materials.append(m)
        for f, oc in ((1, i != 0), (round(1 + i * 29.75), False), (round(1 + (i + 1) * 29.75), True)):
            c.hide_render = oc
            c.keyframe_insert('hide_render', frame=f)
        gira(c, [(1, (0, 0, -60)), (119, (25, 0, 120))])
    cam, mira, foco = camara(70, 0)
    lleva(cam, [(1, (0, -11.2, 0)), (119, (0, -10.4, 0))])
    cam.data.shift_y = -.035
    return s


# ---------- P10 · Tu Año Líquido ----------
def P10():
    s = escena(119, 40)
    alfa(s)
    fiel(s)
    luces_tel()
    p = de_pie(telefono('anio', pantalla('anio', TOMAS / 'anio-forma', 1, 0, 1.1)))
    lleva(p, [(1, (0, -1.2, -1.5)), (10, (0, 0, .07)), (22, (0, 0, 0)), (119, (0, 0, .02))])
    gira(p, [(1, (40, 0, -120)), (13, (0, 2, 24)), (59, (0, 1, 12)), (73, (0, -2, -30)), (119, (0, -1, -15))])
    cam, mira, foco = camara(70, 0)
    lleva(cam, [(1, (0, -8.3, 0)), (119, (0, -7.9, 0))])
    cam.data.shift_y = .115  # deja el tercio alto para el titular
    return s


# ---------- P11 · todo junto, en calma ----------
def P11():
    s = escena(238, 56)
    fiel(s)
    panel('horizonte', (0, 9, 1.2), (0, 0, 1.2), 20, 9.5, .42, (.20, .07, .9), True, True)
    cielo(.9, .4, .6)
    panel('izq', (-5, -1, 3), (0, 0, .8), .5, 6, 14)
    panel('der', (5, 0, 2.4), (0, 0, .8), .4, 6, 14)
    panel('alto', (0, 1, 7), (0, 0, 0), 6, 1.2, 5)
    # charco de mercurio
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=500, y_subdivisions=500, size=16, location=(0, 3, 0))
    a = bpy.context.object
    a.name = 'charco'
    a.data.materials.append(cromo('charco', (.6, .58, .72), .035))
    N = Nodos('charco')
    pos = N.n('GeometryNodeInputPosition').outputs[0]
    w, am = N.n('ShaderNodeValue'), N.n('ShaderNodeValue')
    r1 = N.n('ShaderNodeTexNoise', {'noise_dimensions': '4D'}, Vector=pos, W=w.outputs[0], Scale=.9, Detail=1.5).outputs[0]
    # anillos que salen del centro con cada golpe de bajo
    d = N.n('ShaderNodeVectorMath', {'operation': 'LENGTH'}, i0=pos).outputs['Value']
    fa = N.n('ShaderNodeValue')
    sn = N.n('ShaderNodeMath', {'operation': 'SINE'}, i0=N.n('ShaderNodeMath', {'operation': 'SUBTRACT'}, i0=N.n('ShaderNodeMath', {'operation': 'MULTIPLY'}, i0=d, i1=9.0).outputs[0], i1=fa.outputs[0]).outputs[0]).outputs[0]
    ca = N.n('ShaderNodeMapRange', {'interpolation_type': 'SMOOTHERSTEP'}, i0=d, i1=.3, i2=3.6, i3=1.0, i4=0.0).outputs[0]
    M = lambda op, x, y: N.n('ShaderNodeMath', {'operation': op}, i0=x, i1=y).outputs[0]
    z = M('ADD', M('MULTIPLY', r1, .1), M('MULTIPLY', M('MULTIPLY', sn, am.outputs[0]), ca))
    sp = N.n('GeometryNodeSetPosition', Geometry=N.ent.outputs[0], Offset=N.n('ShaderNodeCombineXYZ', Z=M('SUBTRACT', z, .05)).outputs[0])
    N.une(N.n('GeometryNodeSetShadeSmooth', i0=sp.outputs[0]).outputs[0], N.sal.inputs[0])
    a.modifiers.new('c', 'NODES').node_group = N.g
    g = 0
    for i in range(240):
        g = max(env('grave', 47.61, i), g * .93)
        for nodo, v in ((w, i * .007), (fa, i * .24), (am, .003 + .012 * g)):
            nodo.outputs[0].default_value = v
            nodo.outputs[0].keyframe_insert('default_value', frame=i + 1)
    # siete teléfonos como monolitos, en abanico
    tomas = [('mp3-casete', -1.5, 1.9, 26), ('letra', -.86, .75, 15), ('mp3-oceano', 1.5, 1.9, -26), ('jam', .86, .75, -15), ('anio-forma', 0, .1, 0)]
    for i, (n, x, y, rot) in enumerate(tomas):
        p = de_pie(telefono(n, pantalla(n, TOMAS / n, 1, 0, 1.0), alto=1.7))
        lleva(p, [(1, (x, y, .25)), (150, (x, y, .78)), (238, (x, y, .8))])
        p.rotation_euler = (0, 0, math.radians(rot))
    # y la escultura, flotando en el centro
    ps = cintas()
    o, w2, fu = liquido(ps, cromo('cromo', (.95, .95, .97), .015, 420, 1.35), .02, .035, 5, .3, .8)
    fluye(w2, fu, 238, 47.61, .28, .12, .009)
    o.scale = (.42, .42, .42)
    lleva(o, [(1, (0, .2, 1.9)), (238, (0, .4, 2.55))])
    gira(o, [(1, (0, 0, 0)), (238, (0, 0, 130))])
    cam, mira, foco = camara(48, 0)
    lleva(cam, [(1, (.9, -3.6, .45)), (238, (-.1, -7.2, 1.5))])
    lleva(mira, [(1, (0, .2, 1.5)), (238, (0, .5, 1.72))])
    return s


# ---------- P12 · cierre: la gota se vuelve palabra ----------
def P12():
    s = escena(134, 56)
    alfa(s)
    estudio(1.0)
    cielo(1.1, .5, .55)
    t = letras('Liquid', 2.45, .1)
    fuentes = [t]
    rnd = random.Random(2)
    b0 = bola('gota', .42, sub=6)
    lleva(b0, [(1, (0, 0, 2.7)), (9, (0, 0, .0)), (20, (0, 0, 0))])
    for c, e in ((1, (.8, .8, 1.35)), (8, (.8, .8, 1.35)), (12, (2.6, .7, .55)), (26, (.02, .02, .02))):
        b0.scale = e
        b0.keyframe_insert('scale', frame=c)
    fuentes.append(b0)
    # la palabra se abre desde el centro
    for c, e in ((1, (.001, .001, .001)), (8, (.001, .001, .001)), (20, (1.06, 1.0, .9)), (30, (.985, 1, 1.03)), (42, (1, 1, 1))):
        t.scale = e
        t.keyframe_insert('scale', frame=c)
    # gotas que cuelgan y caen, como en el logotipo
    for k, (x, c0) in enumerate(((-1.12, 40), (.42, 62), (1.18, 84))):
        g = bola(f'cae{k}', .055 + .012 * k)
        lleva(g, [(1, (x, 0, -.2)), (c0, (x, 0, -.24)), (c0 + 22, (x, 0, -.42)), (c0 + 34, (x, 0, -2.6)), (134, (x, 0, -2.7))])
        fuentes.append(g)
    o, w, fu = liquido(fuentes, cromo('cromo', (.95, .95, .97), .015, 420, 1.35), .009, .014, 2, .0, 2.2)
    g = 0
    for i in range(136):
        g = max(env('grave', 55.54, i), g * .85)
        k = max(0, 1 - i / 34)
        w.outputs[0].default_value = i * .02
        w.outputs[0].keyframe_insert('default_value', frame=i + 1)
        fu.outputs[0].default_value = .9 * k ** 2 + .02 + .035 * g * min(1, max(0, (130 - i) / 40))
        fu.outputs[0].keyframe_insert('default_value', frame=i + 1)
    gira(o, [(1, (0, 0, -20)), (40, (0, 0, 4)), (134, (0, 0, -3))])
    cam, mira, foco = camara(75, 0)
    lleva(cam, [(1, (0, -11, 0)), (134, (0, -10.4, 0))])
    return s


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('plano')
    a.add_argument('--cuadros')
    a.add_argument('--rango')
    a.add_argument('--escala', type=int, default=100)
    a.add_argument('--muestras', type=int)
    a.add_argument('--a')
    a.add_argument('--guardar', action='store_true')
    q = a.parse_args(sys.argv[sys.argv.index('--') + 1:])
    s = globals()[q.plano]()
    s.render.resolution_percentage = q.escala
    if q.muestras:
        s.cycles.samples = q.muestras
    if q.guardar:
        d = AQUI / 'escenas'
        d.mkdir(exist_ok=True)
        s.render.filepath = f'//../../remotion/public/cgi/{q.plano}/'
        bpy.ops.wm.save_as_mainfile(filepath=str(d / f'{q.plano}.blend'), compress=True)
        bpy.ops.file.make_paths_relative()
        bpy.ops.wm.save_mainfile(compress=True)
        sys.exit()
    dest = Path(q.a) if q.a else RAIZ / 'remotion/public/cgi' / q.plano
    dest.mkdir(parents=True, exist_ok=True)
    ext = '.png' if s.render.film_transparent else '.jpg'
    ini, fin = map(int, q.rango.split('-')) if q.rango else (s.frame_start, s.frame_end)
    lista = [int(x) for x in q.cuadros.split(',')] if q.cuadros else range(ini, fin + 1)
    for f in lista:
        ruta = dest / (f'{q.plano}_{f:04d}{ext}' if q.a else f'{f:04d}{ext}')
        if not q.a and ruta.exists():
            continue  # reanudable
        t0 = time.time()
        s.frame_set(f)
        s.render.filepath = str(ruta)
        bpy.ops.render.render(write_still=True)
        print(f'LISTO {q.plano} {f} {time.time() - t0:.1f}s', flush=True)
