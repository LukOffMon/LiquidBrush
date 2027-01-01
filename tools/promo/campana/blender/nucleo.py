"""Piezas comunes de todos los planos: render, luces de estudio, metal, SDF líquido, teléfono y cámara."""
import json
import math
import random
from pathlib import Path

import bpy
import numpy as np
import openvdb
from mathutils import Vector

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
UI = RAIZ / 'remotion/public/ui'
TOMAS = RAIZ.parent / 'salida/trailer'
MAPA = json.loads((RAIZ / 'AUDIO_MAP.json').read_text(encoding='utf8'))
FPS = MAPA['fps']
VIOLETA = (.36, .19, 1.0)
C = bpy.context
D = bpy.data


# ---------- escena ----------
def escena(cuadros, muestras=48, exposicion=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, cuadros
    s.render.fps = FPS
    s.render.resolution_x, s.render.resolution_y = 1080, 1920
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    y = s.cycles
    y.device = 'GPU'
    y.samples = muestras
    y.use_adaptive_sampling = True
    y.adaptive_threshold = .035
    y.use_denoising = True
    y.denoiser = 'OPTIX'
    y.max_bounces, y.glossy_bounces, y.transmission_bounces, y.diffuse_bounces = 8, 6, 8, 2
    y.caustics_reflective = y.caustics_refractive = False
    y.sample_clamp_indirect = 6
    s.render.use_motion_blur = True
    s.render.motion_blur_shutter = .5
    s.render.use_persistent_data = True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Very High Contrast'
    s.view_settings.exposure = exposicion
    s.render.image_settings.file_format = 'JPEG'
    s.render.image_settings.quality = 97
    w = D.worlds.new('mundo')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    return s


def curva(obj, ruta, puntos, indice=-1, suave='BEZIER', tipo='AUTO_CLAMPED'):
    """puntos: [(cuadro, valor)]. Las curvas llevan peso: nunca lineales salvo que se pida."""
    for c, v in puntos:
        if indice >= 0:
            getattr(obj, ruta)[indice] = v
        else:
            setattr(obj, ruta, v)
        obj.keyframe_insert(ruta, index=indice, frame=c)
    a = obj.animation_data.action
    fcs = [f for capa in a.layers for tira in capa.strips for bolsa in tira.channelbags for f in bolsa.fcurves]
    for f in fcs:
        if f.data_path == ruta and (indice < 0 or f.array_index == indice):
            for k in f.keyframe_points:
                k.interpolation = suave
                k.handle_left_type = k.handle_right_type = tipo


def anima_entrada(sock, puntos, suave='BEZIER'):
    for c, v in puntos:
        sock.default_value = v
        sock.keyframe_insert('default_value', frame=c)
    a = sock.id_data.animation_data.action
    for f in [f for capa in a.layers for tira in capa.strips for bolsa in tira.channelbags for f in bolsa.fcurves]:
        for k in f.keyframe_points:
            k.interpolation = suave


def env(banda, desde_s, i):
    e = MAPA['envolventes'][banda]
    return e[max(0, min(len(e) - 1, int(round(desde_s * FPS)) + i))]


# ---------- luces ----------
def panel(nombre, pos, mira, ancho, alto, fuerza, color=(1, 1, 1), degradado=True, camara=False):
    """Softbox: plano emisor con caída en los bordes. Es lo que se ve reflejado en el cromo."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=pos)
    o = C.object
    o.name = nombre
    o.scale = (ancho, alto, 1)
    o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('Z', 'Y').to_euler()
    m = D.materials.new(nombre)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    sal, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    em.inputs[0].default_value = (*color, 1)
    em.inputs[1].default_value = fuerza
    if degradado:
        tc, sep = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ')
        l.new(tc.outputs['UV'], sep.inputs[0])
        prod = None
        for eje in (0, 1):
            r = n.new('ShaderNodeValToRGB')
            r.color_ramp.interpolation = 'EASE'
            e = r.color_ramp.elements
            e[0].position, e[0].color = 0, (0, 0, 0, 1)
            e[1].position, e[1].color = 1, (0, 0, 0, 1)
            for q in (.28, .72):
                x = e.new(q)
                x.color = (1, 1, 1, 1)
            l.new(sep.outputs[eje], r.inputs[0])
            if prod is None:
                prod = r.outputs[0]
            else:
                mm = n.new('ShaderNodeMath')
                mm.operation = 'MULTIPLY'
                l.new(prod, mm.inputs[0])
                l.new(r.outputs[0], mm.inputs[1])
                prod = mm.outputs[0]
        mf = n.new('ShaderNodeMath')
        mf.operation = 'MULTIPLY'
        mf.inputs[1].default_value = fuerza
        l.new(prod, mf.inputs[0])
        l.new(mf.outputs[0], em.inputs[1])
    l.new(em.outputs[0], sal.inputs[0])
    o.data.materials.append(m)
    o.visible_camera = camara
    return o


def cielo(k=1.0, violeta=.5, escala=1.0, semilla=0.0):
    """Entorno solo para reflejos: bandas blandas de blanco, gris y negro (el cromo es lo que refleja). La cámara ve negro."""
    w = C.scene.world
    n, l = w.node_tree.nodes, w.node_tree.links
    n.clear()
    tc, mp, no, r = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB')
    mp.inputs['Scale'].default_value = (1.0, .8, 2.3)
    mp.inputs['Location'].default_value = (semilla, 0, 0)
    no.inputs['Scale'].default_value = escala
    no.inputs['Detail'].default_value = .5
    no.inputs['Distortion'].default_value = 1.1
    e = r.color_ramp.elements
    r.color_ramp.interpolation = 'B_SPLINE'
    e[0].position, e[0].color = .30, (0, 0, 0, 1)
    e[1].position, e[1].color = .72, (0, 0, 0, 1)
    v = [a + (b - a) * violeta for a, b in zip((.5, .5, .55), (.30, .14, 1.0))]
    for q, c in ((.40, (0, 0, 0)), (.43, tuple(v)), (.455, (.01, .01, .015)), (.50, (.05, .05, .06)), (.525, (.8, .8, .85)), (.54, (3.2, 3.2, 3.3)), (.555, (.16, .16, .19)), (.60, (0, 0, 0)), (.64, (.22, .22, .27))):
        e.new(q).color = (*c, 1)
    l.new(tc.outputs['Generated'], mp.inputs[0])
    l.new(mp.outputs[0], no.inputs['Vector'])
    l.new(no.outputs[0], r.inputs[0])
    bg, neg, lp, mx, sal = n.new('ShaderNodeBackground'), n.new('ShaderNodeBackground'), n.new('ShaderNodeLightPath'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeOutputWorld')
    bg.inputs[1].default_value = k
    neg.inputs[0].default_value = (0, 0, 0, 1)
    l.new(r.outputs[0], bg.inputs[0])
    l.new(lp.outputs['Is Camera Ray'], mx.inputs[0])
    l.new(bg.outputs[0], mx.inputs[1])
    l.new(neg.outputs[0], mx.inputs[2])
    l.new(mx.outputs[0], sal.inputs[0])


def estudio(violeta=1.0, k=1.0):
    """Set oscuro: tiras largas y estrechas (líneas blancas del cromo), cenital y contra violeta."""
    cielo(1.0 * k, .6 * violeta)
    panel('tira_izq', (-5, -2.5, 1.5), (0, 0, 0), .9, 9, 15 * k)
    panel('tira_der', (4.6, -3.2, -.6), (0, 0, 0), .45, 8, 20 * k)
    panel('cenital', (0, -1, 6.5), (0, 0, 0), 5, 2.2, 8 * k)
    panel('suelo', (1.5, -1, -6), (0, 0, 0), 4, 1.2, 3 * k, (.75, .8, 1))
    panel('contra_v', (-3.2, 5, 2.6), (0, 0, 0), 2.6, 6, 11 * k * violeta, VIOLETA)
    panel('contra_f', (4, 4.5, -2.5), (0, 0, 0), 1.6, 6, 7 * k * violeta, (.62, .32, 1))


# ---------- materiales ----------
def principled(nombre, **kw):
    m = D.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items():
        b.inputs[k.replace('_', ' ')].default_value = v
    return m


def cromo(nombre='cromo', tinte=(.93, .93, .96), rug=.025, pelicula=0, ior=1.45):
    """pelicula: grosor en nm de la capa fina (irisación física, no un degradado)."""
    m = principled(nombre, Base_Color=(*tinte, 1), Metallic=1, Roughness=rug)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Thin Film Thickness'].default_value = pelicula
    b.inputs['Thin Film IOR'].default_value = ior
    return m


def irisado(nombre='irisado', base=330, amplitud=260, escala=.8, tinte=(.9, .88, 1), ior=1.7, rug=.05, tornasol=None):
    """El grosor de la película cambia por la pieza, como el aceite: los colores recorren los pliegues."""
    m = cromo(nombre, tinte, rug, base, ior)
    n, l = m.node_tree.nodes, m.node_tree.links
    tc, no, mr = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeMapRange')
    no.inputs['Scale'].default_value = escala
    no.inputs['Detail'].default_value = 1
    no.inputs['Distortion'].default_value = .6
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = .3, .7
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = base - amplitud / 2, base + amplitud / 2
    l.new(tc.outputs['Object'], no.inputs['Vector'])
    l.new(no.outputs[0], mr.inputs[0])
    l.new(mr.outputs[0], n['Principled BSDF'].inputs['Thin Film Thickness'])
    if tornasol:  # titanio anodizado: el tinte depende del ángulo de la superficie
        lw, cr = n.new('ShaderNodeLayerWeight'), n.new('ShaderNodeValToRGB')
        lw.inputs[0].default_value = .45
        e = cr.color_ramp.elements
        e[0].position, e[0].color = 0, (*tornasol[0], 1)
        e[1].position, e[1].color = 1, (*tornasol[-1], 1)
        for i, c in enumerate(tornasol[1:-1], 1):
            e.new(i / (len(tornasol) - 1)).color = (*c, 1)
        l.new(lw.outputs['Facing'], cr.inputs[0])
        l.new(cr.outputs[0], n['Principled BSDF'].inputs['Base Color'])
    return m


def pantalla(nombre, carpeta, inicio=1, desfase=0, fuerza=1.0, cuadros=None, paso=1, imagen=None):
    """Pantalla: secuencia real de la app como emisión, bajo un cristal que refleja el estudio."""
    m = principled(nombre, Base_Color=(0, 0, 0, 1), Roughness=.06, IOR=1.5)
    n, l = m.node_tree.nodes, m.node_tree.links
    t = n.new('ShaderNodeTexImage')
    carpeta = Path(carpeta)
    fs = sorted(carpeta.glob('*.jpg'))
    im = D.images.load(str(fs[0]))
    t.image = im
    t.extension = 'EXTEND'
    if len(fs) > 1:
        im.source = 'SEQUENCE'
        t.image_user.frame_duration = len(fs)
        t.image_user.frame_start = inicio
        t.image_user.frame_offset = desfase + int(fs[0].stem) - 1
        t.image_user.use_auto_refresh = True
    b = n['Principled BSDF']
    l.new(t.outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = fuerza
    return m


def cambia_pantalla(m, carpeta, cuadro):
    """En `cuadro` la pantalla pasa a otra captura, que empieza a correr ahí: la hoja nueva sube desde abajo, como en la app."""
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    vieja = b.inputs['Emission Color'].links[0].from_socket
    fs = sorted(Path(carpeta).glob('*.jpg'))
    t = n.new('ShaderNodeTexImage')
    t.image, t.extension = D.images.load(str(fs[0])), 'EXTEND'
    t.image.source = 'SEQUENCE'
    u = t.image_user
    u.frame_duration, u.frame_start, u.frame_offset, u.use_auto_refresh = len(fs), cuadro, int(fs[0].stem) - 1, True
    tc, mp, sep, men, mx, sube = (n.new(x) for x in ('ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeSeparateXYZ', 'ShaderNodeMath', 'ShaderNodeMix', 'ShaderNodeValue'))
    for c, v in ((1, 0.0), (cuadro, 0.0), (cuadro + 9, 1.02)):
        sube.outputs[0].default_value = v
        sube.outputs[0].keyframe_insert('default_value', frame=c)
    cb, uno = n.new('ShaderNodeCombineXYZ'), n.new('ShaderNodeMath')
    uno.operation = 'SUBTRACT'
    uno.inputs[0].default_value, uno.use_clamp = 1.0, True
    l.new(sube.outputs[0], uno.inputs[1])
    l.new(uno.outputs[0], cb.inputs['Y'])
    l.new(tc.outputs['UV'], mp.inputs['Vector'])
    l.new(cb.outputs[0], mp.inputs['Location'])
    l.new(mp.outputs[0], t.inputs[0])
    l.new(tc.outputs['UV'], sep.inputs[0])
    men.operation = 'LESS_THAN'
    l.new(sep.outputs['Y'], men.inputs[0])
    l.new(sube.outputs[0], men.inputs[1])
    mx.data_type = 'RGBA'
    l.new(men.outputs[0], mx.inputs['Factor'])
    l.new(vieja, mx.inputs[6])
    l.new(t.outputs[0], mx.inputs[7])
    l.new(mx.outputs[2], b.inputs['Emission Color'])
    return m


# ---------- líquido (Geometry Nodes con SDF) ----------
class Nodos:
    def __init__(self, nombre):
        self.g = D.node_groups.new(nombre, 'GeometryNodeTree')
        self.g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
        self.g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        self.ent, self.sal = self.g.nodes.new('NodeGroupInput'), self.g.nodes.new('NodeGroupOutput')

    def n(self, tipo, _props=None, **ent):
        x = self.g.nodes.new(tipo)
        for k, v in (_props or {}).items():
            setattr(x, k, v)
        for k, v in ent.items():
            s = x.inputs[int(k[1:])] if k[0] == 'i' and k[1:].isdigit() else x.inputs[k.replace('_', ' ')]
            if isinstance(v, bpy.types.NodeSocket):
                self.g.links.new(v, s)
            else:
                s.default_value = v
        return x

    def une(self, a, b):
        self.g.links.new(a, b)


def ruido_vector(N, pos, escala, w, detalle=0.0):
    r = N.n('ShaderNodeTexNoise', {'noise_dimensions': '4D'}, Vector=pos, W=w, Scale=escala, Detail=detalle)
    return N.n('ShaderNodeVectorMath', {'operation': 'SUBTRACT'}, i0=r.outputs['Color'], i1=(.5, .5, .5)).outputs[0]


def liquido(obj_fuentes, material, voxel=.02, fusion=.12, suavizado=2, ondula=0.0, onda_escala=1.5, nombre='liquido'):
    """Funde varias mallas en un solo cuerpo: SDF por pieza, unión, cierre (dilatar y contraer) y media.
    El cierre es lo que hace los cuellos entre gotas. Devuelve (objeto, nodo W del ruido, nodo fuerza)."""
    me = D.meshes.new(nombre)
    o = D.objects.new(nombre, me)
    C.scene.collection.objects.link(o)
    C.scene.render.use_motion_blur = False  # la topología cambia en cada cuadro: Cycles no puede desenfocarla y triplica el coste
    N = Nodos(nombre)
    junta = N.n('GeometryNodeJoinGeometry')
    for f in obj_fuentes:
        i = N.n('GeometryNodeObjectInfo', {'transform_space': 'RELATIVE'}, Object=f)
        r = N.n('GeometryNodeRealizeInstances', Geometry=i.outputs['Geometry'])
        N.une(r.outputs[0], junta.inputs[0])
        f.parent = o  # «Relative» cancela el movimiento de o; siendo hijas, lo siguen
        f.hide_render = True
        f.hide_viewport = False
    pos = N.n('GeometryNodeInputPosition')
    w = N.n('ShaderNodeValue')
    fu = N.n('ShaderNodeValue')
    fu.outputs[0].default_value = ondula
    v = ruido_vector(N, pos.outputs[0], onda_escala, w.outputs[0])
    esc = N.n('ShaderNodeVectorMath', {'operation': 'SCALE'}, i0=v)
    N.une(fu.outputs[0], esc.inputs['Scale'])
    sp = N.n('GeometryNodeSetPosition', Geometry=junta.outputs[0], Offset=esc.outputs[0])
    sdf = N.n('GeometryNodeMeshToSDFGrid', Mesh=sp.outputs[0], Voxel_Size=voxel, Band_Width=max(3, int(fusion / voxel) + 3))
    a = N.n('GeometryNodeSDFGridOffset', Grid=sdf.outputs[0], Distance=fusion)
    b = N.n('GeometryNodeSDFGridOffset', Grid=a.outputs[0], Distance=-fusion)
    s = N.n('GeometryNodeSDFGridMean', Grid=b.outputs[0], Iterations=suavizado)
    m = N.n('GeometryNodeGridToMesh', Grid=s.outputs[0], Threshold=0.0)  # de serie viene en 0,1 y la pieza desaparece
    sm = N.n('GeometryNodeSetShadeSmooth', i0=m.outputs[0])
    mt = N.n('GeometryNodeSetMaterial', Geometry=sm.outputs[0], Material=material)
    N.une(mt.outputs[0], N.sal.inputs[0])
    md = o.modifiers.new('liquido', 'NODES')
    md.node_group = N.g
    return o, w, fu


def bola(nombre, r, pos=(0, 0, 0), sub=5):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=pos)
    C.object.name = nombre
    return C.object


def letras(pal, ancho, grueso=.16, paso=1):
    """Palabra inflada como una gota: el grosor sigue la distancia al borde (perfil circular). Mira a -Y y queda centrada."""
    z = np.load(AQUI / 'letras' / f'{pal}.npz')
    d, mar = z['d'][::paso, ::paso] / paso, int(z['margen']) / paso
    px = ancho / (d.shape[1] - 2 * mar)
    tope = float(d.max())
    dentro = np.clip(d, 0, tope)
    h = grueso / px * np.sqrt(np.clip(dentro * (2 * tope - dentro), 0, None)) / tope
    ny = int(h.max()) + 5
    y = np.arange(-ny, ny + 1)[None, None, :]
    f = np.where(d[..., None] > 0, np.abs(y) - h[..., None], np.sqrt(y ** 2 + np.clip(-d, 0, None)[..., None] ** 2) + .001)
    g = openvdb.FloatGrid(20.0)
    g.copyFromArray(np.clip(f, -20, 20).astype('f4'))
    v, _, q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    v = np.stack([(v[:, 1] - d.shape[1] / 2) * px, (v[:, 2] - ny) * px, (d.shape[0] / 2 - v[:, 0]) * px], 1)
    m = D.meshes.new(pal)
    m.from_pydata(v.tolist(), [], q.tolist())
    o = D.objects.new(pal, m)
    C.scene.collection.objects.link(o)
    o['alto'] = (d.shape[0] - 2 * mar) * px
    return o


# ---------- teléfono ----------
def caja_redonda(ancho, alto, fondo, radio, bisel, nombre, seg=24):
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = C.object
    o.name = nombre
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx * (ancho / 2 - radio) + radio * math.cos(a), cy * (alto / 2 - radio) + radio * math.sin(a), 0))
    me = D.meshes.new(nombre)
    n = len(pts)
    vs = [(x, y, -fondo / 2) for x, y, _ in pts] + [(x, y, fondo / 2) for x, y, _ in pts]
    fs = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me.from_pydata(vs, [], fs)
    uv = me.uv_layers.new()
    for p in me.polygons:
        for li in p.loop_indices:
            x, y, _ = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (x / ancho + .5, y / alto + .5)
    o.data = me
    if bisel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bisel, 5, 'ANGLE', math.radians(50)
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def telefono(nombre, mat_pantalla, tinte=(.22, .21, .25), alto=2.0):
    """Alzado en XY local mirando a +Z. Proporción de la captura (390×844). Devuelve el vacío que lo mueve."""
    e = D.objects.new(nombre, None)
    C.scene.collection.objects.link(e)
    h, w = alto, alto * 390 / 844
    r = w * .145
    marco = caja_redonda(w + .062, h + .062, .15, r + .031, .028, nombre + '_marco')
    marco.data.materials.append(principled(nombre + '_ti', Base_Color=(*tinte, 1), Metallic=1, Roughness=.24, Anisotropic=.5))
    negro = caja_redonda(w + .026, h + .026, .01, r + .013, .003, nombre + '_borde')
    negro.location.z = .0745
    negro.data.materials.append(principled(nombre + '_negro', Base_Color=(.002, .002, .003, 1), Roughness=.05, IOR=1.5))
    pan = caja_redonda(w, h, .002, r, 0, nombre + '_pantalla')
    pan.location.z = .0815
    pan.data.materials.append(mat_pantalla)
    tras = caja_redonda(w + .03, h + .03, .01, r + .015, .003, nombre + '_tras')
    tras.location.z = -.076
    tras.data.materials.append(principled(nombre + '_vidrio', Base_Color=(.012, .008, .025, 1), Roughness=.18, Coat_Weight=1))
    piezas = [marco, negro, pan, tras]
    for lado, y, l in ((1, .33, .3), (-1, .45, .14), (-1, .22, .2), (-1, -.03 + .03, .0)):
        if not l:
            continue
        b = caja_redonda(.022, l * alto / 2, .045, .01, .004, nombre + '_boton', 6)
        b.location = (lado * (w / 2 + .036), y * alto / 2, 0)
        b.data.materials.append(marco.data.materials[0])
        piezas.append(b)
    for p in piezas:
        p.parent = e
    return e


# ---------- cámara ----------
def camara(lente=65, fstop=0):
    c = D.cameras.new('cam')
    o = D.objects.new('cam', c)
    C.scene.collection.objects.link(o)
    C.scene.camera = o
    c.lens = lente
    c.sensor_fit = 'VERTICAL'
    c.sensor_height = 36
    foco = D.objects.new('foco', None)
    mira = D.objects.new('mira', None)
    for x in (foco, mira):
        C.scene.collection.objects.link(x)
    k = o.constraints.new('TRACK_TO')
    k.target, k.track_axis, k.up_axis = mira, 'TRACK_NEGATIVE_Z', 'UP_Y'
    if fstop:
        c.dof.use_dof = True
        c.dof.focus_object = foco
        c.dof.aperture_fstop = fstop
        c.dof.aperture_blades = 0
    return o, mira, foco


def lleva(o, claves):
    """claves: [(cuadro, (x, y, z))]"""
    for i in range(3):
        curva(o, 'location', [(c, p[i]) for c, p in claves], i)


def gira(o, claves):
    for i in range(3):
        curva(o, 'rotation_euler', [(c, math.radians(p[i])) for c, p in claves], i)
