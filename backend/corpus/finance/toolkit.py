"""Corporate finance toolkit. Pure functions; every result carries the formula used.

Conventions: rates are decimals (0.08 = 8%), cash flows at period ends, t = 0 is today.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass, field


class ToolkitError(ValueError):
    pass


@dataclass(frozen=True)
class Result:
    value: float
    formula: str
    steps: list[str] = field(default_factory=list)
    extra: dict = field(default_factory=dict)


def _rate_ok(r: float) -> None:
    if r <= -1:
        raise ToolkitError("rate must be greater than -100%")


def discount_factor(rate: float, t: float) -> float:
    _rate_ok(rate)
    return 1.0 / (1.0 + rate) ** t


def pv(fv: float, rate: float, n: float) -> Result:
    df = discount_factor(rate, n)
    return Result(fv * df, "PV = FV / (1 + r)^n",
                  [f"Discount factor = 1 / (1 + {rate:.4%})^{n:g} = {df:.6f}",
                   f"PV = {fv:,.2f} x {df:.6f} = {fv * df:,.2f}"])


def fv(pv_: float, rate: float, n: float) -> Result:
    _rate_ok(rate)
    g = (1 + rate) ** n
    return Result(pv_ * g, "FV = PV x (1 + r)^n",
                  [f"Growth factor = (1 + {rate:.4%})^{n:g} = {g:.6f}",
                   f"FV = {pv_:,.2f} x {g:.6f} = {pv_ * g:,.2f}"])


def npv(rate: float, cash_flows: Sequence[float]) -> Result:
    """cash_flows[0] is at t = 0 (not discounted)."""
    if not cash_flows:
        raise ToolkitError("need at least one cash flow")
    steps, total = [], 0.0
    for t, cf in enumerate(cash_flows):
        df = discount_factor(rate, t)
        total += cf * df
        steps.append(f"t={t}: {cf:,.2f} x {df:.6f} = {cf * df:,.2f}")
    steps.append(f"NPV = {total:,.2f}")
    return Result(total, "NPV = sum CF_t / (1 + r)^t", steps)


def irr(cash_flows: Sequence[float], lo: float = -0.9999, hi: float = 10.0) -> Result:
    """Bisection on NPV(r) = 0. Requires a sign change in the cash flows."""
    if not (any(c < 0 for c in cash_flows) and any(c > 0 for c in cash_flows)):
        raise ToolkitError("IRR needs at least one negative and one positive cash flow")

    def f(r: float) -> float:
        return sum(c / (1 + r) ** t for t, c in enumerate(cash_flows))

    flo, fhi = f(lo), f(hi)
    if flo * fhi > 0:
        raise ToolkitError("no IRR found between -99.99% and 1000%")
    for _ in range(200):
        mid = (lo + hi) / 2
        fm = f(mid)
        if abs(fm) < 1e-9 or hi - lo < 1e-12:
            break
        if flo * fm < 0:
            hi = mid
        else:
            lo, flo = mid, fm
    changes = sum(1 for a, b in zip(cash_flows, cash_flows[1:], strict=False) if a * b < 0)
    note = ["More than one sign change: several IRRs may exist; check NPV instead."] if changes > 1 else []
    return Result(mid, "IRR solves sum CF_t / (1 + IRR)^t = 0",
                  [f"Bisection converged at IRR = {mid:.6%}", *note])


def annuity_pv(payment: float, rate: float, n: int, due: bool = False) -> Result:
    _rate_ok(rate)
    if n <= 0:
        raise ToolkitError("n must be positive")
    factor = n if rate == 0 else (1 - (1 + rate) ** -n) / rate
    if due:
        factor *= 1 + rate
    return Result(payment * factor, "PV = PMT x [1 - (1 + r)^-n] / r" + (" x (1 + r)" if due else ""),
                  [f"Annuity factor = {factor:.6f}", f"PV = {payment:,.2f} x {factor:.6f} = {payment * factor:,.2f}"])


def loan_payment(principal: float, rate: float, n: int) -> Result:
    _rate_ok(rate)
    if n <= 0:
        raise ToolkitError("n must be positive")
    pmt = principal / n if rate == 0 else principal * rate / (1 - (1 + rate) ** -n)
    return Result(pmt, "PMT = P x r / [1 - (1 + r)^-n]", [f"PMT = {pmt:,.2f} per period"])


def perpetuity_pv(cash_flow_next: float, rate: float, growth: float = 0.0) -> Result:
    if rate <= growth:
        raise ToolkitError("discount rate must exceed growth for a growing perpetuity")
    v = cash_flow_next / (rate - growth)
    return Result(v, "PV = CF_1 / (r - g)",
                  [f"PV = {cash_flow_next:,.2f} / ({rate:.4%} - {growth:.4%}) = {v:,.2f}"])


def effective_annual_rate(nominal: float, periods_per_year: int) -> Result:
    if periods_per_year <= 0:
        raise ToolkitError("periods_per_year must be positive")
    v = (1 + nominal / periods_per_year) ** periods_per_year - 1
    return Result(v, "EAR = (1 + APR/m)^m - 1", [f"EAR = {v:.6%}"])


def bond_price(face: float, coupon_rate: float, ytm: float, years: int, freq: int = 2) -> Result:
    _rate_ok(ytm / freq)
    n, c, y = years * freq, face * coupon_rate / freq, ytm / freq
    price = sum(c / (1 + y) ** t for t in range(1, n + 1)) + face / (1 + y) ** n
    return Result(price, "Price = sum C / (1 + y/m)^t + F / (1 + y/m)^n",
                  [f"{n} coupons of {c:,.4f}, periodic yield {y:.4%}", f"Price = {price:,.4f}"])


def bond_ytm(price: float, face: float, coupon_rate: float, years: int, freq: int = 2) -> Result:
    if price <= 0:
        raise ToolkitError("price must be positive")
    lo, hi = -0.99 * freq, 5.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if bond_price(face, coupon_rate, mid, years, freq).value > price:
            lo = mid
        else:
            hi = mid
    return Result(mid, "YTM solves Price = bond_price(YTM)", [f"YTM = {mid:.6%} (annual, compounded {freq}x)"])


def capm(risk_free: float, beta: float, market_premium: float) -> Result:
    v = risk_free + beta * market_premium
    return Result(v, "r_e = r_f + beta x (E[r_m] - r_f)",
                  [f"r_e = {risk_free:.4%} + {beta:.3f} x {market_premium:.4%} = {v:.4%}"])


def wacc(equity_value: float, debt_value: float, cost_equity: float, cost_debt: float, tax_rate: float) -> Result:
    total = equity_value + debt_value
    if total <= 0 or equity_value < 0 or debt_value < 0:
        raise ToolkitError("equity and debt values must be non-negative with a positive total")
    we, wd = equity_value / total, debt_value / total
    v = we * cost_equity + wd * cost_debt * (1 - tax_rate)
    return Result(v, "WACC = E/V x r_e + D/V x r_d x (1 - t)",
                  [f"E/V = {we:.4f}, D/V = {wd:.4f}",
                   f"WACC = {we:.4f} x {cost_equity:.4%} + {wd:.4f} x {cost_debt:.4%} x (1 - {tax_rate:.2%}) = {v:.4%}"])


def dcf(free_cash_flows: Sequence[float], rate: float, terminal_growth: float,
        net_debt: float = 0.0, shares: float | None = None) -> Result:
    """FCFs for years 1..N; Gordon growth terminal value at year N."""
    if not free_cash_flows:
        raise ToolkitError("need at least one forecast cash flow")
    if rate <= terminal_growth:
        raise ToolkitError("discount rate must exceed terminal growth")
    steps, pv_fcf = [], 0.0
    for t, cf in enumerate(free_cash_flows, start=1):
        d = cf * discount_factor(rate, t)
        pv_fcf += d
        steps.append(f"Year {t}: {cf:,.2f} discounted = {d:,.2f}")
    n = len(free_cash_flows)
    tv = free_cash_flows[-1] * (1 + terminal_growth) / (rate - terminal_growth)
    pv_tv = tv * discount_factor(rate, n)
    ev = pv_fcf + pv_tv
    eq = ev - net_debt
    steps += [f"Terminal value = FCF_N x (1 + g) / (r - g) = {tv:,.2f}",
              f"PV of terminal value = {pv_tv:,.2f}",
              f"Enterprise value = {pv_fcf:,.2f} + {pv_tv:,.2f} = {ev:,.2f}",
              f"Equity value = EV - net debt = {eq:,.2f}"]
    extra = {"pv_fcf": pv_fcf, "terminal_value": tv, "pv_terminal": pv_tv, "enterprise_value": ev,
             "equity_value": eq, "terminal_share": pv_tv / ev if ev else math.nan}
    if shares:
        extra["per_share"] = eq / shares
        steps.append(f"Per share = {eq / shares:,.4f}")
    return Result(ev, "EV = sum FCF_t / (1 + r)^t + TV / (1 + r)^N", steps, extra)


def hamada_relever(beta_levered: float, de_current: float, de_target: float, tax_rate: float) -> Result:
    """Unlever at the current D/E, then relever at the target D/E (Hamada, debt beta = 0)."""
    if de_current < 0 or de_target < 0:
        raise ToolkitError("D/E ratios must be non-negative")
    bu = beta_levered / (1 + (1 - tax_rate) * de_current)
    bl = bu * (1 + (1 - tax_rate) * de_target)
    return Result(bl, "beta_L = beta_U x [1 + (1 - t) x D/E]",
                  [f"beta_U = {beta_levered:.4f} / [1 + (1 - {tax_rate:.2%}) x {de_current:.4f}] = {bu:.4f}",
                   f"beta_L(target) = {bu:.4f} x [1 + (1 - {tax_rate:.2%}) x {de_target:.4f}] = {bl:.4f}"],
                  {"beta_unlevered": bu})


def break_even(fixed_costs: float, price: float, variable_cost: float) -> Result:
    margin = price - variable_cost
    if margin <= 0:
        raise ToolkitError("price must exceed variable cost per unit")
    q = fixed_costs / margin
    return Result(q, "Q* = Fixed costs / (Price - Variable cost per unit)",
                  [f"Contribution margin = {margin:,.4f}", f"Q* = {fixed_costs:,.2f} / {margin:,.4f} = {q:,.2f} units",
                   f"Break-even sales = {q * price:,.2f}"], {"break_even_sales": q * price})
