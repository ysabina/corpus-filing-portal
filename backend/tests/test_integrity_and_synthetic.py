from datetime import date

from hypothesis import given, settings
from hypothesis import strategies as st

from corpus.statements.integrity import run_checks
from corpus.statements.ratios import compute_ratios
from corpus.statements.selection import Cell
from corpus.synthetic.generator import SyntheticParams, generate


def table(company):
    return {(f["concept"], f["period_end"]): Cell(f["value"], i, "t", f["accession"],
                                                  f["filed_at"], "SYNTHETIC", "synthetic", False)
            for i, f in enumerate(company.facts)}


def periods(t):
    return sorted({d for (c, d) in t if c == "net_income"})


def test_same_seed_same_company():
    assert generate(SyntheticParams(seed=7)) == generate(SyntheticParams(seed=7))
    assert generate(SyntheticParams(seed=7)).cik != generate(SyntheticParams(seed=8)).cik


def test_synthetic_cik_cannot_collide_with_real():
    assert generate(SyntheticParams()).cik.startswith("SYN-")


@settings(max_examples=60, deadline=None)
@given(seed=st.integers(0, 10_000), growth=st.floats(-0.3, 0.5), gm=st.floats(0.05, 0.9),
       lev=st.floats(0, 3), dso=st.floats(0, 120), payout=st.floats(0, 1.2))
def test_synthetic_passes_every_check(seed, growth, gm, lev, dso, payout):
    co = generate(SyntheticParams(seed=seed, revenue_growth=growth, gross_margin=gm,
                                  debt_to_revenue=lev, dso=dso, payout_ratio=payout))
    t = table(co)
    results = run_checks(t, periods(t))
    assert not [r for r in results if r.status == "failed"], results


def test_check_detects_imbalance():
    t = table(generate(SyntheticParams()))
    d = periods(t)[-1]
    c = t[("total_assets", d)]
    t[("total_assets", d)] = Cell(c.value + 5e6, c.fact_id, c.raw_tag, c.accession,
                                  c.filed_at, c.form, c.source, False)
    failed = {r.name for r in run_checks(t, periods(t)) if r.status == "failed"}
    assert "assets_equal_liabilities_plus_equity" in failed


def test_missing_line_is_skipped_not_derived():
    t = table(generate(SyntheticParams()))
    for k in [k for k in t if k[0] == "total_liabilities"]:
        del t[k]
    res = [r for r in run_checks(t, periods(t)) if r.name == "assets_equal_liabilities_plus_equity"]
    assert all(r.status == "skipped" for r in res)


def test_dupont_equals_roe():
    t = table(generate(SyntheticParams()))
    p = periods(t)
    for d in p[1:]:
        rs = {r.key: r for r in compute_ratios(t, p)[d]}
        assert abs(rs["dupont_roe"].value - rs["roe"].value) < 1e-9
        assert rs["dupont_roe"].note == "matches ROE"
    assert date(2020, 12, 31) in p
