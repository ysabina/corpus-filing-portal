"""Lessons generated from a company's own reported numbers.

Each lesson names its governing formula first, then shows the company's numbers, a worked
example and a quiz. Every number is computed in code; assumptions are labelled as such.
"""

import statistics
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy.orm import Session

from corpus.finance import toolkit as tk
from corpus.forecast.engine import ForecastError, backtest, build_forecast
from corpus.learning.graph import DiGraph
from corpus.learning.quiz import Question, days, money, num, pct, times
from corpus.statements.selection import FactTable, fiscal_year_ends, load_facts


class Missing(Exception):
    pass


@dataclass
class Ctx:
    session: Session
    entity_id: int
    company: str
    is_synthetic: bool
    as_of: date
    facts: FactTable
    periods: list[date]
    market: dict | None = None  # a delayed quote (Yahoo Finance), only for problems that need a price

    @property
    def last(self) -> date:
        if not self.periods:
            raise Missing("no fiscal years filed by this date")
        return self.periods[-1]

    @property
    def prior(self) -> date:
        if len(self.periods) < 2:
            raise Missing("needs two fiscal years")
        return self.periods[-2]

    def fy(self, d: date) -> str:
        return f"FY{d.year}"

    def v(self, concept: str, d: date | None = None) -> float:
        d = d or self.last
        cell = self.facts.get((concept, d))
        if cell is None:
            raise Missing(f"{concept.replace('_', ' ')} is not reported for {self.fy(d)}")
        return cell.value

    def opt(self, concept: str, d: date | None = None) -> float | None:
        try:
            return self.v(concept, d)
        except Missing:
            return None

    def avg(self, concept: str) -> float:
        return (self.v(concept, self.last) + self.v(concept, self.prior)) / 2

    def table(self, rows: list[tuple[str, str, Callable[[float], str]]], n: int = 3) -> dict:
        ps = self.periods[-n:]
        out = []
        for label, concept, f in rows:
            out.append([label] + [f(x) if (x := self.opt(concept, d)) is not None else "not reported" for d in ps])
        return {"columns": [""] + [self.fy(d) for d in ps], "rows": out}


@dataclass
class Lesson:
    id: str
    title: str
    level: int
    level_name: str
    summary: str
    formula_name: str
    formula: str
    sections: list[dict] = field(default_factory=list)
    worked: list[str] = field(default_factory=list)
    assumptions: list[str] = field(default_factory=list)
    questions: list[Question] = field(default_factory=list)


LEVELS = {1: "Foundations", 2: "Statement analysis", 3: "Cost of capital", 4: "Valuation and prediction"}
ASSUMED_RF, ASSUMED_MRP, ASSUMED_R, ASSUMED_G = 0.04, 0.05, 0.08, 0.025
PEER_BETA, PEER_DE = 1.10, 0.30


def fcf(c: Ctx, d: date | None = None) -> float:
    return c.v("cfo", d) + c.v("capex", d)


# ---------------------------------------------------------------- Level 1
def l_tvm(c: Ctx) -> Lesson:
    f = fcf(c)
    r, n = ASSUMED_R, 3
    res = tk.pv(f, r, n)
    cash = c.v("cash")
    L = Lesson("tvm", "Time value of money", 1, LEVELS[1],
               "Why a dollar today is worth more than a dollar later, and how discounting turns future cash into today's value.",
               "Present value of a single sum", "PV = FV / (1 + r)^n")
    L.sections = [
        {"heading": "The idea", "text": "Money available today can be invested to earn a return, so a promise of the same amount in the future is worth less. The discount rate r is the return you give up by waiting: your opportunity cost. Discounting divides a future amount by (1 + r) once for every period you wait."},
        {"heading": "Discount factors at 8%", "text": "Each factor is what one dollar received in year n is worth today.",
         "table": {"columns": ["Year", "1", "2", "3", "4", "5"],
                   "rows": [["Discount factor"] + [f"{tk.discount_factor(r, t):.4f}" for t in range(1, 6)]]}},
        {"heading": f"{c.company}'s free cash flow", "text": "Free cash flow is operating cash flow less capital expenditure. It is the cash the business generated that could be returned to investors.",
         "table": c.table([("Operating cash flow", "cfo", money), ("Capital expenditure", "capex", money)])},
    ]
    L.worked = [f"Free cash flow in {c.fy(c.last)} = {money(c.v('cfo'))} + ({money(c.v('capex'))}) = {money(f)}",
                f"Suppose the same amount arrives in {n} years and the discount rate is {pct(r)}.", *res.steps]
    L.assumptions = [f"Discount rate of {pct(r)} is a teaching assumption, not from a filing."]
    L.questions = [
        Question("tvm-1", f"{c.company} generated free cash flow of {money(f)} in {c.fy(c.last)}. What is that amount worth today if received in {n} years, discounted at {pct(r)}?",
                 lambda: tk.pv(f, r, n).value, money, [f * (1 + r) ** n, f / (1 + r * n), f / (1 + r)],
                 "Divide by (1 + r)^n. Multiplying gives a future value, and r x n is simple interest, which ignores compounding."),
        Question("tvm-2", f"{c.company} held cash of {money(cash)} at the end of {c.fy(c.last)}. If it earned 4.0% a year, compounded annually, what would it grow to in 5 years?",
                 lambda: tk.fv(cash, 0.04, 5).value, money, [cash * (1 + 0.04 * 5), cash / 1.04 ** 5, cash * 1.04],
                 "FV = PV x (1 + r)^n compounds the return each year."),
    ]
    return L


