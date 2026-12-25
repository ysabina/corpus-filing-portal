"""Ratio graph (pilot): every ratio is computed in code from selected facts and traces to them."""

from dataclasses import dataclass
from datetime import date

from corpus.statements.selection import FactTable


@dataclass(frozen=True)
class RatioValue:
    key: str
    label: str
    formula: str
    value: float | None
    inputs: dict[str, int]  # concept@period -> fact id
    note: str = ""
    fmt: str = "pct"


def _avg(facts: FactTable, c: str, d: date, prior: date | None):
    cur = facts.get((c, d))
    prev = facts.get((c, prior)) if prior else None
    if cur is None or prev is None:
        return None, {}
    return (cur.value + prev.value) / 2, {f"{c}@{d}": cur.fact_id, f"{c}@{prior}": prev.fact_id}


def compute_ratios(facts: FactTable, periods: list[date]) -> dict[date, list[RatioValue]]:
    out: dict[date, list[RatioValue]] = {}
    for i, d in enumerate(periods):
        prior = periods[i - 1] if i > 0 else None
        cell = lambda c: facts.get((c, d))  # noqa: E731
        res: list[RatioValue] = []

        def simple(key, label, num, den, formula, fmt="pct"):
            n, dn = cell(num), cell(den)
            if n is None or dn is None or dn.value == 0:
                res.append(RatioValue(key, label, formula, None, {}, "input not reported", fmt))
                return None
            v = n.value / dn.value
            res.append(RatioValue(key, label, formula, v,
                                  {f"{num}@{d}": n.fact_id, f"{den}@{d}": dn.fact_id}, "", fmt))
            return v

        simple("gross_margin", "Gross margin", "gross_profit", "revenue", "gross_profit / revenue")
        simple("operating_margin", "Operating margin", "operating_income", "revenue",
               "operating_income / revenue")
        nm = simple("net_margin", "Net margin", "net_income", "revenue", "net_income / revenue")
        simple("current_ratio", "Current ratio", "current_assets", "current_liabilities",
               "current_assets / current_liabilities", "x")
        simple("effective_tax_rate", "Effective tax rate", "income_tax", "pretax_income",
               "income_tax / pretax_income")

        avg_a, ia = _avg(facts, "total_assets", d, prior)
        avg_e, ie = _avg(facts, "total_equity", d, prior)
        rev, ni = cell("revenue"), cell("net_income")
        at = rev.value / avg_a if rev and avg_a else None
        em = avg_a / avg_e if avg_a and avg_e else None
        roe = ni.value / avg_e if ni and avg_e else None
        why = "" if prior else "needs prior year for averages"
        res.append(RatioValue("asset_turnover", "Asset turnover", "revenue / avg total_assets", at,
                              {**ia, **({f"revenue@{d}": rev.fact_id} if rev else {})}, why, "x"))
        res.append(RatioValue("equity_multiplier", "Equity multiplier",
                              "avg total_assets / avg total_equity", em, {**ia, **ie}, why, "x"))
        res.append(RatioValue("roe", "Return on equity", "net_income / avg total_equity", roe,
                              {**ie, **({f"net_income@{d}": ni.fact_id} if ni else {})}, why))
        dupont = nm * at * em if None not in (nm, at, em) else None
        note = ""
        if dupont is not None and roe is not None:
            note = "matches ROE" if abs(dupont - roe) < 1e-9 else "does not match ROE"
        res.append(RatioValue("dupont_roe", "DuPont ROE", "net_margin x asset_turnover x "
                              "equity_multiplier", dupont, {}, note or why))
        out[d] = res
    return out
