# Separate check: Bellman-Ford style relaxation over all streets, no priority order
import json,math
D=json.load(open('maps.json'));bad=0;n=0;none=0
for m in D:
    P=m['P'];INF=1e18
    def bf(src):
        d=[INF]*len(P);d[src]=0;ch=True
        while ch:
            ch=False
            for a,b in m['E']:
                w=math.sqrt((P[a][0]-P[b][0])**2+(P[a][1]-P[b][1])**2)
                if d[a]+w<d[b]-1e-12:d[b]=d[a]+w;ch=True
                if d[b]+w<d[a]-1e-12:d[a]=d[b]+w;ch=True
        return d
    d=bf(m['home']);g=m['goal']
    if d[g]>=INF:
        none+=1;bad+=m['a'] is not None or m['b'] is not None;continue
    S={frozenset(e) for e in m['E']};n+=1
    for r in(m['a'],m['b']):
        p=r['path'];L=sum(math.dist(P[x],P[y]) for x,y in zip(p,p[1:]))
        good=p[0]==m['home'] and p[-1]==g and all(frozenset(e) in S for e in zip(p,p[1:])) and abs(L-d[g])<1e-6 and abs(r['length']-d[g])<1e-6 and len(set(r['checked']))==len(r['checked'])
        bad+=not good
    # left: checked corners are exactly those nearer to home than college; right never leaves that rule
    bad+=set(m['a']['checked'])!={i for i in range(len(P)) if d[i]<=d[g]+1e-9}
    dd=[d[i] for i in m['a']['checked']];bad+=any(x>y+1e-9 for x,y in zip(dd,dd[1:]))
    bad+=any(d[i]+math.dist(P[i],P[g])>d[g]+1e-6 for i in m['b']['checked'])
    bad+=not set(m['b']['checked'])<=set(m['a']['checked'])
    bad+=m['a']['path']!=m['b']['path']
print('maps',len(D),'with a route',n,'without',none,'failures',bad)
