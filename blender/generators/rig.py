"""Squelette, poids et animations (idle, walk, run) pour les personnages debout générés par people.py."""
import math
import bpy
from mathutils import Vector, Quaternion

FPS = 30
CLIPS = {'idle': 60, 'walk': 32, 'run': 20}


def bone_table(J):
    """name -> (head, tail, parent, rayon d'influence)"""
    V = Vector
    mid = J['pelvis'].lerp(J['neck'], 0.45)
    t = {'hips': (J['pelvis'], mid, None, 0.15), 'spine': (mid, J['neck'], 'hips', 0.15),
         'head': (J['neck'], J['head'] + V((0, 0, 0.12)), 'spine', 0.10)}
    for s in 'LR':
        hand = J['wr'+s] + (J['wr'+s] - J['el'+s]).normalized() * 0.18
        toe = J['ankle'+s] + V((0, 0.16, -0.06))
        t['upper_arm.'+s] = (J['sh'+s], J['el'+s], 'spine', 0.055)
        t['forearm.'+s] = (J['el'+s], hand, 'upper_arm.'+s, 0.045)
        t['thigh.'+s] = (J['hip'+s], J['knee'+s], 'hips', 0.085)
        t['shin.'+s] = (J['knee'+s], J['ankle'+s], 'thigh.'+s, 0.062)
        t['foot.'+s] = (J['ankle'+s], toe, 'shin.'+s, 0.055)
    return t


def make_armature(name, J, coll):
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    coll.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    table = bone_table(J)
    for bone, (head, tail, parent, _) in table.items():
        eb = arm.edit_bones.new(bone)
        eb.head, eb.tail = head, tail
        if parent:
            eb.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def _segment_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


