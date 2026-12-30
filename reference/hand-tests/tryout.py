import math,random
print('== next word, same made-up word list for all')
W={'the park':.30,'school':.22,'the shops':.16,'bed':.11,'work':.08,'Paris':.05,'the moon':.04,'jail':.03,'cheese':.01}
w=sorted(W,key=W.get,reverse=True)
topk=w[:3]
def cum(o,p):
    s=0;k=[]
    for x in o:
        k.append(x);s+=W[x]
        if s>=p-1e-12:break
    return k
H=-sum(p*math.log(p) for p in W.values())
print('top-k 3  ',topk);print('nucleus .9',cum(w,.9));print('typical .5',cum(sorted(W,key=lambda x:abs(H+math.log(W[x]))),.5));print('min-p .2 ',[x for x in w if W[x]>=.2*W[w[0]]])
print('== one junction, same cars for all')
def cars(seed,ns,ew,T=1800):
    r=random.Random(seed);return [(r.random()<(ns[t*len(ns)//T]),r.random()<(ew[t*len(ew)//T])) for t in range(T)]
def run(A,rule):
    q=[[],[]];g=0;since=0;lost=0;wait=0;n=0
    for t,(a,b) in enumerate(A):
        if a:q[0].append(t)
        if b:q[1].append(t)
        if lost>0:lost-=1
        else:
            if t%2==0 and q[g]:q[g].pop(0) # one car every 2 s on green
            since+=1
            if since>=5 and rule(q,g,since):g=1-g;since=0;lost=4
        wait+=len(q[0])+len(q[1]);n+=a+b
    return wait/n
def webster(fn,fe):
    y=[fn/.5,fe/.5];Y=min(.95,sum(y));C=min(120,(1.5*8+5)/(1-Y));G=[max(5,(C-8)*v/sum(y)) for v in y]
    return lambda q,g,s:s>=G[g]
act=lambda q,g,s:len(q[1-g])>0 and (len(q[g])==0 or s>30)
sotl=lambda q,g,s:len(q[1-g])*s>40 and len(q[g])<3 or (len(q[1-g])>12)
maxp=lambda q,g,s:len(q[1-g])>len(q[g])
for name,ns,ew in(('steady',[.2],[.12]),('rush from one side',[.12,.36,.12],[.1,.06,.1])):
    r={k:[] for k in('planned','request','self-organising','longest queue')}
    for s in range(30):
        A=cars(s,ns,ew);r['planned'].append(run(A,webster(sum(ns)/len(ns),sum(ew)/len(ew))));r['request'].append(run(A,act));r['self-organising'].append(run(A,sotl));r['longest queue'].append(run(A,maxp))
    print(name,{k:round(sum(v)/30,1) for k,v in r.items()},'seconds waited per car')
print('== 60 birds, same start for all')
def birds(rule,seed=1,N=60,L=20,T=400):
    r=random.Random(seed);P=[[r.random()*L,r.random()*L] for _ in range(N)];A=[r.random()*2*math.pi for _ in range(N)]
    nz=random.Random(9);out=[]
    for t in range(T):
        B=[]
        for i in range(N):
            nb=[]
            for j in range(N):
                if i!=j:
                    dx=(P[j][0]-P[i][0]+L/2)%L-L/2;dy=(P[j][1]-P[i][1]+L/2)%L-L/2;nb.append((math.hypot(dx,dy),dx,dy,A[j]))
            x,y=rule(nb,A[i]);want=math.atan2(y,x) if x or y else A[i]
            d=(want-A[i]+math.pi)%(2*math.pi)-math.pi
            B.append(A[i]+max(-.4,min(.4,d))+(nz.random()-.5)*.2)
        A=B
        for i in range(N):P[i][0]=(P[i][0]+.15*math.cos(A[i]))%L;P[i][1]=(P[i][1]+.15*math.sin(A[i]))%L
        if t in(0,50,150,399):
            pol=math.hypot(sum(map(math.cos,A)),sum(map(math.sin,A)))/N
            nd=sum(min(math.hypot((P[j][0]-P[i][0]+L/2)%L-L/2,(P[j][1]-P[i][1]+L/2)%L-L/2) for j in range(N) if j!=i) for i in range(N))/N
            out.append((t,round(pol,2),round(nd,2)))
    return out
def vicsek(nb,a):
    k=[b for b in nb if b[0]<2];return math.cos(a)+sum(math.cos(b[3]) for b in k),math.sin(a)+sum(math.sin(b[3]) for b in k)
def boids(nb,a):
    k=[b for b in nb if b[0]<4]
    if not k:return 0,0
    n=len(k);x=sum(math.cos(b[3]) for b in k)/n+.3*sum(b[1] for b in k)/n;y=sum(math.sin(b[3]) for b in k)/n+.3*sum(b[2] for b in k)/n
    for b in k:
        if b[0]<1:x-=1.5*b[1]/(b[0]+.01)*(1-b[0]);y-=1.5*b[2]/(b[0]+.01)*(1-b[0])
    return x,y
def couzin(nb,a):
    z=[b for b in nb if b[0]<1]
    if z:return -sum(b[1]/(b[0]+.01) for b in z),-sum(b[2]/(b[0]+.01) for b in z)
    o=[b for b in nb if b[0]<2];c=[b for b in nb if 2<=b[0]<6]
    return sum(math.cos(b[3]) for b in o)+sum(b[1]/b[0] for b in c),sum(math.sin(b[3]) for b in o)+sum(b[2]/b[0] for b in c)
for n,f in(('copy neighbours (Vicsek)',vicsek),('three rules (Reynolds)',boids),('three zones (Couzin)',couzin)):print(n,'step, how aligned 0 to 1, gap to nearest:',birds(f))
print('== Merkle tree, eight files')
import hashlib
h=lambda *a:hashlib.sha256(b''.join(a)).digest()
L=[h(bytes([i])) for i in range(8)];T=[L]
while len(T[-1])>1:T.append([h(T[-1][i],T[-1][i+1]) for i in range(0,len(T[-1]),2)])
i=5;x=L[i];path=[]
for lv in T[:-1]:
    s=lv[i^1];path.append(1);x=h(x,s) if i%2==0 else h(s,x);i//=2
print('proof needs',len(path),'hashes instead of',8,'root matches',x==T[-1][0]);y=h(b'tampered');i=5
for lv in T[:-1]:
    s=lv[i^1];y=h(y,s) if i%2==0 else h(s,y);i//=2
print('changed file caught',y!=T[-1][0])
print('== same rule, one setting changed')
for name,ns,ew in(('steady',[.2],[.12]),('rush from one side',[.12,.36,.12],[.1,.06,.1])):
    for m in(5,10,15,20,30):
        v=[run(cars(s,ns,ew),(lambda q,g,s_,m=m:s_>=m and len(q[1-g])>len(q[g]))) for s in range(30)];print(name,'longest queue, green lasts at least',m,'s:',round(sum(v)/30,1))
