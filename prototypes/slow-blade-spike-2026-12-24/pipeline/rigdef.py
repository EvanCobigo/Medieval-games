"""PROTOTYPE - NOT FOR PRODUCTION
The Slow Blade skeleton: 63 bones cut down from the 163 bones of the CC0 MakeHuman rig."""
import re
FACE_JAW=('jaw','special04','oris02','oris01','oris06.L','oris07.L','oris06.R','oris07.R')
def target(b):
    """MakeHuman bone name -> our bone name."""
    m=re.match(r'^(.*?)(?:\.([LR]))?$',b); n,s=m.group(1),m.group(2) or ''
    if n in('root','pelvis'): return 'pelvis'
    if n in('spine05','spine04'): return 'spine1'
    if n in('spine03','spine02'): return 'spine2'
    if n in('spine01','breast'): return 'spine3'
    if n in('neck01','neck02'): return 'neck'
    if n in('neck03','head'): return 'head'
    if n in('clavicle','shoulder01'): return 'clav'+s
    if n=='upperarm01': return 'arm'+s
    if n=='upperarm02': return 'armTw'+s
    if n=='lowerarm01': return 'fore'+s
    if n=='lowerarm02': return 'foreTw'+s
    if n=='wrist' or n.startswith('metacarpal'): return 'hand'+s
    m=re.match(r'finger(\d)-(\d)',n)
    if m: return ['thumb','index','middle','ring','pinky'][int(m.group(1))-1]+m.group(2)+s
    if n=='upperleg01': return 'thigh'+s
    if n=='upperleg02': return 'thighTw'+s
    if n=='lowerleg01': return 'shin'+s
    if n=='lowerleg02': return 'shinTw'+s
    if n=='foot': return 'foot'+s
    if n.startswith('toe'): return 'toe'+s
    if n=='eye': return 'eye'+s
    if b in FACE_JAW or n.startswith('tongue'): return 'jaw'
    return 'head'
# ours -> (parent, MakeHuman bone whose head is this joint)
BONES=[('pelvis',None,'root'),('spine1','pelvis','spine05'),('spine2','spine1','spine03'),('spine3','spine2','spine01'),
 ('neck','spine3','neck01'),('head','neck','neck03'),('jaw','head','jaw'),('eyeL','head','eye.L'),('eyeR','head','eye.R')]
for s in 'LR':
    BONES+=[('clav'+s,'spine3','clavicle.'+s),('arm'+s,'clav'+s,'upperarm01.'+s),('armTw'+s,'arm'+s,'upperarm02.'+s),
            ('fore'+s,'arm'+s,'lowerarm01.'+s),('foreTw'+s,'fore'+s,'lowerarm02.'+s),('hand'+s,'fore'+s,'wrist.'+s)]
    for i,f in enumerate(['thumb','index','middle','ring','pinky']):
        for j in(1,2,3): BONES.append((f'{f}{j}{s}',('hand'+s) if j==1 else f'{f}{j-1}{s}',f'finger{i+1}-{j}.{s}'))
for s in 'LR':
    BONES+=[('thigh'+s,'pelvis','upperleg01.'+s),('thighTw'+s,'thigh'+s,'upperleg02.'+s),('shin'+s,'thigh'+s,'lowerleg01.'+s),
            ('shinTw'+s,'shin'+s,'lowerleg02.'+s),('foot'+s,'shin'+s,'foot.'+s),('toe'+s,'foot'+s,'toe2-1.'+s)]
NAMES=[b[0] for b in BONES]
