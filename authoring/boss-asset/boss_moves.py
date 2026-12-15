"""Editable Phase 5 boss motions, with stationary root and grounded foot poses."""
import math
import bpy
from mathutils import Euler, Matrix, Vector

FPS = 30
# Rotation triples are authoring-space degrees: X pitch, Y bank, Z yaw.
def p(body=None, arms=None, lean=(0, 0, 0), feet=None, yaw=0):
    return (body or {}, arms or {}, lean, feet or {}, yaw)

NEUTRAL = p()
BREATH = p({"Chest": (-2, 0, 0), "Head": (2, 0, 0)},
           {"Shoulder.L": (-1, -3, 0), "Shoulder.R": (-1, 3, 0)}, (0, 0, -.04))
GUARD = p({"Chest": (8, 0, 0), "Head": (-9, 0, 0)},
          {"Shoulder.L": (-14,-6,-8), "UpperArm.L": (-61,-12,-13), "Forearm.L": (-57,0,8),
           "Shoulder.R": (-14,6,8), "UpperArm.R": (-61,12,13), "Forearm.R": (-57,0,-8)}, (0, .02, -.24))
OVER = p({"Chest": (27, 3, 0), "Head": (12, -8, 8)},
         {"UpperArm.L": (13,-10,0), "UpperArm.R": (15,12,0),
          "Forearm.L": (-12,0,0), "Forearm.R": (-14,0,0)}, (0,.025,-.35))

def stride(a, b, rise_l, rise_r, pitch, bank, crouch):
    return p({"Chest": (pitch, bank, -5*bank), "Head": (-.68*pitch,-.8*bank,3*bank)},
             {"Shoulder.L": (5*bank,-5,0), "Shoulder.R": (-5*bank,5,0),
              "UpperArm.L": (22*a,-4,0), "UpperArm.R": (22*b,4,0),
              "Forearm.L": (-13,0,0), "Forearm.R": (-13,0,0)}, (bank*.026, .03, crouch),
             {"L": (0,a,rise_l), "R": (0,b,rise_r)})

WALK_CONTACT = stride(-.34,.34,0,0,5,-2,-.11)
WALK = [(0,WALK_CONTACT), (5,stride(-.18,.30,0,0,7,-4,-.20)),
        (9,stride(0,.10,0,.20,2,-1,-.11)), (13,stride(.22,-.16,0,.21,4,1,-.13)),
        (18,stride(.34,-.34,0,0,5,2,-.11)), (23,stride(.30,-.18,0,0,7,4,-.20)),
        (27,stride(.10,0,.20,0,2,1,-.11)), (31,stride(-.16,.22,.21,0,4,-1,-.13)), (36,WALK_CONTACT)]
PUNCH_DRAW = p({"Chest": (-10,-4,-34), "Head": (8,3,26)},
               {"Shoulder.R": (20,12,-5), "UpperArm.R": (35,34,-20), "Forearm.R": (-92,5,0),
                "UpperArm.L": (-14,-24,12), "Forearm.L": (-28,0,0)}, (-.10,.06,-.24),
               {"R":(0,.12,0)})
PUNCH_HIT = p({"Chest": (15,7,24), "Head": (-11,-7,-24)},
              {"Shoulder.R": (-24,7,12), "UpperArm.R": (-78,6,-18), "Forearm.R": (-8,0,0),
               "UpperArm.L": (18,-16,0), "Forearm.L": (-52,0,0)}, (.12,-.17,-.17),
              {"R":(0,-.31,0)})
PUNCH_SETTLE = p({"Chest": (9,4,14), "Head": (-6,-4,-13)},
                 {"UpperArm.R": (-36,20,5), "Forearm.R": (-32,0,0),
                  "UpperArm.L": (10,-12,0)}, (.06,-.09,-.12), {"R":(0,-.13,0)})
SPIN_DRAW = p({"Chest": (7,-3,-24), "Head": (-5,3,20)},
              {"UpperArm.L": (-22,-34,12), "Forearm.L": (-62,0,0),
               "UpperArm.R": (-2,40,-8), "Forearm.R": (-57,0,0)}, (.03,0,-.26), yaw=-38)
def spread(yaw, lean=0, low=-.19, wide=67):
    return p({"Chest": (8,lean,0), "Head": (-8,-lean,0)},
             {"Shoulder.L": (0,-8,0), "Shoulder.R": (0,8,0),
              "UpperArm.L": (-8,-wide,0), "UpperArm.R": (-8,wide,0),
              "Forearm.L": (-10,-5,0), "Forearm.R": (-10,5,0)}, (0,0,low), yaw=yaw)