def l_annuities(c: Ctx) -> Lesson:
    f, r, g = fcf(c), ASSUMED_R, ASSUMED_G
    div = -c.v("dividends_paid") if c.opt("dividends_paid") else None
    L = Lesson("annuities", "Annuities and perpetuities", 1, LEVELS[1],
               "Valuing level and growing streams of cash, the building blocks of every valuation model.",
               "Growing perpetuity (Gordon growth)", "PV = CF_1 / (r - g), with CF_1 = CF_0 x (1 + g)")
    L.sections = [
        {"heading": "Level annuity", "text": "An annuity pays the same amount every period for n periods. Its value is PMT x [1 - (1 + r)^-n] / r. Loans, leases and bond coupons are annuities."},
        {"heading": "Growing perpetuity", "text": "A perpetuity pays forever. If the payment grows at g each year, the value is next year's cash flow divided by (r - g). It only works when r is greater than g. The terminal value in a DCF is exactly this formula."},
        {"heading": "Inputs from the filings", "table": c.table([("Free cash flow (CFO + capex)", "cfo", money), ("Dividends paid", "dividends_paid", money)])},
    ]
    tv = tk.perpetuity_pv(f * (1 + g), r, g)
    L.worked = [f"CF_0 = {money(f)}; next year's cash flow CF_1 = {money(f)} x (1 + {pct(g)}) = {money(f * (1 + g))}", *tv.steps]
    L.assumptions = [f"r = {pct(r)} and g = {pct(g)} are teaching assumptions."]
    L.questions = [
        Question("ann-1", f"Treat {c.company}'s {c.fy(c.last)} free cash flow of {money(f)} as CF_0, growing at {pct(g)} forever. At r = {pct(r)}, what is the stream worth today?",
                 lambda: tk.perpetuity_pv(f * (1 + g), r, g).value, money, [f / (r - g), f / r, f * (1 + g) / (r + g)],
                 "Use next year's cash flow, CF_0 x (1 + g), in the numerator. Forgetting the growth step understates the value."),
    ]
    if div:
        L.questions.append(Question("ann-2", f"{c.company} paid dividends of {money(div)} in {c.fy(c.last)}. What is a level 10-year annuity of that amount worth at {pct(r)}?",
                                    lambda: tk.annuity_pv(div, r, 10).value, money, [div * 10, div * 10 / (1 + r) ** 10, div / r],
                                    "Annuity factor at 8% for 10 years is 6.7101. Ten payments are not worth 10 times the payment."))
    return L


def l_statements(c: Ctx) -> Lesson:
    cfo, cfi, cff = c.v("cfo"), c.v("cfi"), c.v("cff")
    fx = c.opt("fx_effect") or 0.0
    ni = c.v("net_income")
    L = Lesson("three_statements", "How the three statements link", 1, LEVELS[1],
               "Net income is not cash. The cash flow statement reconciles profit to the change in the cash balance.",
               "Cash reconciliation", "Change in cash = CFO + CFI + CFF + FX effect")
    L.sections = [
        {"heading": "The links", "text": "Net income from the income statement starts the cash flow statement. Non-cash charges such as depreciation are added back, and changes in working capital are adjusted. Investing and financing flows follow. The total equals the change in the balance sheet cash line. Equity rolls forward by net income less dividends and buybacks."},
        {"heading": f"{c.company}'s cash flow statement", "table": c.table([("Net income", "net_income", money), ("Operating", "cfo", money), ("Investing", "cfi", money), ("Financing", "cff", money), ("FX effect", "fx_effect", money), ("Change in cash", "cash_change", money)])},
    ]
    L.worked = [f"{money(cfo)} + {money(cfi)} + {money(cff)} + {money(fx)} = {money(cfo + cfi + cff + fx)}",
                f"Reported change in cash: {money(c.opt('cash_change') or float('nan'))}"]
    L.questions = [
        Question("ts-1", f"In {c.fy(c.last)}, {c.company} reported CFO {money(cfo)}, CFI {money(cfi)}, CFF {money(cff)} and an FX effect of {money(fx)}. What was the change in cash?",
                 lambda: cfo + cfi + cff + fx, money, [cfo + cfi, cfo - cfi - cff, ni + cfi + cff],
                 "Add all three sections and the FX effect, keeping their signs. Net income is not the starting cash figure."),
        Question("ts-2", f"Net income was {money(ni)} and operating cash flow was {money(cfo)}. How much did non-cash items and working capital add to (or subtract from) cash?",
                 lambda: cfo - ni, money, [ni - cfo, cfo + ni, cfo],
                 "CFO minus net income is the total of non-cash charges and working capital changes."),
    ]
    return L


