"""Quiz questions whose answer keys are computed in code and verified before serving."""

import hashlib
import random
from collections.abc import Callable
from dataclasses import dataclass


def money(v: float) -> str:
    m = v / 1e6
    s = f"{abs(m):,.0f}" if abs(m) >= 10 else f"{abs(m):,.1f}"
    return f"-${s}m" if m < 0 else f"${s}m"


def pct(v: float) -> str:
    return f"{v * 100:.1f}%"


def days(v: float) -> str:
    return f"{v:.1f} days"


def times(v: float) -> str:
    return f"{v:.2f}x"


def num(v: float) -> str:
    return f"{v:,.2f}"


class QuizKeyError(ValueError):
    pass


@dataclass
class Question:
    id: str
    prompt: str
    compute: Callable[[], float]  # recomputes the answer from facts
    fmt: Callable[[float], str]
    distractors: list[float]       # common-mistake values, computed in code
    explanation: str
    options: list[str] | None = None
    answer_index: int | None = None

    def build(self, salt: str) -> "Question":
        key = self.compute()
        correct = self.fmt(key)
        opts = [correct]
        for d in self.distractors:
            s = self.fmt(d)
            if s not in opts:
                opts.append(s)
        k = 1
        while len(opts) < 4:  # pad with scaled values if mistakes collide
            s = self.fmt(key * (1 + 0.25 * k) if key else 0.1 * k)
            if s not in opts:
                opts.append(s)
            k += 1
        opts = opts[:4]
        rng = random.Random(hashlib.sha256((salt + self.id).encode()).hexdigest())
        rng.shuffle(opts)
        self.options, self.answer_index = opts, opts.index(correct)
        return self

    def verify(self) -> None:
        """Checker: recompute the key independently and confirm it matches the stored option."""
        if self.options is None or self.answer_index is None:
            raise QuizKeyError(f"{self.id}: not built")
        if self.options[self.answer_index] != self.fmt(self.compute()):
            raise QuizKeyError(f"{self.id}: answer key does not match recomputed value")
        if len(set(self.options)) != len(self.options):
            raise QuizKeyError(f"{self.id}: duplicate options")

    def public(self) -> dict:
        return {"id": self.id, "prompt": self.prompt, "options": self.options}