SLAM_HIGH = p({"Chest": (-14,0,0), "Head": (10,0,0)},
              {"Shoulder.L": (-17,-15,-4), "Shoulder.R": (-17,15,4),
               "UpperArm.L": (-130,-10,0), "UpperArm.R": (-130,10,0),
               "Forearm.L": (-23,0,0), "Forearm.R": (-23,0,0)}, (0,.08,-.06))
SLAM_DOWN = p({"Chest": (43,0,0), "Head": (-24,0,0)},
              {"Shoulder.L": (-6,2,0), "Shoulder.R": (-6,-2,0),
               "UpperArm.L": (-31,-3,0), "UpperArm.R": (-31,3,0),
               "Forearm.L": (1,0,0), "Forearm.R": (1,0,0)}, (0,-.27,-.565),
              {"L":(-.06,-.02,0),"R":(.06,-.02,0)})
SLAM_BOUNCE = p({"Chest": (35,0,0), "Head": (-20,0,0)},
                {"UpperArm.L": (-31,-6,0), "UpperArm.R": (-33,6,0),
                 "Forearm.L": (-7,0,0), "Forearm.R": (-7,0,0)}, (0,-.16,-.69))
CHARGE_LOW = p({"Chest": (27,0,0), "Head": (-16,0,0)},
               {"Shoulder.L": (-4,-7,0), "Shoulder.R": (-4,7,0),
                "UpperArm.L": (-31,-5,-3), "UpperArm.R": (-31,5,3),
                "Forearm.L": (-64,0,0), "Forearm.R": (-64,0,0)}, (0,.08,-.32))
def driving(yaw, l, r, up_l, up_r):
    return p({"Chest": (27,0,yaw), "Head": (-14,0,-yaw*.7)},
             {"UpperArm.L": (-44,-8,-6), "UpperArm.R": (-44,8,6),
              "Forearm.L": (-51,0,0), "Forearm.R": (-51,0,0)}, (0,-.09,-.30),
             {"L": (0,l,up_l), "R": (0,r,up_r)})

HIT = p({"Chest": (-12,8,-8), "Head": (-8,6,5)}, {"UpperArm.L": (-13,-20,0),
        "UpperArm.R": (6,26,0), "Forearm.L": (-28,0,0), "Forearm.R": (-14,0,0)}, (-.04,.13,-.09))
STAGGER = p({"Chest": (-18,-12,18), "Head": (-16,5,-12)}, {"UpperArm.L": (-9,-41,0),
            "UpperArm.R": (22,38,0), "Forearm.L": (-38,0,0), "Forearm.R": (-28,0,0)}, (.18,.14,-.29),
            {"L":(-.06,0,0),"R":(.08,.32,0)})
STAGGER_ROCK = p({"Chest": (22,7,-12), "Head": (3,-7,8)},
                 {"UpperArm.L": (-40,-14,0), "UpperArm.R": (18,20,0),
                  "Forearm.L": (-36,0,0), "Forearm.R": (-18,0,0)}, (-.11,.03,-.41),
                 {"L":(-.03,-.08,0),"R":(.10,.19,0)})
ENRAGE_RISE = p({"Chest": (-20,0,0), "Head": (-10,0,0)},
                {"Shoulder.L": (-9,-14,0), "Shoulder.R": (-9,14,0),
                 "UpperArm.L": (-70,-35,0), "UpperArm.R": (-70,35,0),
                 "Forearm.L": (-88,0,0), "Forearm.R": (-88,0,0)}, (0,.08,-.11))
ENRAGE_WIDE = p({"Chest": (-14,0,0), "Head": (-23,0,0)},
                {"Shoulder.L": (0,-14,0), "Shoulder.R": (0,14,0),
                 "UpperArm.L": (-30,-61,0), "UpperArm.R": (-30,61,0),
                 "Forearm.L": (-27,0,0), "Forearm.R": (-27,0,0)}, (0,.04,-.14))
KNEEL = p({"Chest": (33,-3,3), "Head": (17,13,-10)},
          {"UpperArm.L": (-46,-7,0), "UpperArm.R": (-65,3,0),
           "Forearm.L": (-12,0,0), "Forearm.R": (-18,0,0)}, (-.14,.05,-.66), {"R":(.15,.25,0)})
COLLAPSED = p({"Chest": (50,-3,-7), "Head": (21,8,-4)},
              {"Shoulder.L": (-8,-1,0), "Shoulder.R": (-10,7,0),
               "UpperArm.L": (-46,-7,0), "UpperArm.R": (-65,3,0),
               "Forearm.L": (-12,0,0), "Forearm.R": (-18,0,0)}, (-.18,.08,-.64),
              {"L":(-.1,-.22,0),"R":(.14,.34,0)})

