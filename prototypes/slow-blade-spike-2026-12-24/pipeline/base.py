"""PROTOTYPE - NOT FOR PRODUCTION
Reads the raw anny bodies, turns them to our axes (y up, facing +z, right hand at -x), scales, reduces the rig.
Writes base_<name>.npz: v, faces(quads), uv, fuv, heads(per our bone), wi/ww (4 per vertex), names, parents."""
import numpy as np,sys,json
from rigdef import *
LAB='/tmp/claude-0/s/994392000619/scratchpad/lab/'
H=dict(bone=1.78,ink=1.86)
def conv(p): return np.stack([p[:,0],p[:,2],-p[:,1]],1)
for nm in('bone','ink'):
    d=np.load(LAB+f'body_{nm}_raw.npz',allow_pickle=False)
    v=conv(d['v']);h=conv(d['heads']);tl=conv(d['tails']);lab=[str(x) for x in d['labels']]
    s=H[nm]/(v[:,1].max()-v[:,1].min()); y0=v[:,1].min()
    f=lambda p:(p-[0,y0,0])*s
    v,h,tl=f(v),f(h),f(tl); idx={n:i for i,n in enumerate(lab)}
    heads=np.array([h[idx[mh]] for _,_,mh in BONES]);tails=np.array([tl[idx[mh]] for _,_,mh in BONES])
    # pelvis joint: midway between the hips, a little above them
    hl,hr=h[idx['upperleg01.L']],h[idx['upperleg01.R']]; heads[0]=[0,(hl[1]+hr[1])/2+0.03,(hl[2]+hr[2])/2]
    tmap=np.array([NAMES.index(target(b)) for b in lab]); W=np.zeros((len(v),len(NAMES)),np.float32)
    for k in range(d['wi'].shape[1]): np.add.at(W,(np.arange(len(v)),tmap[d['wi'][:,k]]),d['ww'][:,k])
    top=np.argsort(-W,1)[:,:4]; ww=np.take_along_axis(W,top,1); lost=1-ww.sum(1); ww/=ww.sum(1,keepdims=True)
    par=[-1 if p is None else NAMES.index(p) for _,p,_ in BONES]
    np.savez_compressed(f'base_{nm}.npz',v=v.astype(np.float32),faces=d['faces'],uv=d['uv'].astype(np.float32),fuv=d['fuv'],heads=heads.astype(np.float32),tails=tails.astype(np.float32),wi=top.astype(np.uint8),ww=ww.astype(np.float32),names=np.array(NAMES),parents=np.array(par))
    J=dict(zip(NAMES,heads)); L=lambda a,b:round(float(np.linalg.norm(J[a]-J[b])),3)
    print(nm,'scale',round(s,3),'lost weight max',round(float(lost.max()),3),'bones',len(NAMES))
    print('  thigh',L('thighR','shinR'),'shin',L('shinR','footR'),'foot->toe',L('footR','toeR'),'upper arm',L('armR','foreR'),'forearm',L('foreR','handR'),'hand->mid1',L('handR','middle1R'),'clav',L('clavR','armR'),'shoulders',L('armR','armL'),'hips',L('thighR','thighL'))
    print('  heights: pelvis',round(J['pelvis'][1],3),'spine3',round(J['spine3'][1],3),'neck',round(J['neck'][1],3),'head',round(J['head'][1],3),'shoulder',round(J['armR'][1],3),'ankle',round(J['footR'][1],3),'eye',np.round(J['eyeR'],3),'handR x sign',np.round(J['handR'],3))
