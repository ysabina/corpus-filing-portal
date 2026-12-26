import re
from pathlib import Path

from corpus.challenges.tex import TEX

SRC = Path(__file__).parents[1] / "corpus/challenges/problems.py"
SKIP = {"$B$5 stays fixed when a formula is copied across", "NPV(rate, range) discounts the first cell by one period"}


def test_every_reference_formula_has_latex():
    formulas = set(re.findall(r'"formula": "([^"]+)"', SRC.read_text()))
    assert formulas - SKIP - set(TEX) == set()


def test_latex_braces_balance():
    for tex in TEX.values():
        assert tex.count("{") == tex.count("}"), tex