# ---------------------------------------------------------------- Level 2
def l_working_capital(c: Ctx) -> Lesson:
    rev, cogs, ar, ap = c.v("revenue"), c.v("cost_of_revenue"), c.v("receivables"), c.v("accounts_payable")
    inv = c.opt("inventory")
    dso, dpo = ar / rev * 365, ap / cogs * 365
    dio = inv / cogs * 365 if inv is not None else None
    L = Lesson("working_capital", "Working capital and the cash conversion cycle", 2, LEVELS[2],
               "How long cash is tied up between paying suppliers and collecting from customers.",
               "Cash conversion cycle", "CCC = DSO + DIO - DPO, with DSO = AR / Revenue x 365, DIO = Inventory / COGS x 365, DPO = AP / COGS x 365")
    L.sections = [
        {"heading": "Why it matters", "text": "Receivables and inventory are cash the business has spent but not yet collected. Payables are cash it has not yet paid. A shorter cycle frees cash; a negative cycle means suppliers finance the business. Rising receivable days can be an early warning about revenue quality."},
        {"heading": "Inputs", "table": c.table([("Revenue", "revenue", money), ("Cost of revenue", "cost_of_revenue", money), ("Receivables", "receivables", money), ("Inventory", "inventory", money), ("Payables", "accounts_payable", money)])},
    ]
    L.worked = [f"DSO = {money(ar)} / {money(rev)} x 365 = {days(dso)}",
                f"DIO = {days(dio)}" if dio is not None else "DIO: inventory not reported, so the full cycle is not computed.",
                f"DPO = {money(ap)} / {money(cogs)} x 365 = {days(dpo)}"]
    if dio is not None:
        L.worked.append(f"CCC = {days(dso)} + {days(dio)} - {days(dpo)} = {days(dso + dio - dpo)}")
    L.assumptions = ["Uses year-end balances. Averages of opening and closing balances are also common.",
                     "Payables may include accrued liabilities where the company reports them together."]
    L.questions = [Question("wc-1", f"Receivables were {money(ar)} and revenue {money(rev)} in {c.fy(c.last)}. What are days sales outstanding?",
                            lambda: ar / rev * 365, days, [ar / cogs * 365, ar / rev * 360, rev / ar],
                            "DSO divides receivables by revenue, not cost of revenue, and scales by 365 days.")]
    if dio is not None:
        L.questions.append(Question("wc-2", f"With DSO {days(dso)}, DIO {days(dio)} and DPO {days(dpo)}, what is the cash conversion cycle?",
                                    lambda: dso + dio - dpo, days, [dso + dio + dpo, dso + dio, dio - dpo],
                                    "Payables shorten the cycle because suppliers are funding the business, so DPO is subtracted."))
    return L


def l_dupont(c: Ctx) -> Lesson:
    ni, rev, aa, ae = c.v("net_income"), c.v("revenue"), c.avg("total_assets"), c.avg("total_equity")
    nm, at, em = ni / rev, rev / aa, aa / ae
    L = Lesson("dupont", "DuPont analysis of return on equity", 2, LEVELS[2],
               "Splitting ROE into profitability, efficiency and leverage to see what really drives returns.",
               "DuPont identity", "ROE = Net margin x Asset turnover x Equity multiplier = NI/Revenue x Revenue/Avg assets x Avg assets/Avg equity")
    L.sections = [
        {"heading": "Three levers", "text": "Two companies can have the same ROE for very different reasons: high margins, fast asset turnover, or heavy leverage. Leverage raises ROE when the return on assets exceeds the cost of debt, but it also raises risk. Large buybacks shrink book equity and can push the equity multiplier, and ROE, very high."},
        {"heading": "Inputs", "table": c.table([("Net income", "net_income", money), ("Revenue", "revenue", money), ("Total assets", "total_assets", money), ("Total equity", "total_equity", money)])},
    ]
    L.worked = [f"Net margin = {pct(nm)}", f"Asset turnover = {money(rev)} / {money(aa)} = {times(at)}",
                f"Equity multiplier = {money(aa)} / {money(ae)} = {times(em)}", f"ROE = {pct(nm)} x {times(at)} x {times(em)} = {pct(nm * at * em)}"]
    L.questions = [
        Question("dp-1", f"Net margin is {pct(nm)}, asset turnover {times(at)} and equity multiplier {times(em)}. What is ROE?",
                 lambda: nm * at * em, pct, [nm * at, nm + at + em, nm * em],
                 "Multiply all three components. Margin times turnover alone is return on assets."),
        Question("dp-2", f"Revenue was {money(rev)} and average total assets {money(aa)}. What is asset turnover?",
                 lambda: rev / aa, times, [rev / c.v("total_assets"), aa / rev, ni / aa],
                 "Use average assets over the year, since revenue is earned across the whole year."),
    ]
    return L


def l_quality(c: Ctx) -> Lesson:
    ni, cfo, aa = c.v("net_income"), c.v("cfo"), c.avg("total_assets")
    acc = (ni - cfo) / aa
    L = Lesson("earnings_quality", "Quality of earnings and accruals", 2, LEVELS[2],
               "Checking how much of reported profit is backed by cash.",
               "Accrual ratio (cash flow based)", "Accrual ratio = (Net income - CFO) / Average total assets")
    L.sections = [
        {"heading": "Reading the ratio", "text": "Accruals are the part of earnings not yet received in cash. A large positive ratio means profit is running ahead of cash, often through rising receivables or capitalised costs. Research associates high accruals with weaker future earnings. A negative ratio means cash exceeds profit, usually because of depreciation and good collection."},
        {"heading": "Inputs", "table": c.table([("Net income", "net_income", money), ("Operating cash flow", "cfo", money), ("Total assets", "total_assets", money)])},
    ]
    L.worked = [f"({money(ni)} - {money(cfo)}) / {money(aa)} = {pct(acc)}"]
    L.questions = [Question("eq-1", f"Net income {money(ni)}, CFO {money(cfo)}, average total assets {money(aa)}. What is the accrual ratio?",
                            lambda: acc, pct, [(cfo - ni) / aa, (ni - cfo) / c.v("total_assets"), (ni - cfo) / ni],
                            "Accruals are net income minus operating cash flow, scaled by average assets.")]
    return L