# Offsets are zero-based; Blender source frame = offset + 1.
CLIPS = {
    "Idle": (True, [(0,NEUTRAL),(14,BREATH),(30,NEUTRAL),(45,BREATH),(60,NEUTRAL)]),
    "Walk": (True, WALK),
    "Punch": (False, [(0,NEUTRAL),(4,CHARGE_LOW),(12,PUNCH_DRAW),(13,PUNCH_DRAW),(16,PUNCH_HIT),
                      (18,PUNCH_HIT),(24,PUNCH_SETTLE),(36,NEUTRAL)]),
    "SpinAttack": (False, [(0,NEUTRAL),(11,SPIN_DRAW),(13,SPIN_DRAW),
                           (17,spread(40,-4)),(22,spread(144,-3)),(27,spread(253,3)),(33,spread(344,4)),
                           (37,spread(372,1,-.15,31)),(45,p(yaw=360))]),
    "GroundSlam": (False, [(0,NEUTRAL),(6,CHARGE_LOW),(20,SLAM_HIGH),(24,SLAM_HIGH),
                           (28,SLAM_DOWN),(29,SLAM_DOWN),(34,SLAM_BOUNCE),(44,PUNCH_SETTLE),(54,NEUTRAL)]),
    "Charge": (False, [(0,NEUTRAL),(7,CHARGE_LOW),(12,CHARGE_LOW),
                       (15,driving(-7,-.30,.28,0,.20)),(19,driving(3,.16,-.34,.16,0)),
                       (24,driving(5,.28,-.16,0,0)),(27,driving(-4,-.24,.21,0,.19)),
                       (31,CHARGE_LOW),(36,NEUTRAL)]),
    "Guard": (True, [(0,GUARD),(15,p({"Chest":(10,0,0),"Head":(-11,0,0)}, GUARD[1], (0,.02,-.28))),(30,GUARD)]),
    "Hit": (False, [(0,NEUTRAL),(2,HIT),(5,HIT),(9,NEUTRAL)]),
    "Stagger": (False, [(0,NEUTRAL),(7,STAGGER),(12,STAGGER),(20,STAGGER_ROCK),(29,OVER),
                        (37,CHARGE_LOW),(45,NEUTRAL)]),
    "Overheat": (True, [(0,OVER),(12,p({"Chest":(31,5,-2),"Head":(9,-4,11)},OVER[1],(.03,.03,-.41))),
                        (29,OVER),(44,p({"Chest":(25,-5,2),"Head":(16,3,-5)},OVER[1],(-.03,.04,-.32))),
                        (60,OVER)]),
    "Enrage": (False, [(0,NEUTRAL),(9,OVER),(22,ENRAGE_RISE),(27,ENRAGE_WIDE),
                       (37,ENRAGE_WIDE),(46,ENRAGE_RISE),(60,NEUTRAL)]),
    "Defeat": (False, [(0,NEUTRAL),(5,STAGGER),(10,STAGGER),(24,KNEEL),
                       (38,COLLAPSED),(43,KNEEL),(51,COLLAPSED),(60,COLLAPSED)]),
}

# Active impact windows are recommendations for future gameplay, not exported triggers.
HITS = {
    "Punch": (15,18), "SpinAttack": (14,33), "GroundSlam": (28,28), "Charge": (14,27),
}

def rot(angles):
    return Euler(tuple(math.radians(a) for a in angles), "XYZ").to_matrix()

def clamp(x,a,b):
    return max(a,min(b,x))

def blend_pose(a,b,u):
    # Pose-to-pose easing: zero velocity at authored contacts except spinning
    # yaw, which stays continuous through the active attack.
    smooth=u*u*(3-2*u)
    xyz=lambda x,y,v:tuple(j+(k-j)*v for j,k in zip(x,y))
    z=(0,0,0)
    maps=lambda j,k:{n:xyz(j.get(n,z),k.get(n,z),smooth) for n in j.keys()|k.keys()}
    feet=maps(a[3],b[3])
    swinging_a=next((side for side,t in a[3].items() if t[2]>0),None)
    swinging_b=next((side for side,t in b[3].items() if t[2]>0),None)
    if swinging_a and swinging_b and swinging_a!=swinging_b:
        # The outgoing leg plants before the opposite leg lifts.
        for side,src,amount in ((swinging_a,a,max(0,1-2*u)),(swinging_b,b,max(0,2*u-1))):
            feet[side]=(*feet[side][:2],src[3][side][2]*amount*amount*(3-2*amount))
    return (maps(a[0],b[0]),maps(a[1],b[1]),xyz(a[2],b[2],smooth),
            feet,a[4]+(b[4]-a[4])*u)

