def first_repeat(seed, modulus):
    seen = set()
    x = seed % modulus
    while x not in seen:
        seen.add(x)
        x = (x*x + 1) % modulus
    return len(seen)

for n in range(6):
    modulus = 10**n
    times = {first_repeat(x, modulus) for x in range(modulus)}
    first, last = min(times), max(times)
    assert times == set(range(first, last + 1))
    print(n, first, last, len(times), first_repeat(4, modulus))
for n in range(2, 101):
    assert first_repeat(4, 10**n) == 3*n + 3
