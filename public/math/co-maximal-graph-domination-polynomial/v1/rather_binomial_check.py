from math import comb, gcd


def choose(a, b):
    return comb(a, b) if 0 <= b <= a else 0


checks = 0
for n in range(2, 45):
    u = sum(gcd(a, n) == 1 for a in range(n))
    N = n - u
    B = [choose(n, k) - choose(N, k) for k in range(n + 1)]
    A = [B[k] + choose(N - 1, k - 1) for k in range(n + 1)]
    for k in range(1, n):
        assert B[k] ** 2 > A[k - 1] * A[k + 1], (n, k)
        checks += 1
print(checks)
