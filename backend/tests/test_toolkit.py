import math

import pytest
from hypothesis import given
from hypothesis import strategies as st

from corpus.finance import toolkit as tk

rates = st.floats(0.001, 0.5)


def test_textbook_values():
    assert tk.pv(1000, 0.1, 2).value == pytest.approx(826.4463, abs=1e-4)
    assert tk.annuity_pv(100, 0.08, 10).value == pytest.approx(671.0081, abs=1e-4)
    assert tk.perpetuity_pv(5, 0.10, 0.05).value == pytest.approx(100)
    assert tk.bond_price(1000, 0.05, 0.05, 10).value == pytest.approx(1000, abs=1e-6)
    assert tk.capm(0.04, 1.2, 0.05).value == pytest.approx(0.10)
    assert tk.wacc(60, 40, 0.10, 0.05, 0.25).value == pytest.approx(0.6 * 0.10 + 0.4 * 0.05 * 0.75)
    assert tk.effective_annual_rate(0.12, 12).value == pytest.approx(0.126825, abs=1e-6)
    assert tk.loan_payment(10000, 0.01, 12).value == pytest.approx(888.4879, abs=1e-4)
    assert tk.break_even(2_000_000, 50, 30).value == pytest.approx(100_000)


def test_hamada_round_trip():
    r = tk.hamada_relever(1.2, 0.5, 0.5, 0.25)
    assert r.value == pytest.approx(1.2)
    assert r.extra["beta_unlevered"] == pytest.approx(1.2 / 1.375)


def test_irr_npv_consistency_and_errors():
    cfs = [-1000, 300, 400, 500]
    r = tk.irr(cfs).value
    assert tk.npv(r, cfs).value == pytest.approx(0, abs=1e-6)
    with pytest.raises(tk.ToolkitError):
        tk.irr([100, 200])
    with pytest.raises(tk.ToolkitError):
        tk.perpetuity_pv(5, 0.03, 0.05)
    with pytest.raises(tk.ToolkitError):
        tk.pv(100, -1.5, 2)


def test_dcf_parts_add_up():
    r = tk.dcf([100, 110, 120], 0.09, 0.02, net_debt=50, shares=10)
    assert r.value == pytest.approx(r.extra["pv_fcf"] + r.extra["pv_terminal"])
    assert r.extra["equity_value"] == pytest.approx(r.value - 50)
    assert r.extra["per_share"] == pytest.approx(r.extra["equity_value"] / 10)


@given(fv=st.floats(1, 1e9), r=rates, n=st.integers(0, 60))
def test_pv_fv_inverse(fv, r, n):
    assert tk.fv(tk.pv(fv, r, n).value, r, n).value == pytest.approx(fv, rel=1e-9)


@given(c=st.floats(0, 0.15), y=rates, years=st.integers(1, 30))
def test_ytm_inverts_price(c, y, years):
    p = tk.bond_price(1000, c, y, years).value
    assert tk.bond_ytm(p, 1000, c, years).value == pytest.approx(y, abs=1e-6)


@given(pmt=st.floats(1, 1e6), r=rates, n=st.integers(1, 100))
def test_annuity_equals_npv_of_payments(pmt, r, n):
    assert tk.annuity_pv(pmt, r, n).value == pytest.approx(tk.npv(r, [0] + [pmt] * n).value, rel=1e-9)
    assert not math.isnan(tk.annuity_pv(pmt, r, n, due=True).value)