def l_leverage(c: Ctx) -> Lesson:
    ebit, intr, ni = c.v("operating_income"), c.v("interest_expense"), c.v("net_income")
    ltd, eq = c.v("long_term_debt"), c.v("total_equity")
    div, bb = -(c.opt("dividends_paid") or 0.0), -(c.opt("buybacks") or 0.0)
    L = Lesson("leverage", "Financial leverage and payout policy", 2, LEVELS[2],
               "How debt magnifies returns and risk, and how companies return cash to shareholders.",
               "Interest coverage and total payout", "Coverage = EBIT / Interest expense; Total payout ratio = (Dividends + Buybacks) / Net income")
    L.sections = [
        {"heading": "Leverage", "text": "Debt is cheaper than equity and interest is tax deductible, so moderate leverage can raise ROE and EPS. It also fixes a claim on cash flows, which raises the risk to shareholders. Interest coverage measures how many times operating profit covers interest."},
        {"heading": "Payout", "text": "Dividends and buybacks both return cash. In a perfect market they are equivalent: the share price falls by the dividend, while a buyback leaves price unchanged and reduces shares. Taxes, signalling and flexibility explain why companies prefer one or the other."},
        {"heading": "Inputs", "table": c.table([("Operating income", "operating_income", money), ("Interest expense", "interest_expense", money), ("Long-term debt", "long_term_debt", money), ("Total equity", "total_equity", money), ("Dividends paid", "dividends_paid", money), ("Buybacks", "buybacks", money)])},
    ]
    L.worked = [f"Coverage = {money(ebit)} / {money(intr)} = {times(ebit / intr)}", f"Book D/E = {money(ltd)} / {money(eq)} = {times(ltd / eq)}",
                f"Total payout = ({money(div)} + {money(bb)}) / {money(ni)} = {pct((div + bb) / ni)}"]
    L.assumptions = ["Debt uses the long-term debt line at book value."]
    L.questions = [
        Question("lev-1", f"Operating income was {money(ebit)} and interest expense {money(intr)}. What is interest coverage?",
                 lambda: ebit / intr, times, [ni / intr, intr / ebit, (ebit - intr) / intr],
                 "Coverage uses operating profit before interest, so it measures the cushion available to pay interest."),
        Question("lev-2", f"Dividends were {money(div)}, buybacks {money(bb)} and net income {money(ni)}. What is the total payout ratio?",
                 lambda: (div + bb) / ni, pct, [div / ni, bb / ni, (div + bb) / c.v("cfo")],
                 "Total payout counts both dividends and buybacks against net income."),
    ]
    return L


def l_operating_leverage(c: Ctx) -> Lesson:
    r1, r0 = c.v("revenue"), c.v("revenue", c.prior)
    try:
        e1, e0 = c.v("operating_income"), c.v("operating_income", c.prior)
    except Missing:
        raise
    ds, de = r1 / r0 - 1, e1 / e0 - 1
    if abs(ds) < 1e-6:
        raise Missing("revenue did not change, so DOL is undefined")
    dol = de / ds
    fixed, price, var = 2_000_000.0, 50.0, 30.0
    be = tk.break_even(fixed, price, var)
    L = Lesson("operating_leverage", "Operating leverage and break-even", 2, LEVELS[2],
               "How fixed costs make profit swing more than sales, and the volume needed to cover them.",
               "Degree of operating leverage and break-even", "DOL = %Change in EBIT / %Change in sales; Q* = Fixed costs / (Price - Variable cost)")
    L.sections = [
        {"heading": "Fixed costs amplify", "text": "When a large share of costs is fixed, each extra dollar of sales drops mostly to operating profit, and each lost dollar comes mostly out of it. DOL measures that amplification. High DOL plus high financial leverage compounds risk."},
        {"heading": "Break-even", "text": "Each unit sold contributes price minus variable cost toward fixed costs. Break-even volume is fixed costs divided by that contribution margin.",
         "table": {"columns": ["Input", "Value", "Source"], "rows": [["Fixed costs", f"${fixed:,.0f}", "Illustration"], ["Price per unit", f"${price:,.2f}", "Illustration"], ["Variable cost per unit", f"${var:,.2f}", "Illustration"]]}},
        {"heading": f"{c.company}", "table": c.table([("Revenue", "revenue", money), ("Operating income", "operating_income", money)])},
    ]
    L.worked = [f"Sales change = {pct(ds)}; EBIT change = {pct(de)}", f"DOL = {pct(de)} / {pct(ds)} = {times(dol)}", *be.steps]
    L.assumptions = ["Break-even inputs are an illustration; filings do not split fixed and variable costs."]
    L.questions = [
        Question("ol-1", f"{c.company}'s revenue changed by {pct(ds)} and operating income by {pct(de)} in {c.fy(c.last)}. What is the degree of operating leverage?",
                 lambda: de / ds, times, [ds / de, de - ds, 1 + de],
                 "DOL is the percentage change in EBIT divided by the percentage change in sales."),
        Question("ol-2", f"Fixed costs are ${fixed:,.0f}, price ${price:.2f} and variable cost ${var:.2f} per unit. What is break-even volume in units?",
                 lambda: be.value, lambda v: f"{v:,.0f} units", [fixed / price, fixed / var, fixed / (price + var)],
                 "Divide fixed costs by the contribution margin per unit, price minus variable cost."),
    ]
    return L