def evaluate(rig, pose, frame, previous):
    body,arms,lean,feet,yaw=pose
    # Matrices in armature-object space; root has zero translation.
    bases,mats={},{}
    for pb in rig.pose.bones:
        name=pb.name
        authored="Chest" if name=="Torso" else name
        r=pb.bone.matrix_local.to_3x3()
        angles=(0,0,yaw) if name=="Root" else body.get(authored,arms.get(authored,(0,0,0)))
        basis=(r.transposed() @ rot(angles) @ r).to_4x4()
        if name=="Pelvis":
            basis.translation=r.transposed() @ Vector(lean)
        bases[name]=basis
        parent=pb.parent
        mats[name]=(mats[parent.name] @ parent.bone.matrix_local.inverted() if parent else Matrix.Identity(4)) @ pb.bone.matrix_local @ basis

    for side in ("L","R"):
        femur,shin,foot=(rig.pose.bones[name+"."+side] for name in ("Thigh","Shin","Foot"))
        f0,s0,a0=(b.bone.matrix_local.translation.copy() for b in (femur,shin,foot))
        root=mats["Root"] @ rig.pose.bones["Root"].bone.matrix_local.inverted()
        h=mats[femur.name].translation.copy()
        ankle=root @ (a0 + Vector(feet.get(side,(0,0,0))))
        v=ankle-h
        length=v.length
        a,b=(s0-f0).length,(a0-s0).length
        axis=v.normalized()
        d=clamp(length,abs(a-b)+.002,a+b-.001)
        ankle=h+d*axis
        forward=root.to_3x3() @ Vector((0,-1,0))
        ortho=(forward-axis*forward.dot(axis)).normalized()
        q=(a*a-b*b+d*d)/(2*d)
        knee=h+axis*q+ortho*math.sqrt(max(0,a*a-q*q))
        for bone,position,tail,rest_dir in ((femur,h,knee,s0-f0),(shin,knee,ankle,a0-s0),(foot,ankle,None,None)):
            r=root.to_3x3() @ bone.bone.matrix_local.to_3x3()
            if tail is not None:
                r=(root.to_3x3() @ rest_dir).rotation_difference(tail-position).to_matrix() @ r
            world=r.to_4x4()
            world.translation=position
            parent=mats[bone.parent.name]
            bases[bone.name]=(parent @ bone.parent.bone.matrix_local.inverted() @ bone.bone.matrix_local).inverted() @ world
            mats[bone.name]=world

    for pb in rig.pose.bones:
        name=pb.name
        loc,q,scale=bases[name].decompose()
        if name=="Root":
            # Root local axes for bones pointing +Z with zero roll:
            # local Y == object +Z. Preserve yaw beyond one revolution.
            pb.rotation_mode="XYZ"
            pb.rotation_euler=(0,math.radians(yaw),0)
            pb.location=(0,0,0)
            pb.keyframe_insert("rotation_euler",frame=frame,group=name)
        else:
            pb.rotation_mode="QUATERNION"
            if name in previous:
                q.make_compatible(previous[name])
            previous[name]=q.copy()
            pb.rotation_quaternion=q
            pb.location=(0,0,0) if name!="Pelvis" else loc
            pb.keyframe_insert("rotation_quaternion",frame=frame,group=name)
        pb.keyframe_insert("location",frame=frame,group=name)

def build_actions(rig):
    """Return per-clip metadata; leaves one exactly named NLA track per clip."""
    scene=bpy.context.scene
    scene.render.fps=FPS
    scene.render.fps_base=1
    scene.frame_start,scene.frame_end=1,61
    ad=rig.animation_data_create()
    ad.use_nla=False
    ad.action=None
    metadata={}
    for name,(loop,poses) in CLIPS.items():
        action=bpy.data.actions.new(name)
        action.use_fake_user=True
        ad.action=action
        previous={}
        for (fa,pa),(fb,pb) in zip(poses,poses[1:]):
            for f in range(fa,fb):
                evaluate(rig,blend_pose(pa,pb,(f-fa)/(fb-fa)),f+1,previous)
        end=poses[-1][0]
        evaluate(rig,poses[-1][1],end+1,previous)
        slot=ad.action_slot
        for layer in action.layers:
            for strip in layer.strips:
                bag=strip.channelbag(slot)
                for channel in bag.fcurves if bag else []:
                    for key in channel.keyframe_points:
                        key.interpolation="LINEAR"
        ad.action=None
        track=ad.nla_tracks.new()
        track.name=name
        strip=track.strips.new(name,1,action)
        strip.action_slot=slot
        strip.blend_type="REPLACE"
        strip.extrapolation="NOTHING"
        m={"duration":end/FPS,"fps":FPS,"frames":[1,end+1],"loop":loop,"phases":{},"damage":None}
        if name in HITS:
            onset,last=HITS[name]
            m["phases"]={"anticipation":[0,onset/FPS],"active":[onset/FPS,last/FPS],"recovery":[last/FPS,end/FPS]}
            m["damage"]=[onset/FPS,last/FPS]
        metadata[name]=m
    ad.use_nla=True
    return metadata
