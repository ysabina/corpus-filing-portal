"""Deterministic driver-based forecast, DCF valuation and point-in-time backtest.

Drivers are computed from reported facts. No filing text is parsed yet, so every
driver is labelled "no filing support" until the passage-citation step is built.
"""

import statistics
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy.orm import Session

from corpus.finance import toolkit as tk
from corpus.statements.selection import FactTable, fiscal_year_ends, load_facts

NOTICE = "Educational forecast, not investment advice."
DRIVER_KEYS = ("revenue_growth", "operating_margin", "tax_rate", "da_pct", "capex_pct", "nwc_pct")


class ForecastError(ValueError):
    pass


@dataclass
class Driver:
    key: str
    label: str
    value: float
    basis: str
    history: list[tuple[str, float]]
    spread: float = 0.0  # one standard deviation, used for the range
    support: str = "no filing support"
    overridden: bool = False


@dataclass
class Forecast:
    base_year: str
    drivers: dict[str, Driver]
    years: list[str]
    rows: dict[str, dict[str, list[float]]]  # scenario -> line -> values
    valuation: dict
    assumptions: dict
    history: dict[str, list[tuple[str, float | None]]]
    notes: list[str] = field(default_factory=list)


def _v(facts: FactTable, c: str, d: date) -> float | None:
    cell = facts.get((c, d))
    return cell.value if cell else None


def _need(facts: FactTable, c: str, d: date) -> float:
    v = _v(facts, c, d)
    if v is None:
        raise ForecastError(f"cannot forecast: {c.replace('_', ' ')} not reported for FY{d.year}")
    return v


def compute_drivers(facts: FactTable, periods: list[date], window: int = 3) -> dict[str, Driver]:
    if len(periods) < window + 1:
        raise ForecastError(f"need at least {window + 1} fiscal years of history")
    recent = periods[-(window + 1):]
    fy = lambda d: f"FY{d.year}"  # noqa: E731
    growth = [(fy(b), _need(facts, "revenue", b) / _need(facts, "revenue", a) - 1)
              for a, b in zip(recent, recent[1:], strict=False)]
    span = f"{fy(recent[1])} to {fy(recent[-1])}"

    def ratio(num: str, den: str, sign: float = 1.0) -> list[tuple[str, float]]:
        return [(fy(d), sign * _need(facts, num, d) / _need(facts, den, d)) for d in recent[1:]]

    proxy = any(_v(facts, "operating_income", d) is None for d in recent[1:])
    if proxy:  # labelled fallback, never silent
        margins = [(fy(d), (_need(facts, "pretax_income", d) + (_v(facts, "interest_expense", d) or 0.0))
                    / _need(facts, "revenue", d)) for d in recent[1:]]
    else:
        margins = ratio("operating_income", "revenue")
    taxes = [(k, min(max(v, 0.0), 0.5)) for k, v in ratio("income_tax", "pretax_income")]
    da = ratio("depreciation", "revenue")
    capex = ratio("capex", "revenue", -1.0)
    last = recent[-1]
    nwc = (_need(facts, "receivables", last) + (_v(facts, "inventory", last) or 0.0)
           - _need(facts, "accounts_payable", last))
    nwc_hist = [(fy(last), nwc / _need(facts, "revenue", last))]

    def mk(key, label, hist, basis):
        vals = [v for _, v in hist]
        return Driver(key, label, statistics.fmean(vals), basis, hist,
                      statistics.pstdev(vals) if len(vals) > 1 else 0.0)

    return {
        "revenue_growth": mk("revenue_growth", "Revenue growth", growth, f"Mean annual growth, {span}"),
        "operating_margin": mk("operating_margin", "Operating margin", margins,
                               f"Mean, {span}" + (" (operating income not reported: proxy = pretax income"
                                                  " + interest expense)" if proxy else "")),
        "tax_rate": mk("tax_rate", "Tax rate", taxes, f"Mean effective rate, {span}, clamped to 0-50%"),
        "da_pct": mk("da_pct", "D&A / revenue", da, f"Mean, {span}"),
        "capex_pct": mk("capex_pct", "Capex / revenue", capex, f"Mean, {span}"),
        "nwc_pct": mk("nwc_pct", "Net working capital / revenue", nwc_hist,
                      f"(Receivables + inventory - payables) / revenue, {fy(last)}"),
    }


def project(base_revenue: float, base_nwc: float, d: dict[str, float], years: int) -> dict[str, list[float]]:
    rows: dict[str, list[float]] = {k: [] for k in
                                    ("revenue", "ebit", "taxes", "nopat", "da", "capex", "delta_nwc", "fcff")}
    rev, nwc = base_revenue, base_nwc
    for _ in range(years):
        rev = rev * (1 + d["revenue_growth"])
        ebit = rev * d["operating_margin"]
        taxes = ebit * d["tax_rate"]
        new_nwc = rev * d["nwc_pct"]
        da, capex = rev * d["da_pct"], rev * d["capex_pct"]
        dn = new_nwc - nwc
        fcff = ebit - taxes + da - capex - dn
        for k, v in zip(rows, (rev, ebit, taxes, ebit - taxes, da, capex, dn, fcff), strict=True):
            rows[k].append(v)
        nwc = new_nwc
    return rows


