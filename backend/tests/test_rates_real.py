
import pytest

from corpus.challenges import rates_real
from corpus.challenges.problems import BY_ID


def test_snapshot_matches_official_columns_and_hash():
    meta, rows = rates_real.load()
    assert meta["url"].startswith("https://home.treasury.gov/") and len(meta["sha256"]) == 64
    assert rows["12/24/2026"]["10 Yr"] == 5.04 and rows["12/15/2026"]["2 Yr"] == 4.67


def test_tampered_snapshot_is_rejected(tmp_path, monkeypatch):
    src = rates_real.DATA
    (tmp_path / "x.json").write_text((src / f"{rates_real.SNAP}.json").read_text())
    (tmp_path / "x.csv").write_text((src / f"{rates_real.SNAP}.csv").read_text().replace("5.04", "5.05"))
    monkeypatch.setattr(rates_real, "DATA", tmp_path)
    with pytest.raises(ValueError):
        rates_real.load("x")


def test_every_yield_given_cites_treasury_and_answers_reconcile():
    spec = BY_ID["ust-flattener-dec26"]
    assert spec.market_only and not spec.fictional
    b = spec.builder(None)
    givens = [c for c in b.cells.values() if c.get("kind") == "given" and c["fmt"] == "pct"]
    assert len(givens) == 4 and all(c["source"]["url"].startswith("https://home.treasury.gov/") for c in givens)
    t = {x.label: x.expected for x in b.targets}
    # A DV01-neutral hedge leaves only spread risk: hedged P&L = -position DV01 x change in 2s10s.
    assert t["P&L, hedged position (long 10-year, short 2-year)"] == pytest.approx(-10 * t["10-year DV01 per 1m face (USD)"] * t["Change in 2s10s (bp)"])
    assert t["2s10s spread (bp) (C)"] == pytest.approx(19.0)


def test_par_duration_matches_cash_flow_sum():
    y, n = 0.0484, 10
    cfs = [(k / 2, (y / 2 + (k == 2 * n)) / (1 + y / 2) ** k) for k in range(1, 2 * n + 1)]
    mac = sum(tt * pv for tt, pv in cfs) / sum(pv for _, pv in cfs)
    assert rates_real.par_mod_duration(y, n) == pytest.approx(mac / (1 + y / 2), rel=1e-9)


def test_steepener_reconciles_and_is_short_convexity():
    b = BY_ID["ust-10s30s-dec26"].builder(None)
    t = {x.label: x.expected for x in b.targets}
    assert t["10s30s spread (bp) (B)"] == pytest.approx(34) and t["10s30s spread (bp) (C)"] == pytest.approx(40)
    # A bond priced at its own yield is at par.
    assert rates_real.bond_price(0.0508, 0.0508, 10) == pytest.approx(100)
    # DV01-neutral: both legs carry the same dollar risk at entry.
    assert 10 * t["10-year DV01 per 1m face (USD)"] == pytest.approx(t["30-year face to sell (millions)"] * t["30-year DV01 per 1m face (USD)"])
    gap = t["Full revaluation less the DV01 estimate (USD)"]
    assert gap < 0 and abs(gap) < 0.05 * t["Steepener P&L, full revaluation (USD)"]


def test_2s5s_stop_gaps_through_and_stays_out():
    b = BY_ID["ust-2s5s-dec26"].builder(None)
    t = {x.label: x.expected for x in b.targets}
    flags = [x.expected for x in b.targets if x.label.startswith("Stopped out?")]
    assert flags == sorted(flags) and flags[0] == 0 and flags[-1] == 1  # never re-enters
    assert t["Business days from entry to stop-out"] == 4  # 3 Dec entry, stop fires on 9 Dec
    assert t["Realised P&L with the stop (USD)"] < t["P&L if held to 24 Dec 2026 (USD)"] < -40_000
    assert t["Realised P&L with the stop (USD)"] == pytest.approx(-6 * t["Trade DV01: dollars per bp of steepening"])
    assert t["Worst mark during the period (USD)"] == pytest.approx(-8 * t["Trade DV01: dollars per bp of steepening"])
