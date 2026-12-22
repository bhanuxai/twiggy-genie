"""Clay-style 3D characters for Twiggy Genie. Run: python people.py OUTDIR (needs bpy)."""
import bpy, sys, math
from mathutils import Vector

OUT = sys.argv[-1]

def rgb(h):
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

mats = {}
def mat(h, rough=.55):
    if (h, rough) not in mats:
        m = bpy.data.materials.new(h); m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = rgb(h); b.inputs["Roughness"].default_value = rough
        mats[(h, rough)] = m
    return mats[(h, rough)]

def finish(o, color, rough=.55):
    o.data.materials.append(mat(color, rough))
    for p in o.data.polygons: p.use_smooth = True
    return o

def ball(p, r, color, scale=(1, 1, 1), rough=.55):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=p)
    o = bpy.context.object; o.scale = scale
    return finish(o, color, rough)

def cone(a, b, r1, r2, color, caps=True):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    finish(o, color)
    o.data.polygons.foreach_set("use_smooth", [len(p.vertices) == 4 for p in o.data.polygons])
    if caps: ball(a, r1, color); ball(b, r2, color)
    return o

def limb(points, r, color):
    for a, b in zip(points, points[1:]): cone(a, b, r, r, color)

def box(p, size, color, bevel=.12):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 6
    return finish(o, color, .4)

def ring(p, R, r, color, rot=(0, 0, 0), rough=.45):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=p, rotation=rot, major_segments=48, minor_segments=16)
    return finish(bpy.context.object, color, rough)

def head(c, skin, hair, style="short"):
    x, y, z = c
    ball(c, .62, skin)
    for s in (-1, 1):
        ball((x + s*.22, y - .565, z + .05), .075, "2b1d16", (1, .6, 1.25), .2)
        ball((x + s*.2, y - .615, z + .1), .022, "ffffff", rough=.2)
        ball((x + s*.36, y - .47, z - .13), .085, "f4978e", (1, .35, .65))
        ball((x + s*.62, y, z - .02), .13, skin, (.6, 1, 1))
    ball((x, y - .625, z - .08), .06, skin)
    pts = [(x + .17*math.sin(a), y - .585 - .018*math.cos(a), z - .17 - .1*math.cos(a)) for a in [i*.2 for i in range(-4, 5)]]
    limb(pts, .022, "7a2e24")
    if style != "none":
        ball((x, y + .1, z + .16), .64, hair, (1.03, 1, .95))
        for i, dx in enumerate((-.32, -.1, .13, .34)):
            ball((x + dx, y - .39, z + .47 - abs(dx)*.2), .17, hair, (1.2, .8, .75))
    if style == "bun": ball((x, y + .25, z + .82), .26, hair)

def torso(z, color, w=.52, h=1.0):
    cone((0, 0, z), (0, 0, z + h), w, w*.66, color)

def legs(color, shoe, z=1.05):
    for s in (-1, 1):
        cone((s*.24, 0, z), (s*.27, 0, .2), .2, .17, color)
        ball((s*.28, -.12, .13), .22, shoe, (1, 1.45, .65))

def chef():
    skin = "e8b08a"
    legs("3d4a5c", "4a3328"); torso(1.0, "ffffff", .56, 1.05)
    ring((0, 0, 2.08), .3, .09, "f4511e")
    for z in (1.3, 1.6, 1.85): ball((0, -.53 + (z - 1.3)*.17, z), .055, "f4511e")
    head((0, 0, 2.7), skin, "4a2f22")
    cone((0, .05, 3.2), (0, .05, 3.55), .42, .46, "fdfdfd", False)
    for dx, dz, r in ((-.3, 3.68, .34), (.3, 3.68, .34), (0, 3.82, .42)): ball((dx, .05, dz), r, "ffffff")
    limb([(-.42, 0, 1.95), (-.85, -.1, 1.5), (-.6, -.45, 1.25)], .14, "ffffff"); ball((-.55, -.5, 1.24), .17, skin)
    limb([(.42, 0, 1.95), (.95, -.15, 1.65), (1.05, -.35, 2.15)], .14, "ffffff"); ball((1.06, -.37, 2.27), .17, skin)
    ball((1.06, -.4, 2.45), .55, "c9d2da", (1, 1, .12), .2)
    ball((1.06, -.4, 2.52), .4, "dfe6ec", (1, 1, .75), .15); ball((1.06, -.4, 2.86), .08, "f4a21e")

