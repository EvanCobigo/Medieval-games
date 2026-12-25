"""PROTOTYPE - NOT FOR PRODUCTION
Writes art into a plain .js file that assets.js reads. All coordinates: metres, y up, facing +z.
  p = Pack('assets/bone.js'); p.mesh('bone.body', v, tris, normals=n, uv=uv, wi=wi, ww=ww); p.image('bone.body.color', pil, q=90); p.data('x', a=arr); p.save()
UVs: pass v pointing UP (Blender style); mesh() flips them, because images are stored top row first."""
import base64,io,json,numpy as np
class Pack:
    def __init__(s,path): s.path=path; s.items=[]; s.log=[]
    def _item(s,name,blocks,extra=None):
        out=bytearray(); B={}
        for k,(t,a,lo,hi) in blocks.items():
            while len(out)%4: out.append(0)
            a=np.ascontiguousarray(a); n=1 if a.ndim==1 else a.shape[1]
            B[k]=dict(t=t,n=n,o=len(out),c=int(a.shape[0]))
            if lo is not None: B[k].update(lo=[round(float(x),6) for x in lo],hi=[round(float(x),6) for x in hi])
            out+=a.tobytes()
        it=dict(blocks=B); it.update(extra or {}); it['b64']=base64.b64encode(bytes(out)).decode(); s.items.append((name,it)); s.log.append((name,len(out)))
    def mesh(s,name,v,tris,normals=None,uv=None,uv1=None,tangent=None,color=None,wi=None,ww=None,morphs=None,groups=None,meta=None):
        v=np.asarray(v,np.float32); T=np.asarray(tris).reshape(-1); b={}
        lo,hi=v.min(0),v.max(0); span=np.maximum(hi-lo,1e-9)
        b['position']=('u16',np.round((v-lo)/span*65535).astype(np.uint16),lo,hi)
        if normals is not None: b['normal']=('i16',np.c_[np.round(np.clip(normals,-1,1)*32767)].astype(np.int16),None,None)
        if tangent is not None: b['tangent']=('i16',np.round(np.clip(tangent,-1,1)*32767).astype(np.int16),None,None)
        for k,u in(('uv',uv),('uv1',uv1)):
            if u is not None:
                u=np.array(u,np.float32); u[:,1]=1-u[:,1]
                b[k]=('u16',np.round(u*65535).astype(np.uint16),None,None) if u.min()>=0 and u.max()<=1 else ('f32',u,None,None)
        if color is not None: b['color']=('u8',np.round(np.clip(color,0,1)*255).astype(np.uint8),None,None)
        if wi is not None:
            w=np.round(np.asarray(ww)*255).astype(np.int32); w[:,0]+=255-w.sum(1)
            b['skinIndex']=('u8',np.asarray(wi).astype(np.uint8),None,None); b['skinWeight']=('u8',w.astype(np.uint8),None,None)
        for k,d in (morphs or {}).items(): b['morph:'+k]=('f32',np.asarray(d,np.float32),None,None)
        b['index']=('u16',T.astype(np.uint16),None,None) if len(v)<65536 else ('u32',T.astype(np.uint32),None,None)
        s._item(name,b,dict(groups=groups or [],meta=meta or {}))
    def image(s,name,im,q=88,mime='image/webp',lossless=False):
        f=io.BytesIO(); im.save(f,mime.split('/')[1].upper(),quality=q,lossless=lossless,method=5) if mime=='image/webp' else im.save(f,'PNG' if mime=='image/png' else 'JPEG',quality=q)
        s.items.append((name,dict(mime=mime,meta=dict(w=im.width,h=im.height),b64=base64.b64encode(f.getvalue()).decode()))); s.log.append((name,len(f.getvalue())))
    def data(s,name,meta=None,**arrs):
        T={'float32':'f32','uint32':'u32','uint16':'u16','int16':'i16','uint8':'u8','int8':'i8'}
        s._item(name,{k:(T[str(a.dtype)],a,None,None) for k,a in arrs.items()},dict(meta=meta or {}))
    def save(s,note=''):
        with open(s.path,'w') as f:
            f.write('// PROTOTYPE - NOT FOR PRODUCTION\n// Packed art, written by a script in pipeline/. Do not edit by hand. '+note+'\n')
            for n,it in s.items: f.write('SB.pack('+json.dumps(n)+','+json.dumps(it,separators=(',',':'))+');\n')
        for n,b in s.log: print(f'  {n:34s} {b/1024:9.0f} KB')
        import os; print(' ',s.path,round(os.path.getsize(s.path)/1e6,2),'MB')
