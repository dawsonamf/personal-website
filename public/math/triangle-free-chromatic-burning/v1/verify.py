"""Exhaust the colorings and the legal burning schedules of the Grötzsch graph."""
from itertools import combinations


neighbors = [set() for _ in range(11)]
for i in range(5):
    j = (i + 1) % 5
    for a, b in [(i, j), (i, j + 5), (i + 5, j), (i + 5, 10)]:
        neighbors[a].add(b)
        neighbors[b].add(a)


def colorable(palette, colors=()):
    i = len(colors)
    if i == len(neighbors):
        return True
    used = {colors[j] for j in neighbors[i] if j < i}
    return any(colorable(palette, colors + (c,)) for c in range(palette) if c not in used)


def burns(rounds, lit=frozenset()):
    if len(lit) == len(neighbors):
        return True
    if rounds == 0:
        return False
    spread = lit.union(*(neighbors[v] for v in lit))
    return any(burns(rounds - 1, spread | {v}) for v in range(11) if v not in lit)


triangles = sum(b in neighbors[a] and c in neighbors[a] and c in neighbors[b]
                for a, b, c in combinations(range(11), 3))
chi = next(k for k in range(1, 12) if colorable(k))
burning = next(k for k in range(1, 12) if burns(k))
print(f"triangles={triangles}, chromatic_number={chi}, burning_number={burning}")
