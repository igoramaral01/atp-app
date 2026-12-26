from base import *
def joint_groups():
    G={};g=None
    for l in open(D+'/3dobjs/base.obj'):
        if l.startswith('g '):g=l.split()[1]
        elif l.startswith('f ') and g.startswith('joint-'):G.setdefault(g,set()).update(int(q.split('/')[0])-1 for q in l.split()[1:])
    return {k:sorted(v) for k,v in G.items()}
JG=joint_groups()
W=json.load(open(D+'/rigs/standard/weights.default.json'))['weights']
def wsum(pred,n=19158):
    a=np.zeros(n)
    for k,l in W.items():
        if pred(k):
            for i,w in l:a[i]+=w
    return np.minimum(a,1)
ARM=lambda s:(lambda k:k.endswith('.'+s) and k.split('0')[0].split('1')[0] in('upperarm','lowerarm','wrist') or k.endswith('.'+s) and (k.startswith('metacarpal') or k.startswith('finger') or k.startswith('wrist')))
LOW=lambda s:(lambda k:k.endswith('.'+s) and (k.startswith('lowerarm') or k.startswith('wrist') or k.startswith('metacarpal') or k.startswith('finger')))
def jp(X,n):return X[JG[n]].mean(0)
def rotz(v,c,ang,ax=2):
    # ang por vértice em torno do eixo z passando por c
    p=v-c;ca,sa=np.cos(ang),np.sin(ang);q=p.copy()
    a,b=(0,1) if ax==2 else (1,2)
    q[:,a]=ca*p[:,a]-sa*p[:,b];q[:,b]=sa*p[:,a]+ca*p[:,b]
    return q+c
wA={s:wsum(ARM(s)) for s in'LR'}; wSh={s:wsum(lambda k,s=s:k==f'shoulder01.{s}') for s in'LR'}; wL={s:wsum(LOW(s)) for s in'LR'}
def pose(X,down=27,fore=8):
    X=X.copy()
    for s,sg in(('L',-1),('R',1)):
        ln='l' if s=='L' else 'r'
        a=np.radians(down)*sg
        X=rotz(X,jp(X,f'joint-{ln}-shoulder'),a*np.clip(wA[s]+0.45*wSh[s],0,1))
        X=rotz(X,jp(X,f'joint-{ln}-elbow'),np.radians(fore)*sg*wL[s])
    return X
wT={s:wsum(lambda k,s=s:k.endswith('.'+s) and k.split('0')[0].split('1-')[0] in('upperleg','lowerleg','foot') or k.endswith('.'+s) and (k.startswith('toe') or k.startswith('foot'))) for s in'LR'}
wFt={s:wsum(lambda k,s=s:k.endswith('.'+s) and (k.startswith('toe') or k.startswith('foot'))) for s in'LR'}
_p0=pose
def pose(X,down=27,fore=8,leg=5.5):
    X=_p0(X,down,fore)
    for s,sg in(('L',-1),('R',1)):
        ln='l' if s=='L' else 'r'
        X=rotz(X,jp(X,f'joint-{ln}-upper-leg'),np.radians(leg)*sg*wT[s])
        X=rotz(X,jp(X,f'joint-{ln}-ankle'),-np.radians(leg*.8)*sg*wFt[s])
    return X
_p1=pose
def pose(X,down=27,fore=8,leg=5.5,ext=34):
    X=_p1(X,down,fore,leg)
    for s in'LR':
        ln='l' if s=='L' else 'r'
        X=rotz(X,jp(X,f'joint-{ln}-elbow'),np.radians(ext)*wL[s],ax=0)
    return X
def rest(sex='M',mus=.95,wei=-.35,H=175):
    V,_,_,_=load_obj();X=pose(V+shape(sex,mus,wei));u=X[:13380];y0=u[:,1].min();k=H/(u[:,1].max()-y0);X=X*k;X[:,1]-=y0*k;return X
