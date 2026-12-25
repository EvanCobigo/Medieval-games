"""PROTOTYPE - NOT FOR PRODUCTION
Writes assets/rig.js: rest joints, hand frames, finger curl axes and sole points for both fighters."""
import numpy as np,json,sys
from rigdef import *
out=sys.argv[1]; U=lambda a:a/np.linalg.norm(a); R=lambda a:[round(float(x),5) for x in a]
D=dict(names=NAMES,parents=[-1 if p is None else NAMES.index(p) for _,p,_ in BONES])
for nm,h in(('bone',1.78),('ink',1.86)):
    d=np.load(f'base_{nm}.npz'); J=dict(zip(NAMES,d['heads'])); T=dict(zip(NAMES,d['tails'])); v=d['v']; e=dict(height=h,rest=[R(x) for x in d['heads']],hand={})
    for s in 'RL':
        W=J['hand'+s]; I1,M1,P1=J['index1'+s],J['middle1'+s],J['pinky1'+s]; fwd=U((I1+M1+J['ring1'+s])/3-W)
        across=I1-P1; across=U(across-fwd*np.dot(across,fwd))            # towards the thumb side
        curlv=T['middle3'+s]-M1; palm=curlv-fwd*np.dot(curlv,fwd); palm=palm-across*np.dot(palm,across); palm=U(palm)
        n=U(np.cross(fwd,across)); palm=n if np.dot(n,palm)>0 else -n
        kn=(I1+P1)/2; grip=W+(M1-W)*0.80+palm*0.034
        curl=[]
        for f in('thumb','index','middle','ring','pinky'):
            ax=[]
            pts=[J[f'{f}{k}{s}'] for k in(1,2,3)]+[T[f'{f}3{s}']]
            for k in range(3):
                dr=U(pts[k+1]-pts[k])
                if f=='thumb': to=(grip+fwd*0.02+palm*0.02)-pts[k+1]; to=U(to-dr*np.dot(to,dr)); ax.append(R(U(np.cross(dr,to))))
                else: ax.append(R(U(np.cross(dr,palm))))
            curl.append(ax)
        e['hand'][s]=dict(fwd=R(fwd),thumb=R(across),palm=R(palm),grip=R(grip),curl=curl)
    ft=J['footR']; near=v[(v[:,0]<-0.02)&(v[:,1]<0.03)]; e['sole']=dict(ankle=round(float(ft[1]),4),heel=round(float(near[:,2].min()-ft[2]),4),ball=round(float(J['toeR'][2]-ft[2]),4),toe=round(float(near[:,2].max()-ft[2]),4))
    D[nm]=e; print(nm,'palm R',e['hand']['R']['palm'],'fwd',e['hand']['R']['fwd'],'thumb',e['hand']['R']['thumb'],'sole',e['sole'])
open(out,'w').write('// PROTOTYPE - NOT FOR PRODUCTION\n// Rest skeletons of both fighters, written by pipeline/rigdata.py from the CC0 MakeHuman body data.\nwindow.SB = window.SB || {};\nSB.RIG = '+json.dumps(D,separators=(',',':'))+';\n')
