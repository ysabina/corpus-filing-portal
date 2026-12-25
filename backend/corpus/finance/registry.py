"""Typed tool contracts for the toolkit API. One Pydantic model per function."""

from pydantic import BaseModel, Field

from corpus.finance import toolkit as tk

Rate = Field(ge=-0.99, le=10)


class PV(BaseModel):
    fv: float
    rate: float = Rate
    n: float = Field(ge=0, le=1000)


class FV(BaseModel):
    pv: float
    rate: float = Rate
    n: float = Field(ge=0, le=1000)


class NPV(BaseModel):
    rate: float = Rate
    cash_flows: list[float] = Field(min_length=1, max_length=200)


class IRR(BaseModel):
    cash_flows: list[float] = Field(min_length=2, max_length=200)


class Annuity(BaseModel):
    payment: float
    rate: float = Rate
    n: int = Field(ge=1, le=1200)
    due: bool = False


class Loan(BaseModel):
    principal: float
    rate: float = Rate
    n: int = Field(ge=1, le=1200)


class Perpetuity(BaseModel):
    cash_flow_next: float
    rate: float = Rate
    growth: float = Field(0.0, ge=-0.99, le=1)


class EAR(BaseModel):
    nominal: float = Rate
    periods_per_year: int = Field(ge=1, le=365)


class BondPrice(BaseModel):
    face: float = Field(gt=0)
    coupon_rate: float = Field(ge=0, le=1)
    ytm: float = Rate
    years: int = Field(ge=1, le=100)
    freq: int = Field(2, ge=1, le=12)


class BondYTM(BaseModel):
    price: float = Field(gt=0)
    face: float = Field(gt=0)
    coupon_rate: float = Field(ge=0, le=1)
    years: int = Field(ge=1, le=100)
    freq: int = Field(2, ge=1, le=12)


class CAPM(BaseModel):
    risk_free: float = Rate
    beta: float = Field(ge=-5, le=10)
    market_premium: float = Rate


class WACC(BaseModel):
    equity_value: float = Field(ge=0)
    debt_value: float = Field(ge=0)
    cost_equity: float = Rate
    cost_debt: float = Rate
    tax_rate: float = Field(ge=0, le=1)


class DCF(BaseModel):
    free_cash_flows: list[float] = Field(min_length=1, max_length=50)
    rate: float = Rate
    terminal_growth: float = Field(ge=-0.5, le=0.5)
    net_debt: float = 0.0
    shares: float | None = Field(None, gt=0)


class Hamada(BaseModel):
    beta_levered: float = Field(ge=-5, le=10)
    de_current: float = Field(ge=0, le=50)
    de_target: float = Field(ge=0, le=50)
    tax_rate: float = Field(ge=0, le=1)


class BreakEven(BaseModel):
    fixed_costs: float = Field(ge=0)
    price: float = Field(gt=0)
    variable_cost: float = Field(ge=0)


TOOLS = {
    "pv": ("Time value", "Present value of a single sum", PV, lambda a: tk.pv(a.fv, a.rate, a.n)),
    "fv": ("Time value", "Future value of a single sum", FV, lambda a: tk.fv(a.pv, a.rate, a.n)),
    "npv": ("Capital budgeting", "Net present value of a cash flow series", NPV,
            lambda a: tk.npv(a.rate, a.cash_flows)),
    "irr": ("Capital budgeting", "Internal rate of return", IRR, lambda a: tk.irr(a.cash_flows)),
    "annuity_pv": ("Time value", "Present value of an annuity", Annuity,
                   lambda a: tk.annuity_pv(a.payment, a.rate, a.n, a.due)),
    "loan_payment": ("Time value", "Level payment on a loan", Loan,
                     lambda a: tk.loan_payment(a.principal, a.rate, a.n)),
    "perpetuity_pv": ("Time value", "Present value of a (growing) perpetuity", Perpetuity,
                      lambda a: tk.perpetuity_pv(a.cash_flow_next, a.rate, a.growth)),
    "effective_annual_rate": ("Time value", "Effective annual rate from APR", EAR,
                              lambda a: tk.effective_annual_rate(a.nominal, a.periods_per_year)),
    "bond_price": ("Fixed income", "Price of a coupon bond", BondPrice,
                   lambda a: tk.bond_price(a.face, a.coupon_rate, a.ytm, a.years, a.freq)),
    "bond_ytm": ("Fixed income", "Yield to maturity of a coupon bond", BondYTM,
                 lambda a: tk.bond_ytm(a.price, a.face, a.coupon_rate, a.years, a.freq)),
    "capm": ("Cost of capital", "Cost of equity (CAPM)", CAPM,
             lambda a: tk.capm(a.risk_free, a.beta, a.market_premium)),
    "wacc": ("Cost of capital", "Weighted average cost of capital", WACC,
             lambda a: tk.wacc(a.equity_value, a.debt_value, a.cost_equity, a.cost_debt, a.tax_rate)),
    "hamada_relever": ("Cost of capital", "Unlever and relever beta (Hamada)", Hamada,
                       lambda a: tk.hamada_relever(a.beta_levered, a.de_current, a.de_target, a.tax_rate)),
    "break_even": ("Operating leverage", "Break-even quantity and sales", BreakEven,
                   lambda a: tk.break_even(a.fixed_costs, a.price, a.variable_cost)),
    "dcf": ("Valuation", "Discounted cash flow valuation", DCF,
            lambda a: tk.dcf(a.free_cash_flows, a.rate, a.terminal_growth, a.net_debt, a.shares)),
}


def catalogue() -> list[dict]:
    out = []
    for name, (cat, desc, model, _) in TOOLS.items():
        schema = model.model_json_schema()
        out.append({"name": name, "category": cat, "description": desc,
                    "params": [{"name": k, "type": v.get("type", "number"),
                                "default": v.get("default"), "required": k in schema.get("required", [])}
                               for k, v in schema["properties"].items()]})
    return out
