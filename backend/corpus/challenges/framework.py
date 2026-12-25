"""Problem framework: a problem is a small spreadsheet with locked givens and target cells.

Expected answers are computed in Python from stored facts. Solution formulas are written in
spreadsheet syntax so the learner can see how the answer is built; a test evaluates each
solution formula with the front-end engine and checks it equals the Python answer.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass, field

COLS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def col_letter(i: int) -> str:
    return COLS[i]


@dataclass
class Target:
    addr: str
    label: str
    expected: float
    fmt: str
    hint: str
    solution: str
    rel_tol: float = 0.005
    abs_tol: float = 0.0


@dataclass
class Health:
    label: str
    level: str  # good | watch | bad | info


@dataclass
class Interpretation:
    shows: str
    used_for: str
    decision: str
    health: Health
    why: list[str]


@dataclass
class Built:
    title: str
    brief: str
    cells: dict[str, dict]
    targets: list[Target]
    background: list[dict]
    reference: list[dict]
    interpret: Callable[[dict[str, float]], Interpretation]
    col_widths: list[int]
    context_rows: list[tuple[str, str]] = field(default_factory=list)  # compact facts for the assistant


class SheetBuilder:
    """Row-oriented builder. Column A holds labels; values start in column B."""

    def __init__(self, ncols: int = 2) -> None:
        self.cells: dict[str, dict] = {}
        self.rows: dict[str, int] = {}
        self.targets: list[Target] = []
        self.r = 0
        self.ncols = ncols
        self._pending: list[tuple[Target, str, int]] = []

    def _addr(self, row: int, col: int) -> str:
        return f"{col_letter(col)}{row + 1}"

    def header(self, label: str, cols: list[str] | None = None) -> None:
        self.cells[self._addr(self.r, 0)] = {"v": label, "kind": "section"}
        for i, c in enumerate(cols or []):
            self.cells[self._addr(self.r, i + 1)] = {"v": c, "kind": "header"}
        self.r += 1

    def blank(self) -> None:
        self.r += 1

    def note(self, text: str) -> None:
        self.cells[self._addr(self.r, 0)] = {"v": text, "kind": "note"}
        self.r += 1

    def given(self, key: str, label: str, values: list[float | None] | float, fmt: str,
              source: str = "", sources: list[dict | None] | None = None, bold: bool = False) -> None:
        vals = values if isinstance(values, list) else [values]
        self.rows[key] = self.r
        self.cells[self._addr(self.r, 0)] = {"v": label, "kind": "label", "bold": bold}
        for i, v in enumerate(vals):
            if v is None:
                continue
            src = (sources[i] if sources and i < len(sources) else None) or ({"note": source} if source else None)
            self.cells[self._addr(self.r, i + 1)] = {"v": v, "kind": "given", "fmt": fmt, "source": src}
        self.r += 1

    def target(self, key: str, label: str, expected: list[float] | float, fmt: str, hint: str,
               solution: str | list[str], bold: bool = False, rel_tol: float = 0.005, abs_tol: float | None = None,
               start_col: int = 1) -> None:
        exp = expected if isinstance(expected, list) else [expected]
        sols = solution if isinstance(solution, list) else [solution] * len(exp)
        self.rows[key] = self.r
        self.cells[self._addr(self.r, 0)] = {"v": label, "kind": "label", "bold": bold}
        tol = abs_tol if abs_tol is not None else (0.5 if fmt == "usd_m" else 1e-4)
        for i, e in enumerate(exp):
            col = start_col + i
            a = self._addr(self.r, col)
            t = Target(a, label if len(exp) == 1 else f"{label} ({col_letter(col)})", e, fmt, hint, "", rel_tol, tol)
            self.cells[a] = {"v": None, "kind": "target", "fmt": fmt, "bold": bold}
            self.targets.append(t)
            self._pending.append((t, sols[i], col))
        self.r += 1

    def resolve(self) -> None:
        """Replace {key} (same column), {key:B} (fixed column) and {key:-1} (offset) in solutions."""
        pat = re.compile(r"\{([a-z0-9_]+)(?::([A-Z]|-?\d+))?\}")
        for t, sol, col in self._pending:
            def rep(m: re.Match, col: int = col) -> str:
                row = self.rows[m.group(1)]
                spec = m.group(2)
                if spec is None:
                    c = col
                elif spec.isalpha():
                    c = COLS.index(spec)
                else:
                    c = col + int(spec)
                return self._addr(row, c)
            t.solution = pat.sub(rep, sol)

    def addr(self, key: str, col: int = 1) -> str:
        return self._addr(self.rows[key], col)


def check(target: Target, value: float | None) -> bool:
    if value is None:
        return False
    e = target.expected
    return abs(value - e) <= max(target.abs_tol, target.rel_tol * abs(e))


def fmt_value(v: float, fmt: str) -> str:
    if fmt == "usd_m":
        return f"{v:,.1f}"
    if fmt == "pct":
        return f"{v * 100:.2f}%"
    if fmt == "x":
        return f"{v:.2f}x"
    if fmt == "days":
        return f"{v:.1f} days"
    return f"{v:,.4f}"
