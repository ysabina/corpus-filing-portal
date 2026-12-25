"""Series for the company picture. Each chart unlocks when its problem is solved."""

from datetime import date

from sqlalchemy.orm import Session

from corpus.forecast.engine import ForecastError, build_forecast
from corpus.statements.selection import fiscal_year_ends, load_facts


def picture(session: Session, entity_id: int, as_of: date) -> dict:
    f = load_facts(session, entity_id, as_of)
    ps = fiscal_year_ends(f, 100)
    recent = ps[-6:]
    v = lambda c, d: (f[(c, d)].value / 1e6) if (c, d) in f else None  # noqa: E731
    fy = lambda d: f"FY{d.year}"  # noqa: E731

    def ratio(n, dd, d, scale=1.0):
        a, b = v(n, d), v(dd, d)
        return a / b * scale if a is not None and b not in (None, 0) else None

    def avg(c, i):
        if i == 0:
            return None
        a, b = v(c, recent[i]), v(c, recent[i - 1])
        return (a + b) / 2 if a is not None and b is not None else None

    rows = []
    for i, d in enumerate(recent):
        aa, ae = avg("total_assets", i), avg("total_equity", i)
        ni, rev, cfo, capex = v("net_income", d), v("revenue", d), v("cfo", d), v("capex", d)
        oi, da, intr, ltd, cash = v("operating_income", d), v("depreciation", d), v("interest_expense", d), v("long_term_debt", d), v("cash", d)
        ebitda = oi + da if oi is not None and da is not None else None
        rows.append({
            "year": fy(d), "revenue": rev, "net_income": ni,
            "gross_margin": ratio("gross_profit", "revenue", d) or (((rev - v("cost_of_revenue", d)) / rev) if rev and v("cost_of_revenue", d) is not None else None),
            "operating_margin": ratio("operating_income", "revenue", d),
            "cfo": cfo, "capex": capex, "fcf": cfo + capex if cfo is not None and capex is not None else None,
            "cash": v("cash_incl_restricted", d) or v("cash", d),
            "dso": ratio("receivables", "revenue", d, 365), "dio": ratio("inventory", "cost_of_revenue", d, 365), "dpo": ratio("accounts_payable", "cost_of_revenue", d, 365),
            "net_margin": ni / rev if ni is not None and rev else None,
            "asset_turnover": rev / aa if rev and aa else None, "equity_multiplier": aa / ae if aa and ae else None,
            "roe": ni / ae if ni is not None and ae else None,
            "accruals": (ni - cfo) / aa if ni is not None and cfo is not None and aa else None,
            "net_leverage": (ltd - cash) / ebitda if ltd is not None and cash is not None and ebitda else None,
            "coverage": ebitda / intr if ebitda and intr else None,
        })
    for r in rows:
        if r["dso"] is not None and r["dpo"] is not None:
            r["ccc"] = r["dso"] + (r["dio"] or 0) - r["dpo"]
    fc = None
    try:
        out = build_forecast(f, ps)
        fc = {"years": out.years, "low": [x / 1e6 for x in out.rows["low"]["revenue"]], "base": [x / 1e6 for x in out.rows["base"]["revenue"]],
              "high": [x / 1e6 for x in out.rows["high"]["revenue"]],
              "valuation": {k: out.valuation["base"][k] / 1e6 for k in ("pv_fcf", "pv_terminal", "enterprise_value", "equity_value")}}
    except ForecastError:
        pass
    return {"rows": rows, "forecast": fc}
