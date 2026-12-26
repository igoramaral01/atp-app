from pose import *;from mus import *;from scipy.spatial import cKDTree;from scipy import ndimage as ND;from PIL import Image
S=2048
V,T,F,FT=load_obj();X=rest();P=X[:13380];A=np.maximum(wA['L'],wA['R'])[:13380];F=np.array(F);FT=np.array(FT)
J=[jp(X,'joint-l-shoulder'),jp(X,'joint-l-elbow'),jp(X,'joint-l-hand')]
# normais
N=np.zeros_like(P)
for a,b,c in((0,1,2),(0,2,3)):
    n=np.cross(P[F[:,b]]-P[F[:,a]],P[F[:,c]]-P[F[:,a]])
    for k in(a,b,c):np.add.at(N,F[:,k],n)
N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
pos=np.zeros((S,S,3),'f4');nor=np.zeros((S,S,3),'f4');arm=np.zeros((S,S),'f4');cov=np.zeros((S,S),bool)
uv=np.c_[T[:,0]*S,(1-T[:,1])*S]
for f,t in zip(F,FT):
    for tri in((0,1,2),(0,2,3)):
        a,b,c=uv[t[list(tri)]];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-1).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+1).astype(int)
        x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,S-1),min(y1,S-1)
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9:continue
        u=((gx-a[0])*(c[1]-a[1])-(c[0]-a[0])*(gy-a[1]))/d;v=((b[0]-a[0])*(gy-a[1])-(gx-a[0])*(b[1]-a[1]))/d;w=1-u-v
        m=(u>-.02)&(v>-.02)&(w>-.02);iy,ix=np.nonzero(m);W3=np.c_[w[m],u[m],v[m]];ix+=x0;iy+=y0;q=f[list(tri)]
        pos[iy,ix]=W3@P[q];nor[iy,ix]=W3@N[q];arm[iy,ix]=W3@A[q];cov[iy,ix]=True
print('cobertura',cov.mean())
iy,ix=np.nonzero(cov);p=pos[iy,ix].astype(float);n=nor[iy,ix].astype(float)
g,s,sd,fr=label(p,arm[iy,ix]>.5,J)
key=(g*200+s*4+sd*2)*(g>0);key=np.where(g==0,0,key)
K=np.full((S,S),-1);K[iy,ix]=key
bd=np.zeros((S,S),bool)
for ax in(0,1):
    r=np.roll(K,-1,ax);d=(r!=K)&(r>=0)&(K>=0)
    # só fronteiras reais (não costura de UV): posição 3D contígua
    q=np.linalg.norm(np.roll(pos,-1,ax)-pos,axis=2)<1;bd|=d&q
B=pos[bd];dist=cKDTree(B).query(p,workers=-1)[0];print('fronteira',len(B),'dist max',dist.max())
# relevo: volume do músculo + sulco + fibras
w=np.where(np.isin(g,[6]),1.5,2.3);vol=1-(1-np.clip(dist/w,0,1))**2.4
h=np.where(g>0,.36+.44*vol,.40-.02*np.exp(-dist/.5))
h-=.16*np.exp(-(dist/.22)**2)
ax3={}
O={1:(18,134),2:(25.5,123),8:(17,135),11:(17.5,84),7:(19,147)}
fib=np.zeros(len(p));xa=np.abs(p[:,0]);am=arm[iy,ix]>.5
for k in np.unique(key[key>0]):
    m=key==k;gg=g[m][0]
    if gg in O:
        o=np.array(O[gg]);a=np.arctan2(p[m,1]-o[1],xa[m]-o[0]);r=np.hypot(p[m,1]-o[1],xa[m]-o[0])
        fib[m]=np.sin(a*52)*np.clip((r-2.5)/3,0,1)
    else:
        c=p[m]-p[m].mean(0);_,_,vt=np.linalg.svd(c[::max(1,len(c)//4000)],full_matrices=False);u=vt[0]
        if gg==6 and s[m][0]>=20:continue
        if gg==6 and s[m][0]==10:u=np.array([-.55*(1 if sd[m][0] else -1),-.83,0])
        if gg==6 and s[m][0]<10:u=np.array([0,1,0])
        t=np.cross(u,n[m]);t/=np.linalg.norm(t,axis=1)[:,None]+1e-9
        ang=np.arctan2((c*np.cross(u,[0,0,1])).sum(1),c[:,2]);# coordenada transversal
        e=np.cross(u,[0,0,1.]);e/=np.linalg.norm(e);b=np.cross(u,e);q=np.hypot(c@e,c@b).mean();fib[m]=np.sin(np.arctan2(c@e,(c@b)+1e-9)*max(6,round(q*8))) if gg in(12,13,3,4,5,14) else np.sin((c@e)*2*np.pi/.62)
h+=.028*fib*np.clip(dist/1.2,0,1)*(g>0)
amp=np.array([0,1,.75,.6,.6,.28,1,.5,.75,.8,.9,.9,.65,.6,.6,.35,.35,.3])[g];amp=np.where((g==14)&(s>=3),.18,amp);amp=np.where((g==6)&(s>=10),.55,amp)
w2=np.where((g==6)&(s<10),2.0,3.2);hp=.4+.42*amp*(1-(1-np.clip(dist/w2,0,1))**2)*(g>0)-.10*amp*np.exp(-(dist/.45)**2)
Hp=np.full((S,S),.4);Hp[iy,ix]=hp
Hm=np.full((S,S),.4);Hm[iy,ix]=h;G1=np.zeros((S,S),'u1');G1[iy,ix]=g;S1=np.zeros((S,S),'u1');S1[iy,ix]=s
# roupa (modo avaliação): 1 short, 2 top
def pol(pt,m,x,y):return m&inpoly(x,y,pt)
x,y=xa,p[:,1];na=arm[iy,ix]<.35;Cl=np.zeros((S,S),'u1');cl=np.zeros(len(p),'u1')
cl[na&(y<100.5)&(y>74.5)]=1
top=pol([(0,122),(18,122),(18,134),(14.6,135.2),(12.8,138),(11.6,142),(11.2,151),(8,151),(7.7,143),(6.9,139),(5.4,136.4),(3,134.8),(0,134.3)],na&fr,x,y)|pol([(0,122),(18,122),(18,130),(14,132.2),(12.3,136),(11.4,141),(11.2,151),(8,151),(7.6,141),(6,135.5),(3,133),(0,132.4)],na&~fr,x,y)
cl[top]=2;Cl[iy,ix]=cl
# dilata as ilhas
idx=ND.distance_transform_edt(~cov,return_distances=False,return_indices=True)
dl=lambda M:M[idx[0],idx[1]]
Hm=ND.gaussian_filter(dl(Hm),.8);Hp=ND.gaussian_filter(dl(Hp),7)
np.savez('tex.npz',hp=Hp.astype('f4'),h=Hm.astype('f4'),g=dl(G1),s=dl(S1),c=dl(Cl),cov=cov)
Image.fromarray((np.clip(Hm,0,1)*255).astype('u1')).save('h.png')
