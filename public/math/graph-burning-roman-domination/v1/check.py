"""Check both bounds directly on all labeled isolate-free graphs of orders 2 to 6."""

from itertools import combinations, product


def labelings(order, max_label):
    ordered = []
    for labels in product(range(max_label + 1), repeat=order):
        masks = [0] * 4
        for vertex, label in enumerate(labels):
            masks[label] |= 1 << vertex
        ordered.append((sum(labels), *masks))
    return sorted(ordered)


def neighborhood_tables(neighbors):
    size = 1 << len(neighbors)
    once = [0] * size
    twice = [0] * size
    for vertices in range(1, size):
        bit = vertices & -vertices
        rest = vertices ^ bit
        added = neighbors[bit.bit_length() - 1]
        once[vertices] = once[rest] | added
        twice[vertices] = twice[rest] | (once[rest] & added)
    return once, twice


def burning_number(neighbors, once):
    full = (1 << len(neighbors)) - 1
    possible = {0}
    for round_number in range(1, len(neighbors) + 1):
        possible = {
            burned | once[burned] | (1 << source)
            for burned in possible
            for source in range(len(neighbors))
            if not burned & (1 << source)
        }
        if full in possible:
            return round_number
    raise AssertionError("igniting every vertex must suffice")


def check_order(order):
    edges = list(combinations(range(order), 2))
    roman = labelings(order, 2)
    double_roman = labelings(order, 3)
    checked = 0
    for edge_set in range(1 << len(edges)):
        neighbors = [0] * order
        for index, (u, v) in enumerate(edges):
            if edge_set & (1 << index):
                neighbors[u] |= 1 << v
                neighbors[v] |= 1 << u
        if 0 in neighbors:
            continue
        once, twice = neighborhood_tables(neighbors)
        burning = burning_number(neighbors, once)
        roman_weight = next(
            weight for weight, zeros, _, twos, _ in roman
            if not zeros & ~once[twos]
        )
        double_weight = next(
            weight for weight, zeros, ones, twos, threes in double_roman
            if not zeros & ~(once[threes] | twice[twos])
            and not ones & ~(once[twos] | once[threes])
        )
        assert 2 * (burning - 1) <= roman_weight, (order, edge_set)
        assert 3 * (burning - 1) <= double_weight, (order, edge_set)
        checked += 1
    return checked


if __name__ == "__main__":
    for order in range(2, 7):
        print(f"order {order}: {check_order(order)} labeled graphs passed")
