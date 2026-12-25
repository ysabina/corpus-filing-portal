"""Small directed graph with cycle rejection and topological order (no external graph library)."""

from collections import deque


class CycleError(ValueError):
    pass


class DiGraph:
    def __init__(self) -> None:
        self.succ: dict[str, set[str]] = {}
        self.pred: dict[str, set[str]] = {}

    def add_node(self, n: str) -> None:
        self.succ.setdefault(n, set())
        self.pred.setdefault(n, set())

    def add_edge(self, src: str, dst: str) -> None:
        self.add_node(src)
        self.add_node(dst)
        if src == dst or self.reaches(dst, src):
            raise CycleError(f"edge {src} -> {dst} would create a cycle")
        self.succ[src].add(dst)
        self.pred[dst].add(src)

    def reaches(self, a: str, b: str) -> bool:
        seen, stack = set(), [a]
        while stack:
            n = stack.pop()
            if n == b:
                return True
            if n in seen:
                continue
            seen.add(n)
            stack.extend(self.succ.get(n, ()))
        return False

    def topo_order(self, key=lambda n: n) -> list[str]:
        indeg = {n: len(p) for n, p in self.pred.items()}
        ready = deque(sorted((n for n, d in indeg.items() if d == 0), key=key))
        out = []
        while ready:
            n = ready.popleft()
            out.append(n)
            for m in sorted(self.succ[n], key=key):
                indeg[m] -= 1
                if indeg[m] == 0:
                    ready.append(m)
        if len(out) != len(indeg):
            raise CycleError("graph has a cycle")
        return out

    def unlocked(self, mastered: set[str]) -> set[str]:
        return {n for n, p in self.pred.items() if p <= mastered}