def l_payout(c: Ctx) -> Lesson:
    div, bb = -(c.v("dividends_paid")), -(c.opt("buybacks") or 0.0)
    price, dps, td, tg = 32.0, 5.0, 0.30, 0.25
    p_ex = price - dps * (1 - td) / (1 - tg)
    L = Lesson("payout_policy", "Payout policy and value conservation", 3, LEVELS[3],
               "Why dividends and buybacks move value between pockets, and how taxes break the tie.",
               "Value conservation and the ex-dividend price", "Perfect markets: P_ex = P_cum - D. With taxes: P_ex = P_cum - D x (1 - t_d) / (1 - t_g)")
    L.sections = [
        {"heading": "Value is conserved", "text": "Paying cash out does not create value; it moves cash from the company to shareholders. After a dividend the share price falls by the dividend. A buyback at a fair price leaves the share price unchanged and reduces the share count. Nearly every payout question reduces to this conservation."},
        {"heading": "Taxes break the tie", "text": "If dividends are taxed more heavily than capital gains, an investor who buys before the ex-date and sells after is indifferent only when the price drop equals the after-tax dividend scaled by the capital gains tax. The price falls by less than the dividend."},
        {"heading": f"{c.company}'s payouts", "table": c.table([("Dividends paid", "dividends_paid", money), ("Share repurchases", "buybacks", money), ("Net income", "net_income", money)])},
    ]
    L.worked = [f"{c.company} returned {money(div + bb)} in {c.fy(c.last)}: {money(div)} in dividends and {money(bb)} in buybacks.",
                f"Illustration: P_cum = ${price:.2f}, dividend ${dps:.2f}, t_d = {pct(td)}, t_g = {pct(tg)}",
                f"P_ex = {price:.2f} - {dps:.2f} x (1 - {td:.2f}) / (1 - {tg:.2f}) = ${p_ex:.2f}"]
    L.assumptions = ["Share price, dividend per share and tax rates are an illustration, not company data."]
    L.questions = [
        Question("po-1", f"A share trades at ${price:.2f} cum-dividend and pays a ${dps:.2f} dividend. Dividends are taxed at {pct(td)} and capital gains at {pct(tg)}. What is the ex-dividend price?",
                 lambda: p_ex, lambda v: f"${v:.2f}", [price - dps, price - dps * (1 - td), price - dps * (1 - tg) / (1 - td)],
                 "The price drop equals D x (1 - t_d) / (1 - t_g), less than the full dividend when dividends are taxed more."),
        Question("po-2", f"In perfect markets, if the share trades at ${price:.2f} and the company buys back shares at that fair price, what is the share price afterwards?",
                 lambda: price, lambda v: f"${v:.2f}", [price - dps, price * 1.05, price * 0.95],
                 "A fair-value buyback exchanges cash for shares at their value, so the price per share is unchanged."),
    ]
    return L


def l_apv(c: Ctx) -> Lesson:
    tax, de, _ = _capm_inputs(c)
    d = c.v("long_term_debt")
    ts = tax * d
    we = 1 / (1 + de)
    L = Lesson("apv", "Capital structure and adjusted present value", 3, LEVELS[3],
               "Separating the value of operations from the value financing adds through tax shields.",
               "Adjusted present value", "V_L = V_U + PV(interest tax shield); with permanent fixed debt, PV(tax shield) = t x D")
    L.sections = [
        {"heading": "Two pieces of value", "text": "APV values the business as if unlevered, then adds the present value of financing side effects, chiefly the interest tax shield. When debt is fixed in amount, the shield is as risky as the debt, so it is discounted at the pre-tax cost of debt. For permanent debt, t x r_D x D / r_D simplifies to t x D."},
        {"heading": "Weights from D/E", "text": "If D/E is known, the weight of equity is E/V = 1 / (1 + D/E) and the weight of debt is D/V = (D/E) / (1 + D/E)."},
        {"heading": "Inputs", "table": {"columns": ["Input", "Value", "Source"], "rows": [["Long-term debt", money(d), "Filing"], ["Tax rate", pct(tax), "Effective rate"], ["Book D/E", f"{de:.3f}", "Filing"]]}},
    ]
    L.worked = [f"PV(tax shield) = {pct(tax)} x {money(d)} = {money(ts)}", f"E/V = 1 / (1 + {de:.3f}) = {we:.4f}"]
    L.assumptions = ["Treats the current long-term debt as permanent and fixed in amount."]
    L.questions = [
        Question("apv-1", f"{c.company} has long-term debt of {money(d)} and a tax rate of {pct(tax)}. If the debt is permanent and fixed, what is the present value of its interest tax shield?",
                 lambda: ts, money, [d * (1 - tax), ts * 0.05, d],
                 "With fixed permanent debt discounted at r_D, the shield's value is t x D."),
        Question("apv-2", f"The book debt-to-equity ratio is {de:.3f}. What is the weight of equity, E/V?",
                 lambda: we, pct, [1 - de, de / (1 + de), 1 / de if de else 2.0],
                 "E/V = E / (D + E) = 1 / (1 + D/E)."),
    ]
    return L


# ---------------------------------------------------------------- Level 3
def _capm_inputs(c: Ctx) -> tuple[float, float, float]:
    tax = min(max(c.v("income_tax") / c.v("pretax_income"), 0.0), 0.5)
    de = c.v("long_term_debt") / c.v("total_equity")
    beta = tk.hamada_relever(PEER_BETA, PEER_DE, de, tax).value
    return tax, de, beta