def build_forecast(facts: FactTable, periods: list[date], years: int = 5, wacc: float = 0.08,
                   terminal_growth: float = 0.025, overrides: dict[str, float] | None = None) -> Forecast:
    if not 1 <= years <= 10:
        raise ForecastError("years must be between 1 and 10")
    drivers = compute_drivers(facts, periods)
    for k, v in (overrides or {}).items():
        if k not in drivers:
            raise ForecastError(f"unknown driver {k}")
        drivers[k].value, drivers[k].overridden, drivers[k].support = v, True, "learner override (hypothetical)"
    last = periods[-1]
    base_rev = _need(facts, "revenue", last)
    base_nwc = drivers["nwc_pct"].history[-1][1] * base_rev
    base = {k: dr.value for k, dr in drivers.items()}
    # Range: growth and margin shifted by one historical standard deviation.
    g_sd = max(drivers["revenue_growth"].spread, 0.01)
    m_sd = max(drivers["operating_margin"].spread, 0.005)
    low = base | {"revenue_growth": base["revenue_growth"] - g_sd, "operating_margin": base["operating_margin"] - m_sd}
    high = base | {"revenue_growth": base["revenue_growth"] + g_sd, "operating_margin": base["operating_margin"] + m_sd}
    rows = {name: project(base_rev, base_nwc, dv, years) for name, dv in
            (("low", low), ("base", base), ("high", high))}

    cash = _v(facts, "cash", last) or 0.0
    debt = _v(facts, "long_term_debt", last)
    notes = [NOTICE]
    if debt is None:
        notes.append("Long-term debt not reported as one line; net debt uses cash only.")
    net_debt = (debt or 0.0) - cash
    valuation = {}
    for name in rows:
        r = tk.dcf(rows[name]["fcff"], wacc, terminal_growth, net_debt)
        valuation[name] = r.extra | {"steps": r.steps}
    hist_keys = ("revenue", "operating_income", "net_income", "cfo", "capex")
    history = {k: [(f"FY{d.year}", _v(facts, k, d)) for d in periods[-5:]] for k in hist_keys}
    return Forecast(f"FY{last.year}", drivers, [f"FY{last.year + i}" for i in range(1, years + 1)], rows,
                    valuation, {"wacc": wacc, "terminal_growth": terminal_growth, "net_debt": net_debt,
                                "wacc_support": "learner assumption, not from a filing"}, history, notes)


def smape(forecast: list[float], actual: list[float]) -> float:
    pairs = [(f, a) for f, a in zip(forecast, actual, strict=True) if abs(f) + abs(a) > 0]
    return statistics.fmean(2 * abs(f - a) / (abs(f) + abs(a)) for f, a in pairs) if pairs else 0.0


def mean_growth(facts: FactTable, periods: list[date], window: int = 3) -> float | None:
    recent = periods[-(window + 1):]
    revs = [_v(facts, "revenue", d) for d in recent]
    if len(recent) < window + 1 or any(r is None or r == 0 for r in revs):
        return None
    return statistics.fmean(b / a - 1 for a, b in zip(revs, revs[1:], strict=False))  # type: ignore[operator]


def backtest(session: Session, entity_id: int, horizon: int = 3, today: date | None = None) -> dict:
    """Forecast revenue from facts filed by each cutoff, then score against later filings."""
    today = today or date.today()
    latest = load_facts(session, entity_id, today)
    all_periods = fiscal_year_ends(latest, limit=100)
    actual = {d: latest[("revenue", d)].value for d in all_periods if ("revenue", d) in latest}
    rows, scores = [], {"model": [], "last_growth": [], "naive": []}
    for i, cut in enumerate(all_periods):
        future = all_periods[i + 1:i + 1 + horizon]
        if len(future) < horizon or i < 3:
            continue
        cutoff = cut + timedelta(days=120)  # 10-K filed; next year's 10-K not yet filed
        facts = load_facts(session, entity_id, cutoff)
        periods = [d for d in fiscal_year_ends(facts, limit=100) if d <= cut]
        g_model = mean_growth(facts, periods)
        if g_model is None:
            continue
        base = facts[("revenue", periods[-1])].value
        prev = facts.get(("revenue", periods[-2]))
        g_last = base / prev.value - 1 if prev else 0.0
        fc = {"model": [base * (1 + g_model) ** h for h in range(1, horizon + 1)],
              "last_growth": [base * (1 + g_last) ** h for h in range(1, horizon + 1)],
              "naive": [base] * horizon}
        act = [actual[d] for d in future if d in actual]
        if len(act) < horizon:
            continue
        row = {"cutoff": cutoff.isoformat(), "base_year": f"FY{cut.year}",
               "years": [f"FY{d.year}" for d in future], "actual": act}
        for k, v in fc.items():
            s = smape(v, act)
            scores[k].append(s)
            row[k] = {"forecast": v, "smape": s}
        rows.append(row)
    summary = {k: (statistics.fmean(v) if v else None) for k, v in scores.items()}
    if summary["model"] is None:
        verdict = "Not enough history to backtest."
    else:
        beaten = [n for n, label in (("last_growth", "last year's growth carried forward"), ("naive", "the naive no-change forecast"))
                  if summary[n] is not None and summary["model"] >= summary[n]]
        verdict = ("The model beats both baselines on average sMAPE." if not beaten else
                   "The model does not beat " + " or ".join(
                       "last year's growth carried forward" if b == "last_growth" else "the naive no-change forecast" for b in beaten)
                   + " on average sMAPE.")
    return {"horizon": horizon, "metric": "sMAPE (lower is better)", "rows": rows, "summary": summary,
            "verdict": verdict,
            "baselines": {"last_growth": "Last year's growth carried forward",
                          "naive": "Naive (no change). For annual data this is the seasonal naive forecast."},
            "notice": NOTICE}
