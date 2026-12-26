import numpy as np, gzip, json, os
D=os.environ['MPFB']
def load_obj():
    V=[];T=[];F=[];FT=[];g=None
    for l in open(D+'/3dobjs/base.obj'):
        if l.startswith('v '):V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '):T.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '):g=l.split()[1]
        elif l.startswith('f ') and g=='body':
            p=[q.split('/') for q in l.split()[1:]];F.append([int(q[0])-1 for q in p]);FT.append([int(q[1])-1 for q in p])
    return np.array(V),np.array(T),F,FT
def target(p,n=19158):
    d=np.zeros((n,3))
    for l in gzip.open(D+'/targets/'+p+'.target.gz','rt'):
        if l.startswith('#') or not l.strip():continue
        a=l.split();d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
def shape(sex,mus,wei):
    s='female' if sex=='F' else 'male'
    d=sum(target(f'macrodetails/{r}-{s}-young') for r in('african','asian','caucasian'))/3
    def grid(name,v): # v in [-1,1]
        return {'min'+name:max(0,-v),'average'+name:1-abs(v),'max'+name:max(0,v)}
    for m,a in grid('muscle',mus).items():
        for w,b in grid('weight',wei).items():
            if a*b>0:d=d+a*b*target(f'macrodetails/universal-{s}-young-{m}-{w}')
    return d