def rider():
    skin = "c98d65"; red = "f4511e"
    for x in (-1.25, 1.25):
        ring((x, 0, .45), .36, .14, "33343a", (math.pi/2, 0, 0)); ball((x, 0, .45), .16, "cfd6dd", rough=.25)
    box((0, 0, .62), (2.0, .55, .24), red); box((.62, 0, .98), (1.0, .6, .55), red, .24); box((.55, 0, 1.32), (.85, .48, .16), "3a2a24", .07)
    cone((-1.25, 0, .5), (-.92, 0, 1.75), .09, .09, "cfd6dd"); box((-.98, 0, 1.2), (.3, .62, 1.0), red, .14)
    limb([(-.92, -.45, 1.82), (-.92, .45, 1.82)], .055, "33343a"); ball((-1.08, 0, 1.62), .14, "ffe08a", rough=.2)
    for s in (-.3, .3):
        limb([(.45, s, 1.45), (-.25, s*1.15, 1.35), (-.45, s*1.15, .78)], .17, "3d4a5c"); ball((-.52, s*1.15, .72), .2, "4a3328", (1.3, 1, .7))
    cone((.45, 0, 1.45), (.18, 0, 2.3), .42, .32, "2f9e77")
    for s in (-1, 1): limb([(.2, s*.34, 2.2), (-.4, s*.5, 1.85), (-.85, s*.4, 1.84)], .12, "2f9e77"); ball((-.9, s*.4, 1.84), .13, skin)
    head((0, -.02, 2.92), skin, "2b1d16", "none")
    ball((0, .09, 3.2), .68, red, (1.02, 1, .82), .25); ball((0, -.5, 3.38), .28, "ffffff", (1.6, .5, .4))
    box((1.45, 0, 1.75), (.85, .8, .85), "ffb300", .12); box((1.45, -.41, 1.75), (.45, .03, .12), "ffffff", .015)

def diner():
    skin = "f0bd98"
    legs("4263eb", "ffffff"); torso(1.0, "ffd43b", .52, 1.0)
    head((0, 0, 2.65), skin, "5a3220", "bun")
    for s in (-1, 1):
        limb([(s*.4, 0, 1.9), (s*.72, -.22, 1.45), (s*.34, -.62, 1.42)], .13, "ffd43b"); ball((s*.32, -.66, 1.42), .15, skin)
    ball((0, -.72, 1.56), .42, "f4511e", (1, 1, .55), .3); ring((0, -.72, 1.6), .4, .045, "ffffff")
    for i in range(14):
        a = i*2.4; r = .28*math.sqrt(i/14)
        ball((r*math.cos(a), -.72 + r*math.sin(a), 1.72 + .08*(1 - i/14)), .11, ["ffb300", "ff8f00", "66a80f", "fff3bf"][i % 4])

def genie():
    skin = "7cc4f5"
    pts = [(.55, .1, .2), (.05, 0, .35), (-.15, 0, .7), (.02, 0, 1.05), (0, 0, 1.35)]
    for i, (a, b) in enumerate(zip(pts, pts[1:])): cone(a, b, [.05, .12, .22, .34][i], [.12, .22, .34, .46][i], skin)
    torso(1.35, skin, .46, .75); ring((0, 0, 1.36), .42, .12, "f4511e")
    head((0, 0, 2.7), skin, "2b1d16", "none")
    ball((0, .08, 3.22), .52, "ff8f00", (1.12, 1.05, .7)); ring((0, .03, 3.12), .53, .12, "f4511e"); ball((0, -.52, 3.22), .11, "2f9e77", rough=.15)
    cone((0, .05, 3.5), (.12, .05, 3.95), .13, .02, "ffd43b")
    for s in (-1, 1): ring((s*.46, -.02, 1.92), .0001, .001, skin)
    limb([(-.36, 0, 1.95), (-.8, -.2, 1.6), (-.3, -.5, 1.55)], .13, skin)
    limb([(.36, 0, 1.95), (.9, -.15, 1.85), (1.02, -.3, 2.45)], .13, skin); ball((1.03, -.32, 2.55), .18, skin)
    for p, r in (((1.45, -.2, 3.1), .1), ((-1.15, -.2, 2.35), .08), ((.95, -.2, 3.55), .06)): ball(p, r, "ffd43b", rough=.2)

def render(name, build):
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); build()
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 640
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs["Color"].default_value = (1, .95, .92, 1); bg.inputs["Strength"].default_value = .55
    for loc, power, size in (((-4, -5, 6), 420, 3), ((5, -2, 3), 130, 4), ((1, 4, 5), 220, 2)):
        l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.size = size
        o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 2)) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ Vector(c) for o in sc.objects if o.type == "MESH" for c in o.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)]); hi = Vector([max(c[i] for c in corners) for i in range(3)])
    mid = (lo + hi) / 2
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 1.14
    c = bpy.data.objects.new("c", cam); sc.collection.objects.link(c); sc.camera = c
    d = Vector((.22, -1, .18)).normalized(); c.location = mid + d * 12
    c.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True)

for n, f in (("chef", chef), ("rider", rider), ("diner", diner), ("genie", genie)): render(n, f)