def l_capm(c: Ctx) -> Lesson:
    tax, de, beta = _capm_inputs(c)
    bu = PEER_BETA / (1 + (1 - tax) * PEER_DE)
    L = Lesson("capm_beta", "Cost of equity: CAPM and the Hamada equation", 3, LEVELS[3],
               "Pricing risk: what return shareholders require, and how leverage changes it.",
               "CAPM, then Hamada", "r_e = r_f + beta x MRP; beta_L = beta_U x [1 + (1 - t) x D/E]")
    L.sections = [
        {"heading": "CAPM", "text": "Investors are paid only for risk they cannot diversify away. Beta measures how much a stock moves with the market. The required return is the risk-free rate plus beta times the market risk premium."},
        {"heading": "Hamada", "text": "Beta observed for a peer reflects the peer's leverage. To use it for another company, first unlever it to remove the peer's debt, then relever it at the target's debt-to-equity ratio. The formula assumes debt is riskless (debt beta of zero) and a constant debt ratio, so it fits stable, investment-grade companies best."},
        {"heading": "Inputs", "table": {"columns": ["Input", "Value", "Source"], "rows": [
            ["Risk-free rate", pct(ASSUMED_RF), "Assumption"], ["Market risk premium", pct(ASSUMED_MRP), "Assumption"],
            ["Peer beta", f"{PEER_BETA:.2f}", "Assumption"], ["Peer D/E", f"{PEER_DE:.2f}", "Assumption"],
            ["Tax rate", pct(tax), f"Effective rate, {c.fy(c.last)} filing"], ["Book D/E", f"{de:.3f}", f"Long-term debt / equity, {c.fy(c.last)} filing"]]}},
    ]
    L.worked = [*tk.hamada_relever(PEER_BETA, PEER_DE, de, tax).steps, *tk.capm(ASSUMED_RF, beta, ASSUMED_MRP).steps]
    L.assumptions = ["Risk-free rate, market premium and peer beta are teaching assumptions, not market data."]
    L.questions = [
        Question("capm-1", f"A peer has beta {PEER_BETA:.2f} at D/E {PEER_DE:.2f}. With tax rate {pct(tax)}, what is the unlevered beta?",
                 lambda: PEER_BETA / (1 + (1 - tax) * PEER_DE), num, [PEER_BETA / (1 + PEER_DE), PEER_BETA * (1 + (1 - tax) * PEER_DE), PEER_BETA],
                 "Divide by 1 + (1 - t) x D/E. The tax shield reduces the effect of debt."),
        Question("capm-2", f"Relevered to {c.company}'s book D/E of {de:.3f}, beta is {beta:.3f}. With r_f = {pct(ASSUMED_RF)} and MRP = {pct(ASSUMED_MRP)}, what is the cost of equity?",
                 lambda: tk.capm(ASSUMED_RF, beta, ASSUMED_MRP).value, pct, [beta * ASSUMED_MRP, ASSUMED_RF + bu * ASSUMED_MRP, ASSUMED_RF + beta * (ASSUMED_MRP + ASSUMED_RF)],
                 "Add the risk-free rate to beta times the premium. Using the unlevered beta ignores the company's own leverage."),
    ]
    return L


def l_wacc(c: Ctx) -> Lesson:
    tax, de, beta = _capm_inputs(c)
    re = tk.capm(ASSUMED_RF, beta, ASSUMED_MRP).value
    e, d = c.v("total_equity"), c.v("long_term_debt")
    rd = c.v("interest_expense") / d
    w = tk.wacc(e, d, re, rd, tax)
    we, wd = e / (e + d), d / (e + d)
    L = Lesson("wacc", "Weighted average cost of capital", 3, LEVELS[3],
               "The blended return a company must earn for all its investors, and the discount rate for a firm-level DCF.",
               "WACC", "WACC = E/V x r_e + D/V x r_d x (1 - t)")
    L.sections = [
        {"heading": "The idea", "text": "Each source of capital expects a return. WACC weights them by their share of total capital. Debt is cheaper after tax because interest is deductible. Weights should be market values; book values are used here because market prices are not part of the filings."},
        {"heading": "Inputs", "table": {"columns": ["Input", "Value", "Source"], "rows": [
            ["Equity (book)", money(e), "Filing"], ["Debt (book, long-term)", money(d), "Filing"],
            ["Cost of equity", pct(re), "CAPM lesson"], ["Pre-tax cost of debt", pct(rd), "Interest expense / long-term debt"], ["Tax rate", pct(tax), "Effective rate"]]}},
    ]
    L.worked = w.steps
    L.assumptions = ["Book values stand in for market values.", "Cost of debt is implied from interest expense over long-term debt."]
    L.questions = [Question("wacc-1", f"E/V = {we:.3f}, D/V = {wd:.3f}, r_e = {pct(re)}, r_d = {pct(rd)}, t = {pct(tax)}. What is WACC?",
                            lambda: w.value, pct, [we * re + wd * rd, wd * re + we * rd * (1 - tax), (re + rd) / 2],
                            "Weight each cost by its share of capital and apply the tax shield to debt only.")]
    return L