def _islands(mesh):
    """Pièces d'un seul tenant (bras, pantalon, chaussure, robe...)."""
    parent = list(range(len(mesh.vertices)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for e in mesh.edges:
        a, b = find(e.vertices[0]), find(e.vertices[1])
        if a != b:
            parent[a] = b
    groups = {}
    for i in range(len(mesh.vertices)):
        groups.setdefault(find(i), []).append(i)
    return list(groups.values())


# tenue -> (amplitude des jambes, amplitude des bras, part de la jambe suivie par le tissu)
OUTFITS = {'kaba': (0.5, 0.8, 0.7), 'dress': (0.55, 0.9, 0.7), 'pagne': (0.6, 0.9, 0.7),
           'office_f': (0.65, 0.9, 0.7), 'boubou': (0.6, 0.35, 0.65)}


def style(look):
    name = look['outfit'] + ('_f' if look['outfit'] == 'office' and look['female'] else '')
    return OUTFITS.get(name, (1.0, 1.0, 0.0))


def skin(body, armature, J, follow=0.0):
    """Poids calculés pièce par pièce à partir des distances aux os."""
    mesh, table = body.data, bone_table(J)
    bare = set()
    for poly in mesh.polygons:
        if 'skin' in mesh.materials[poly.material_index].name:
            bare.update(poly.vertices)
    groups = {n: body.vertex_groups.new(name=n) for n in table}
    cx, neck_z, hip_z, knee_z = J['pelvis'].x, J['neck'].z, J['hipL'].z, J['kneeL'].z

    def dist(p, n):
        return _segment_distance(p, table[n][0], table[n][1])

    def arm_distance(p, side):
        return min(dist(p, 'upper_arm.' + side), dist(p, 'forearm.' + side))

    for island in _islands(mesh):
        points = [mesh.vertices[i].co for i in island]
        shoe = max(p.z for p in points) < J['ankleL'].z + 0.09 \
            and max(p.x for p in points) - min(p.x for p in points) < 0.20     # un ourlet, lui, est large
        # une pièce presque entièrement collée aux os du bras est un bras ou une manche
        sleeve = sum(1 for p in points if min(arm_distance(p, 'L'), arm_distance(p, 'R')) < 0.095) > 0.85 * len(points)
        for i in island:
            p = mesh.vertices[i].co
            arm_side = min('LR', key=lambda s: arm_distance(p, s))
            if sleeve:
                is_arm = True
            elif i in bare:
                is_arm = arm_distance(p, arm_side) < 0.08 and abs(p.x - cx) > 0.14 and p.z > J['wr' + arm_side].z - 0.22
            else:   # tissu fondu avec le buste : seule la manche haute suit le bras
                is_arm = arm_distance(p, arm_side) < 0.075 and abs(p.x - cx) > 0.15 and p.z > J['el' + arm_side].z
                if follow and arm_side and abs(p.x - cx) > 0.23 and p.z > J['wr' + arm_side].z - 0.05:
                    is_arm = True
            side = min('LR', key=lambda s: min(dist(p, f'{part}.{s}') for part in ('thigh', 'shin', 'foot')))
            if is_arm:
                allowed = ['upper_arm.' + arm_side, 'forearm.' + arm_side]
                if p.z > J['sh' + arm_side].z - 0.08:
                    allowed.append('spine')
            elif p.z > neck_z + 0.02:
                allowed = ['head']
            elif p.z > neck_z - 0.04:
                allowed = ['head', 'spine']
            elif p.z < hip_z + 0.05:
                allowed = ['hips', 'thigh.' + side, 'shin.' + side]
                if p.z <= knee_z:
                    allowed.append('foot.' + side)
            else:
                allowed = ['hips', 'spine']
            d = {n: dist(p, n) / table[n][3] for n in allowed}
            low = min(d.values())
            w = {n: math.exp(-5.0 * (d[n] - low)) for n in allowed}
            if 'hips' in w and p.z < hip_z - 0.08:
                w['hips'] *= max(0.0, 1.0 - (hip_z - 0.08 - p.z) / 0.08)
            if follow and not is_arm and not shoe and i not in bare and p.z < hip_z + 0.02:
                mix = max(-1.0, min(1.0, (p.x - cx) / 0.16))
                legs = follow * min(1.0, (hip_z + 0.02 - p.z) / 0.5)   # plus on descend, plus le tissu suit les jambes
                w = {'hips': 1.0 - legs, 'thigh.L': legs * (1 - mix) / 2, 'thigh.R': legs * (1 + mix) / 2}
            best = sorted(w.items(), key=lambda kv: -kv[1])[:4]
            total = sum(x for _, x in best) or 1.0
            for n, x in best:
                if x / total > 0.01:
                    groups[n].add([i], x / total, 'REPLACE')
    body.parent = armature
    body.modifiers.new('Armature', 'ARMATURE').object = armature


def _angles(clip, p, side):
    """Angles en degrés autour de l'axe gauche-droite ; positif = vers l'avant."""
    q = p if side == 'L' else p + math.pi
    if clip == 'idle':
        breathe = math.sin(p)
        return {'upper_arm': 1.0 * breathe, 'forearm': 4 + breathe, 'thigh': 0, 'shin': 0, 'foot': 0}
    swing, knee, arm, elbow, lift = (26, 52, 18, 10, 8) if clip == 'walk' else (40, 95, 34, 65, 12)
    thigh = swing * math.sin(q) + (6 if clip == 'run' else 0)
    shin = -(lift + knee * max(0.0, math.cos(q)) ** 1.5)
    return {'thigh': thigh, 'shin': shin, 'foot': -(thigh + shin) * 0.65,
            'upper_arm': -arm * math.sin(q), 'forearm': elbow + 12 * max(0.0, -math.sin(q))}


def animate(armature, legs=1.0, arms=1.0):
    """Une piste NLA par clip : l'export glTF en fait une animation chacune."""
    armature.animation_data_create()
    for pb in armature.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    rest = {pb.name: pb.bone.matrix_local.to_quaternion() for pb in armature.pose.bones}

    def turn(name, degrees, frame):
        pb = armature.pose.bones[name]
        world = Quaternion((1, 0, 0), math.radians(degrees))
        pb.rotation_quaternion = rest[name].inverted() @ world @ rest[name]
        pb.keyframe_insert('rotation_quaternion', frame=frame)

    for clip, length in CLIPS.items():
        action = bpy.data.actions.new(f'{armature.name}_{clip}')
        armature.animation_data.action = action
        for f in range(length + 1):
            p = 2 * math.pi * f / length
            for side in 'LR':
                for part, a in _angles(clip, p, side).items():
                    turn(f'{part}.{side}', a * (arms if 'arm' in part else legs * (0.7 if clip == 'run' and legs < 1 else 1)), f + 1)
            turn('spine', {'idle': 0.8 * math.sin(p), 'walk': -3, 'run': -11}[clip], f + 1)
            turn('head', {'idle': 0, 'walk': 2, 'run': 8}[clip], f + 1)
            hips = armature.pose.bones['hips']
            bob = {'idle': 0.0, 'walk': 0.028, 'run': 0.06}[clip] * (abs(math.cos(p)) - 0.7)
            hips.location = rest['hips'].inverted() @ Vector((0, 0, bob))
            hips.keyframe_insert('location', frame=f + 1)
        track = armature.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 1, action)
        track.mute = True
        armature.animation_data.action = None
    for pb in armature.pose.bones:
        pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
