from math import comb,gcd
from fractions import Fraction
from itertools import combinations
def C(n,k): return comb(n,k) if 0<=k<=n else 0
def phi(n):return sum(gcd(i,n)==1 for i in range(n))
def bands(n,u):
    N=n-u
    B=[C(n,j)-C(N,j) for j in range(n+1)]
    E=[C(N-1,j-1) for j in range(n+1)]
    return B,E
exc=[]
for n in range(2,216):
    u=phi(n)
    if u>=3 and C(u,2)>=3*(n-u):continue
    B,E=bands(n,u)
    margins=[B[k]**2-(B[k-1]+E[k-1])*(B[k+1]+E[k+1]) for k in range(1,n)]
    exc.append((n,u,min(margins),margins.index(min(margins))+1))
print(exc)
for n in range(2,17):
    u=phi(n); B,E=bands(n,u)
    by=[0]*(n+1)
    adj=[sum(1<<b for b in range(n) if gcd(gcd(a,b),n)==1 or b==a) for a in range(n)]
    for mask in range(1<<n):
        if all(mask&m for m in adj):
            by[mask.bit_count()]+=1
    assert all(B[k]<=by[k]<=B[k]+E[k] for k in range(n+1))
    assert all(by[k]*by[k]>=by[k-1]*by[k+1] for k in range(1,n))
print('independent exact enumeration n≤16 passed')
