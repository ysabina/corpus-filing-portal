"""Accounting integrity checks. Tolerance: 0.5 million USD per rounded term in the comparison,
because most filers round to millions."""

from dataclasses import dataclass
from datetime import date

from corpus.statements.selection import FactTable

ROUNDING_PER_TERM = 500_000.0


@dataclass(frozen=True)
class CheckResult:
    name: str
    period_end: date
    status: str  # passed | failed | skipped
    detail: str
    concepts: tuple[str, ...]


def _get(facts: FactTable, c: str, d: date) -> float | None:
    cell = facts.get((c, d))
    return cell.value if cell else None


def _compare(name: str, d: date, lhs: float, rhs: float, terms: int, desc: str,
             concepts: tuple[str, ...]) -> CheckResult:
    tol = ROUNDING_PER_TERM * terms
    diff = lhs - rhs
    status = "passed" if abs(diff) <= tol else "failed"
    return CheckResult(name, d, status,
                       f"{desc}: {lhs:,.0f} vs {rhs:,.0f}, difference {diff:,.0f} "
                       f"(tolerance {tol:,.0f})", concepts)


def _skip(name: str, d: date, why: str, concepts: tuple[str, ...]) -> CheckResult:
    return CheckResult(name, d, "skipped", why, concepts)


def run_checks(facts: FactTable, periods: list[date]) -> list[CheckResult]:
    out: list[CheckResult] = []
    for i, d in enumerate(periods):
        g = lambda c: _get(facts, c, d)  # noqa: E731

        a, le = g("total_assets"), g("liabilities_and_equity")
        c = ("total_assets", "liabilities_and_equity")
        out.append(_compare("assets_equal_liabilities_plus_equity_total", d, a, le, 2,
                            "Total assets vs total liabilities and equity", c)
                   if a is not None and le is not None
                   else _skip(c[0] + "_total", d, "A required line item is not reported", c))

        li, eq = g("total_liabilities"), g("total_equity")
        c = ("total_assets", "total_liabilities", "total_equity")
        if a is not None and li is not None and eq is not None:
            out.append(_compare("assets_equal_liabilities_plus_equity", d, a, li + eq, 3,
                                "Total assets vs liabilities + equity", c))
        else:
            out.append(_skip("assets_equal_liabilities_plus_equity", d,
                             "Total liabilities or equity not reported as a single line "
                             "(left empty, not derived)", c))

        rev, cogs, gp = g("revenue"), g("cost_of_revenue"), g("gross_profit")
        c = ("revenue", "cost_of_revenue", "gross_profit")
        out.append(_compare("gross_profit_subtotal", d, rev - cogs, gp, 3,
                            "Revenue - cost of revenue vs gross profit", c)
                   if None not in (rev, cogs, gp)
                   else _skip("gross_profit_subtotal", d, "Gross profit or its parts not reported", c))

        cfo, cfi, cff, fx, chg = g("cfo"), g("cfi"), g("cff"), g("fx_effect"), g("cash_change")
        c = ("cfo", "cfi", "cff", "fx_effect", "cash_change")
        if None not in (cfo, cfi, cff, chg):
            fx_note = "" if fx is not None else " (no FX line reported, treated as zero)"
            out.append(_compare("cash_flow_sections_sum", d, cfo + cfi + cff + (fx or 0.0), chg,
                                5, "Operating + investing + financing + FX vs net change"
                                + fx_note, c))
        else:
            out.append(_skip("cash_flow_sections_sum", d, "A cash flow subtotal is not reported", c))

        c = ("cash_change", "cash_incl_restricted")
        end = g("cash_incl_restricted")
        prior_d = periods[i - 1] if i > 0 else None
        beg = _get(facts, "cash_incl_restricted", prior_d) if prior_d else None
        if beg is None:
            beg = _prior_instant(facts, "cash_incl_restricted", d)
        if chg is not None and end is not None and beg is not None:
            out.append(_compare("cash_change_matches_balance_sheet", d, end - beg, chg, 3,
                                "Change in ending cash vs cash flow net change", c))
        else:
            out.append(_skip("cash_change_matches_balance_sheet", d,
                             "Opening or closing cash (incl. restricted) not reported", c))

        out.append(_skip("net_income_is_equals_cf", d,
                         "companyfacts uses one NetIncomeLoss tag for both statements; this "
                         "check needs the inline XBRL parser (next phase)", ("net_income",)))
        out.append(_skip("quarters_sum_to_annual", d,
                         "Pilot ingests 10-K annual facts only", ("revenue",)))
    return out


def _prior_instant(facts: FactTable, concept: str, d: date) -> float | None:
    """Prior fiscal year-end instant, from the 10-K's comparative balance sheet column."""
    candidates = [pd for (c, pd) in facts if c == concept and 350 <= (d - pd).days <= 380]
    return facts[(concept, max(candidates))].value if candidates else None


def failed_periods(results: list[CheckResult]) -> set[date]:
    return {r.period_end for r in results if r.status == "failed"}
