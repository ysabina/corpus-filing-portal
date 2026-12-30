"""Theory before the sheet, and answer options that cannot be guessed by length."""

from fastapi.testclient import TestClient

from corpus.learning import reasoning as rz
from corpus.learning import theory


def _balanced(opts, right=0):
    others = [len(o) for i, o in enumerate(opts) if i != right]
    return max(others) >= 0.8 * len(opts[right])


def test_every_concept_has_theory():
    assert set(theory.THEORY) == set(rz.CONCEPTS)
    for cid in rz.CONCEPTS:
        t = theory.public(cid)
        assert len(t["idea"]) >= 2 and len(t["build"]) >= 3 and len(t["pitfalls"]) >= 2
        assert len(t["recall"]) >= 2 and t["example"]["steps"]


def test_worked_examples_are_computed():
    t = theory.public("dcf")["example"]["steps"]
    assert t[-1]["value"] == "82.98%"
    assert theory.public("margin")["example"]["steps"][1]["value"] == "36.00%"


def test_no_option_set_gives_away_the_answer_by_length():
    bad = []
    for cid, c in rz.CONCEPTS.items():
        for name, q in [("frame", c["frame"]), ("choose", c["choose"])] + [(f"q{i}", q) for i, q in enumerate(c["quiz"])]:
            if not _balanced(q["options"], q["answer"]):
                bad.append(f"{cid}.{name}")
        for i, q in enumerate(theory.THEORY[cid]["recall"]):
            if not _balanced(q["options"], q["answer"]):
                bad.append(f"{cid}.recall{i}")
    assert not bad, bad


def test_right_answer_is_longest_no_more_often_than_chance():
    longest = total = 0
    for c in rz.CONCEPTS.values():
        for q in [c["frame"], c["choose"], *c["quiz"]]:
            n = [len(o) for o in q["options"]]
            total += 1
            longest += n[q["answer"]] == max(n) and n.count(max(n)) == 1
    assert longest / total < 0.5


def test_recall_is_checked_on_the_server():
    from corpus.api.main import app
    c = TestClient(app)
    r = rz.public("wacc")["theory"]["recall"][0]
    right = rz.check("wacc", "recall:0", r["options"].index(theory.THEORY["wacc"]["recall"][0]["options"][0]))
    assert right["correct"]
    wrong = next(i for i, o in enumerate(r["options"]) if o != theory.THEORY["wacc"]["recall"][0]["options"][0])
    assert not rz.check("wacc", "recall:0", wrong)["correct"]
    x = c.post("/v1/reasoning/wacc/check", json={"part": "recall:9", "choice": 0}, headers={"X-Corpus": "1"})
    assert x.status_code == 400
