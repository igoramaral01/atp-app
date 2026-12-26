from pose import *;from PIL import Image;import struct
V,T,F,FT=load_obj();F=np.array(F);FT=np.array(FT);NB=13380
# olhos (malha auxiliar) entram como cor neutra
eF=[];g=None
for l in open(D+'/3dobjs/base.obj'):
    if l.startswith('g '):g=l.split()[1]
    elif l.startswith('f ') and g in('helper-l-eye','helper-r-eye'):eF.append([int(q.split('/')[0])-1 for q in l.split()[1:]])
eF=np.array([f for f in eF if len(f)==4]);eu=np.unique(eF);print('olhos',len(eu),len(eF))
keep=np.r_[np.arange(NB),eu];rm=np.full(len(V),-1);rm[keep]=np.arange(len(keep))
# remove interior da boca (faces dentro da cabeça): só topologia, sem mexer no resto
FV=np.r_[F,rm[eF]];ut=np.unique(FT);tm=np.full(len(T),-1);tm[ut]=np.arange(len(ut));top=T[FT[np.argmax(V[F].mean(1)[:,1])]].mean(0);T2=np.r_[T[ut],[top]]
FT2=np.r_[tm[FT],np.full((len(eF),4),len(ut))]
# vizinhança p/ suavizar mamilos
nb=[set() for _ in range(NB)]
for f in F:
    for i in range(4):nb[f[i]].add(f[(i+1)%4]);nb[f[i]].add(f[i-1])
def norm(X):
    B=X[:NB];y0=B[:,1].min();k=1/(B[:,1].max()-y0);X=X*k;X[:,1]-=y0*k;return X[keep]
def smooth(X,ids,it):
    X=X.copy()
    for _ in range(it):X[ids]=np.array([X[list(nb[i])].mean(0) for i in ids])
    return X
SH={}
for s in'MF':
    sh=lambda m,w:norm(pose(V+shape(s,m,w)))
    b=sh(0,0);L={'b':b,'w1':sh(0,1),'w0':sh(0,-1),'m1':sh(1,0),'m0':sh(-1,0)}
    if s=='F':
        c=b[:NB];m=(c[:,1]>.68)&(c[:,1]<.78)&(c[:,0]>.02)&(wA['L'][:NB]<.3);a=np.where(m)[0][c[m,2].argmax()]
        ids=[]
        for sg in(1,-1):
            o=c[a]*[sg,1,1];ids+=list(np.where(np.linalg.norm(c-o,axis=1)<.0135)[0])
        print('mamilo',c[a]*175,len(ids));L={k:smooth(v,ids,14) for k,v in L.items()}
    SH[s]=L;
    for k,v in L.items():print(s,k,v.min(0).round(3),v.max(0).round(3))
b=SH['M']['b']
arm=np.stack([np.clip(wA[s]+.45*wSh[s],0,1)[keep] for s in'LR'],1);arm=arm.max(1)
json_h={'nv':len(keep),'nt':len(T2),'nf':len(FV),'q':1/30000,'dq':{},'J':{}}
buf=b''
def add(a):
    global buf
    buf+=a.tobytes();buf+=b'\0'*(-len(buf)%4)
add(FV.astype('<u2'));add(FT2.astype('<u2'));add(np.round(T2*65535).astype('<u2'));add(np.round(arm*255).astype('u1'))
for s in'MF':
    L=SH[s];add(np.round(L['b']*30000).astype('<i2'))
    for k in('w1','w0','m1','m0'):
        d=L[k]-L['b'];q=np.abs(d).max()/32000;json_h['dq'][s+k]=q;add(np.round(d/q).astype('<i2'))
    X=pose(V+shape(s,0,0));B=X[:NB];y0=B[:,1].min();kk=1/(B[:,1].max()-y0)
    json_h['J'][s]={n:[round(float(v),4) for v in((jp(X,'joint-l-'+n)-[0,y0,0])*kk)] for n in('shoulder','elbow','hand','upper-leg','knee','ankle')}
h=json.dumps(json_h).encode();h+=b' '*(-len(h)%4)
open('corpo.bin','wb').write(struct.pack('<4sI',b'ATP3',len(h))+h+buf)
print(json_h)
import os,gzip;print(os.path.getsize('corpo.bin'),len(gzip.compress(open('corpo.bin','rb').read())))
z=np.load('tex.npz');H=(np.clip(z['h'],0,1)*255).astype('u1');ao=np.array(Image.open('ao_M.png').convert('L').resize((2048,2048),3)).astype(float)+np.array(Image.open('ao_F.png').convert('L').resize((2048,2048),3));ao=np.clip(ao/2,0,255)
from scipy import ndimage as ND
cov=z['cov'];ix=ND.distance_transform_edt(~cov,return_distances=False,return_indices=True);ao=ND.gaussian_filter(ao[ix[0],ix[1]],2.5)
Image.fromarray(H).save('corpo-relevo.jpg',quality=80,optimize=True)
Image.fromarray((np.clip(z['hp'],0,1)*255).astype('u1')).resize((1024,1024),3).save('corpo-pele.jpg',quality=92)
Image.fromarray(np.clip(ao,0,255).astype('u1')).resize((1024,1024),3).save('corpo-sombra.jpg',quality=80)
ids=np.stack([z['g']*12,np.zeros_like(z['g']),z['c']*100],2).astype('u1')[::2,::2];Image.fromarray(ids).save('corpo-musculos.png',optimize=True)
for f in('corpo-pele.jpg','corpo-relevo.jpg','corpo-sombra.jpg','corpo-musculos.png'):print(f,os.path.getsize(f))
