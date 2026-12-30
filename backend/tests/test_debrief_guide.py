"""The debrief guide: leading questions, worksheet numbers and a model answer from code."""

from corpus.careers import debrief
from corpus.careers.catalog import CASES


def test_guide_shapes_for_every_case():
    for cid, (_, k) in CASES.items():
        owns = debrief.sim_for(cid)["owns"]
        assert len(owns) >= 1 and k.options and k.decide()


def test_number_format():
    assert debrief._num(-15707.6, "num") == "-15,708"
    assert debrief._num(7.8538, "num") == "7.85"
    assert debrief._num(0.0525, "pct") == "5.25%"
    assert "\u2014" not in debrief._LEADS[0]


def test_unknown_case():
    import pytest
    with pytest.raises(debrief.DebriefError):
        debrief.guide(None, "nope", None)
