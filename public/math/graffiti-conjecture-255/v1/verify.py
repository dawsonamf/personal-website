"""Check the 11-vertex counterexample to Graffiti.pc Conjecture 255."""

from collections import Counter, deque
from itertools import combinations


# Vertex 0 is the hub, 1 through 5 are the clique, and i+5 subdivides 0--i.
vertices = range(11)
edges = [
    (1, 2), (1, 3), (1, 4), (1, 5), (2, 3),
    (2, 4), (2, 5), (3, 4), (3, 5), (4, 5),
    (1, 6), (2, 7), (3, 8), (4, 9), (5, 10),
    (0, 6), (0, 7), (0, 8), (0, 9), (0, 10),
]

neighbors = [set() for _ in vertices]
for u, v in edges:
    assert u < v and v not in neighbors[u]
    neighbors[u].add(v)
    neighbors[v].add(u)


def eccentricity(start):
    distances = {start: 0}
    queue = deque([start])
    while queue:
        u = queue.popleft()
        for v in neighbors[u]:
            if v not in distances:
                distances[v] = distances[u] + 1
                queue.append(v)
    if len(distances) != len(vertices):
        raise ValueError("The graph is disconnected.")
    return max(distances.values())


eccentricities = [eccentricity(v) for v in vertices]
center_size = eccentricities.count(min(eccentricities))
edge_sizes = Counter(len(neighbors[u] | neighbors[v]) for u, v in edges)
max_edge_size = max(edge_sizes)

for size in range(len(vertices) + 1):
    minimum_sets = [
        group for group in combinations(vertices, size)
        if all(adjacent.intersection(group) for adjacent in neighbors)
    ]
    if minimum_sets:
        break

lhs = size * max_edge_size
rhs = 2 * center_size
print(f"Vertices = {len(vertices)}, edges = {len(edges)}")
print(f"Eccentricities = {eccentricities}, centers = {center_size}")
print(f"Edge neighborhood size -> number of edges = {dict(edge_sizes)}")
print(f"Total domination number = {size}, minimum sets = {minimum_sets}")
print(f"Conjectured inequality: {size} * {max_edge_size} >= 2 * {center_size}")
if lhs >= rhs:
    raise SystemExit("The computed values satisfy the conjectured inequality.")
assert set(eccentricities) == {2} and edge_sizes == {7: 20}
assert size == 3 and (0, 1, 6) in minimum_sets
print(f"Counterexample verified: {lhs} < {rhs}.")
