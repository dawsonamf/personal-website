from itertools import product


def example(t):
    graph = [set() for _ in range(2*t+3)]
    for v in range(2, t+2):
        for hub in (0, 1):
            graph[hub].add(v)
            graph[v].add(hub)
    previous = 0
    for v in range(t+2, 2*t+3):
        graph[previous].add(v)
        graph[v].add(previous)
        previous = v
    return graph


def burns(graph, ignitions):
    burned = set()
    for v in ignitions:
        if v in burned:
            return False
        burned = burned.union({v}, *(graph[w] for w in burned))
    return len(burned) == len(graph)


graph = example(6)
degrees = sorted(map(len, graph), reverse=True)
n = len(graph)
slater = next(j for j in range(1, n+1) if j+sum(degrees[:j]) >= n)
counts = [sum(burns(graph, s) for s in product(range(n), repeat=k)) for k in (1, 2, 3)]
assert slater == 2 and counts == [0, 0, 0]
assert burns(graph, (0, 1, 12, 14))
print(n, degrees, slater, counts)