# ---------------------------------------------------------------- Level 4
def l_dcf(c: Ctx) -> Lesson:
    f = fcf(c)
    revs = [c.v("revenue", d) for d in c.periods[-4:]]
    g = min(max(statistics.fmean(b / a - 1 for a, b in zip(revs, revs[1:], strict=False)), -0.05), 0.15)
    flows = [f * (1 + g) ** t for t in range(1, 6)]
    res = tk.dcf(flows, ASSUMED_R, ASSUMED_G)
    tv, pv_tv, ev = res.extra["terminal_value"], res.extra["pv_terminal"], res.value
    L = Lesson("dcf", "Discounted cash flow valuation", 4, LEVELS[4],
               "Valuing a business as the present value of the cash it will generate.",
               "Two-stage DCF", "EV = sum FCF_t / (1 + r)^t + TV / (1 + r)^N, with TV = FCF_N x (1 + g) / (r - g)")
    L.sections = [
        {"heading": "Two stages", "text": "Forecast free cash flow explicitly for a few years, then capture everything after with a growing perpetuity, the terminal value. Discount both at the cost of capital. The terminal value is often more than half of the total, so the long-run growth rate and discount rate matter most."},
        {"heading": "Cash flow projection", "text": f"Starting from {c.fy(c.last)} free cash flow of {money(f)}, growing at {pct(g)} a year (the mean revenue growth over the last three years, capped between -5% and 15%).",
         "table": {"columns": ["Year"] + [f"Y{t}" for t in range(1, 6)], "rows": [["FCF"] + [money(x) for x in flows]]}},
    ]
    L.worked = res.steps
    L.assumptions = [f"Discount rate {pct(ASSUMED_R)} and terminal growth {pct(ASSUMED_G)} are assumptions.", "Free cash flow here is CFO + capex, a simplified measure."]
    L.questions = [
        Question("dcf-1", f"Year-5 free cash flow is {money(flows[-1])}. With r = {pct(ASSUMED_R)} and terminal growth {pct(ASSUMED_G)}, what is the terminal value at year 5?",
                 lambda: tv, money, [flows[-1] / (ASSUMED_R - ASSUMED_G), flows[-1] * (1 + ASSUMED_G) / ASSUMED_R, pv_tv],
                 "Grow the final cash flow one more year, then divide by r - g. The value is at year 5, before discounting."),
        Question("dcf-2", f"Enterprise value is {money(ev)} and the present value of the terminal value is {money(pv_tv)}. What share of value comes from the terminal value?",
                 lambda: pv_tv / ev, pct, [tv / ev, res.extra["pv_fcf"] / ev, pv_tv / (ev + pv_tv)],
                 "Compare present values. The undiscounted terminal value overstates its share."),
        Question("dcf-3", f"Enterprise value at r = {pct(ASSUMED_R)} is {money(ev)}. What is it if the discount rate rises by one percentage point?",
                 lambda: tk.dcf(flows, ASSUMED_R + 0.01, ASSUMED_G).value, money,
                 [ev * 0.99, tk.dcf(flows, ASSUMED_R - 0.01, ASSUMED_G).value, ev / 1.01],
                 "Higher discount rates lower every present value and shrink r - g, so the terminal value falls sharply. Valuations are very sensitive to r."),
    ]
    L.sections.append({"heading": "Sensitivity", "text": "Enterprise value for different discount rates and terminal growth rates.",
                       "table": {"columns": ["r \\ g"] + [pct(g2) for g2 in (0.015, 0.025, 0.035)],
                                 "rows": [[pct(r2)] + [money(tk.dcf(flows, r2, g2).value) for g2 in (0.015, 0.025, 0.035)]
                                          for r2 in (0.07, 0.08, 0.09)]}})
    return L


def l_forecasting(c: Ctx) -> Lesson:
    try:
        fc = build_forecast(c.facts, c.periods)
    except ForecastError as e:
        raise Missing(str(e)) from e
    d = fc.drivers
    base = c.v("revenue")
    g = d["revenue_growth"].value
    b = fc.rows["base"]
    L = Lesson("forecasting", "Driver-based forecasting", 4, LEVELS[4],
               "Building a forecast from a few explicit drivers, with a range instead of a single number.",
               "Free cash flow to the firm", "FCFF = EBIT x (1 - t) + D&A - Capex - Change in NWC; Revenue_t = Revenue_(t-1) x (1 + g)")
    L.sections = [
        {"heading": "Drivers, not guesses", "text": "A driver model ties every line to a few assumptions: revenue growth, operating margin, tax rate, reinvestment as a share of revenue. Each driver here is taken from the company's own history and labelled with its basis. None yet carries a quoted sentence from a filing, so all are marked 'no filing support'."},
        {"heading": "Drivers", "table": {"columns": ["Driver", "Value", "Basis", "Support"],
                                         "rows": [[x.label, pct(x.value), x.basis, x.support] for x in d.values()]}},
        {"heading": "Base case", "table": {"columns": ["Line"] + fc.years[:3], "rows": [
            ["Revenue"] + [money(x) for x in b["revenue"][:3]], ["EBIT"] + [money(x) for x in b["ebit"][:3]],
            ["FCFF"] + [money(x) for x in b["fcff"][:3]]]}},
        {"heading": "Range", "text": "The low and high cases shift growth and margin by one standard deviation of their recent history. Open the Forecast sheet in the workbook to change any driver."},
    ]
    r1 = b["revenue"][0]
    ebit1, tax1, da1, cap1, dn1 = b["ebit"][0], b["taxes"][0], b["da"][0], b["capex"][0], b["delta_nwc"][0]
    L.worked = [f"Revenue {fc.years[0]} = {money(base)} x (1 + {pct(g)}) = {money(r1)}",
                f"EBIT = {money(r1)} x {pct(d['operating_margin'].value)} = {money(ebit1)}",
                f"FCFF = {money(ebit1)} - {money(tax1)} + {money(da1)} - {money(cap1)} - {money(dn1)} = {money(b['fcff'][0])}"]
    L.assumptions = fc.notes
    L.questions = [
        Question("fc-1", f"{c.fy(c.last)} revenue was {money(base)} and the growth driver is {pct(g)}. What is forecast revenue for {fc.years[0]}?",
                 lambda: base * (1 + g), money, [base * g, base * (1 + g) ** 2, base * (1 + 2 * g)],
                 "Apply one year of growth to the last reported revenue."),
        Question("fc-2", f"For {fc.years[0]}: EBIT {money(ebit1)}, taxes {money(tax1)}, D&A {money(da1)}, capex {money(cap1)}, change in NWC {money(dn1)}. What is FCFF?",
                 lambda: ebit1 - tax1 + da1 - cap1 - dn1, money, [ebit1 - tax1, ebit1 - tax1 + da1 - cap1, ebit1 - cap1],
                 "Start from after-tax operating profit, add back non-cash D&A, and subtract reinvestment in capex and working capital."),
    ]
    return L


