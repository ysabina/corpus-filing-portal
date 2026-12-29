import pytest

from corpus.careers.catalog import BY_ID as CAREERS
from corpus.challenges import markets_real as mr
from corpus.challenges.problems import BY_ID

REAL = ["fx-cross-dec26", "fx-var-dec26", "oil-crack-dec26", "oil-curve-2024", "oil-basis-dec26"]
FIC = ["eq-tca", "eq-beta-hedge", "eq-pairs"]


def _t(pid):
    return {x.label: x.expected for x in BY_ID[pid].builder(None).targets}


def test_snapshots_load_with_matching_hashes_and_known_values():
    _, fx = mr.h10()
    assert fx["2026-12-18"]["USDJPY"] == 161.67 and fx["2026-12-18"]["EURUSD"] == 1.0693
    _, _, spot = mr.eia("eia_spot_202612")
    assert spot["2026-12-22"]["wti"] == 86.64 and spot["2026-12-22"]["brent"] == 93.05
    _, _, fut = mr.eia("eia_futures_202403")
    assert fut["2024-04-05"]["cl1"] == 86.91


def test_tampered_snapshot_fails(tmp_path, monkeypatch):
    for ext in ("json", "csv"):
        (tmp_path / f"eia_spot_202612.{ext}").write_text((mr.DATA / f"eia_spot_202612.{ext}").read_text().replace("86.64", "86.65"))
    monkeypatch.setattr(mr, "DATA", tmp_path)
    with pytest.raises(ValueError):
        mr.eia("eia_spot_202612")


def test_real_problems_cite_official_sources_and_fictional_ones_say_so():
    for pid in REAL:
        s, b = BY_ID[pid], BY_ID[pid].builder(None)
        assert s.market_only and not s.fictional and "FICTIONAL" not in b.brief
        givens = [c for c in b.cells.values() if c.get("kind") == "given" and c.get("source", {}).get("url")]
        assert givens and all(c["source"]["url"].startswith(("https://www.federalreserve.gov/", "https://www.eia.gov/")) for c in givens)
    for pid in FIC:
        assert BY_ID[pid].fictional and BY_ID[pid].builder(None).brief.startswith("FICTIONAL")


def test_answers_reconcile():
    t = _t("fx-cross-dec26")
    assert t["EUR/JPY change rebuilt from the two legs"] == pytest.approx(t["EUR/JPY change"])
    b = _t("oil-basis-dec26")
    assert b["Hedged P&L (USD)"] == pytest.approx(b["Basis change times the cargo (USD)"])
    c = _t("oil-crack-dec26")
    assert c["3:2:1 crack spread ($/bbl) (B)"] == pytest.approx((2 * 2.347 * 42 + 3.824 * 42) / 3 - 86.72)
    v = _t("fx-var-dec26")
    assert v["Annualised volatility"] == pytest.approx(v["Daily volatility"] * 252 ** 0.5)
    e = _t("eq-beta-hedge")
    assert e["Hedged P&L (USD)"] == pytest.approx(e["Portfolio P&L (USD)"] + e["Futures P&L (USD)"])


def test_trader_careers_have_three_levels_covering_their_skills():
    for cid in ("rates-trader", "fx-trader", "commodities-trader", "equity-trader"):
        c = CAREERS[cid]
        assert len(c.levels) == 3
        assert c.skills == list(dict.fromkeys(p for _, ids in c.levels for p in ids))
        assert all(p in BY_ID for p in c.skills)


def test_every_reference_formula_has_latex():
    from corpus.challenges.problems import CATALOGUE
    from corpus.challenges.tex import TEX
    missing = []
    for s in CATALOGUE:
        try:
            b = s.builder(None)
        except Exception:  # company problems need a context; checked through the API test
            continue
        missing += [(s.id, r["formula"]) for r in b.reference if r["formula"] not in TEX]
    assert not missing, missing