def l_backtesting(c: Ctx) -> Lesson:
    if c.is_synthetic:
        raise Missing("backtests run on real filings only, never on fictional data")
    bt = backtest(c.session, c.entity_id, today=c.as_of)
    if not bt["rows"]:
        raise Missing("not enough filed history to backtest")
    row = bt["rows"][-1]
    f1, a1 = row["model"]["forecast"][0], row["actual"][0]
    s = bt["summary"]
    L = Lesson("backtesting", "Testing forecasts against what happened", 4, LEVELS[4],
               "A forecast is only useful if it beats simple alternatives on data it has not seen.",
               "Symmetric mean absolute percentage error", "sMAPE = mean of 2 x |F - A| / (|F| + |A|)")
    L.sections = [
        {"heading": "Point-in-time testing", "text": "For each past year, the model uses only facts filed by that date, forecasts revenue for the next three years, and is scored against later filings. Using later data would leak the answer and make the model look better than it is."},
        {"heading": "Baselines", "text": "A model must beat two simple rules: carry last year's growth forward, and assume no change. For annual figures the no-change rule is the seasonal naive forecast."},
        {"heading": "Results (average sMAPE, lower is better)", "table": {"columns": ["Method", "Average sMAPE"], "rows": [
            ["Driver model (mean 3-year growth)", pct(s["model"])], ["Last year's growth", pct(s["last_growth"])], ["No change", pct(s["naive"])]]}},
        {"heading": "Verdict", "text": bt["verdict"]},
    ]
    L.worked = [f"Cutoff {row['cutoff']}: forecast for {row['years'][0]} = {money(f1)}, actual = {money(a1)}",
                f"sMAPE = 2 x |{money(f1)} - {money(a1)}| / ({money(abs(f1))} + {money(abs(a1))}) = {pct(2 * abs(f1 - a1) / (abs(f1) + abs(a1)))}"]
    L.questions = [Question("bt-1", f"The forecast for {row['years'][0]} was {money(f1)} and actual revenue was {money(a1)}. What is the sMAPE for that year?",
                            lambda: 2 * abs(f1 - a1) / (abs(f1) + abs(a1)), pct, [abs(f1 - a1) / abs(a1), abs(f1 - a1) / (abs(f1) + abs(a1)), abs(f1 - a1) / abs(f1)],
                            "sMAPE doubles the absolute error and divides by the sum of absolute forecast and actual, so over- and under-forecasts are treated symmetrically.")]
    return L


CURRICULUM: dict[str, tuple[Callable[[Ctx], Lesson], list[str], str, int]] = {
    "tvm": (l_tvm, [], "Time value of money", 1),
    "three_statements": (l_statements, [], "How the three statements link", 1),
    "annuities": (l_annuities, ["tvm"], "Annuities and perpetuities", 1),
    "working_capital": (l_working_capital, ["three_statements"], "Working capital and the cash conversion cycle", 2),
    "dupont": (l_dupont, ["three_statements"], "DuPont analysis of return on equity", 2),
    "earnings_quality": (l_quality, ["three_statements"], "Quality of earnings and accruals", 2),
    "leverage": (l_leverage, ["three_statements"], "Financial leverage and payout policy", 2),
    "operating_leverage": (l_operating_leverage, ["three_statements"], "Operating leverage and break-even", 2),
    "payout_policy": (l_payout, ["leverage", "tvm"], "Payout policy and value conservation", 3),
    "capm_beta": (l_capm, ["tvm", "leverage"], "Cost of equity: CAPM and the Hamada equation", 3),
    "wacc": (l_wacc, ["capm_beta"], "Weighted average cost of capital", 3),
    "apv": (l_apv, ["wacc"], "Capital structure and adjusted present value", 3),
    "dcf": (l_dcf, ["annuities", "wacc"], "Discounted cash flow valuation", 4),
    "forecasting": (l_forecasting, ["working_capital", "dupont", "dcf"], "Driver-based forecasting", 4),
    "backtesting": (l_backtesting, ["forecasting"], "Testing forecasts against what happened", 4),
}


def concept_graph() -> DiGraph:
    g = DiGraph()
    for lid, (_, prereqs, _, _) in CURRICULUM.items():
        g.add_node(lid)
        for p in prereqs:
            g.add_edge(p, lid)
    return g


def make_ctx(session: Session, entity_id: int, company: str, is_synthetic: bool, as_of: date) -> Ctx:
    facts = load_facts(session, entity_id, as_of)
    return Ctx(session, entity_id, company, is_synthetic, as_of, facts, fiscal_year_ends(facts, limit=100))


def build_lesson(ctx: Ctx, lesson_id: str) -> Lesson:
    if lesson_id not in CURRICULUM:
        raise KeyError(lesson_id)
    lesson = CURRICULUM[lesson_id][0](ctx)
    salt = f"{ctx.entity_id}:{ctx.as_of.isoformat()}"
    for q in lesson.questions:
        q.build(salt).verify()  # reject any quiz whose key does not match
    return lesson
