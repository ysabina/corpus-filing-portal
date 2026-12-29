"""The problem catalogue. Every expected answer is computed here from stored facts or a seeded scenario."""

import math
import random
import statistics
from dataclasses import dataclass

from corpus.challenges.framework import Built, Health, Interpretation, SheetBuilder
from corpus.learning.lessons import Ctx, Missing

M = 1e6


def src(c: Ctx, concept: str, d=None) -> dict | None:
    cell = c.facts.get((concept, d or c.last))
    if not cell:
        return None
    return {"tag": cell.raw_tag, "accession": cell.accession, "filed": cell.filed_at.isoformat(),
            "fact_id": cell.fact_id, "form": cell.form, "value_usd": cell.value, "period": (d or c.last).isoformat()}


def g(c: Ctx, concept: str, d=None) -> float:
    return c.v(concept, d) / M


def H(label: str, level: str) -> Health:
    return Health(label, level)


# ------------------------------------------------------------------ Easy
def p_margins(c: Ctx) -> Built:
    rev, cogs = g(c, "revenue"), g(c, "cost_of_revenue")
    rev0, cogs0 = g(c, "revenue", c.prior), g(c, "cost_of_revenue", c.prior)
    b = SheetBuilder(3)
    b.header("Income statement (USD millions)", [c.fy(c.prior), c.fy(c.last)])
    b.given("rev", "Revenue", [rev0, rev], "usd_m", sources=[src(c, "revenue", c.prior), src(c, "revenue")])
    b.given("cogs", "Cost of revenue", [cogs0, cogs], "usd_m", sources=[src(c, "cost_of_revenue", c.prior), src(c, "cost_of_revenue")])
    b.blank()
    b.header("Your analysis")
    b.target("gp", "Gross profit", [rev0 - cogs0, rev - cogs], "usd_m", "Revenue minus cost of revenue.", "={rev}-{cogs}", bold=True)
    b.target("gm", "Gross margin", [(rev0 - cogs0) / rev0, (rev - cogs) / rev], "pct", "Gross profit divided by revenue.", "={gp}/{rev}")
    b.target("chg", "Change in gross margin (percentage points)", (rev - cogs) / rev - (rev0 - cogs0) / rev0, "pct",
             "Latest margin minus prior margin.", "={gm:C}-{gm:B}", start_col=2)
    b.resolve()
    gm, gm0 = (rev - cogs) / rev, (rev0 - cogs0) / rev0

    def interp(_: dict) -> Interpretation:
        lvl = "good" if gm >= 0.4 else "watch" if gm >= 0.2 else "bad"
        lab = {"good": "Strong pricing power", "watch": "Moderate margin", "bad": "Thin margin"}[lvl]
        return Interpretation(
            f"{c.company} keeps {gm:.1%} of each sales dollar after direct costs, {'up' if gm > gm0 else 'down'} {abs(gm - gm0) * 100:.2f} points from {c.fy(c.prior)}.",
            "Gross margin is the first screen in equity research and credit work: it shows pricing power and the room left to pay for operating costs, interest and tax.",
            "Compare with peers in the same industry. A rising margin with rising revenue points to pricing power; a falling margin can mean cost inflation or discounting.",
            H(lab, lvl),
            [f"Revenue grew {rev / rev0 - 1:.1%} while cost of revenue grew {cogs / cogs0 - 1:.1%}.",
             "When costs grow slower than revenue, the margin widens." if cogs / cogs0 < rev / rev0 else "Costs grew faster than revenue, so the margin narrowed."])

    return Built("Gross margin and its trend",
                 f"Using {c.company}'s last two income statements, compute gross profit and gross margin for each year, then the change in margin.",
                 b.cells, b.targets,
                 [{"title": "What gross margin measures", "animation": "margin",
                   "text": "Revenue is what customers pay. Cost of revenue is what it cost to make or deliver the product. What is left, gross profit, funds everything else. Gross margin expresses it per dollar of sales, so companies of different sizes can be compared."}],
                 [{"name": "Gross profit", "formula": "Revenue - Cost of revenue"}, {"name": "Gross margin", "formula": "Gross profit / Revenue"}],
                 interp, [280, 120, 120], [("Revenue", f"{rev:,.0f}"), ("Cost of revenue", f"{cogs:,.0f}")])


def p_fcf(c: Ctx) -> Built:
    cfo, capex, ni = g(c, "cfo"), g(c, "capex"), g(c, "net_income")
    b = SheetBuilder()
    b.header(f"Cash flow statement, {c.fy(c.last)} (USD millions)", ["Value"])
    b.given("ni", "Net income", ni, "usd_m", sources=[src(c, "net_income")])
    b.given("cfo", "Net cash from operating activities", cfo, "usd_m", sources=[src(c, "cfo")])
    b.given("capex", "Capital expenditure (outflow, negative)", capex, "usd_m", sources=[src(c, "capex")])
    b.blank()
    b.header("Your analysis")
    b.target("fcf", "Free cash flow", cfo + capex, "usd_m", "Operating cash flow plus capex (capex is already negative).", "={cfo}+{capex}", bold=True)
    b.target("conv", "Cash conversion (FCF / net income)", (cfo + capex) / ni, "x", "Free cash flow divided by net income.", "={fcf}/{ni}")
    b.target("reinv", "Reinvestment rate (capex / CFO)", -capex / cfo, "pct", "How much of operating cash goes back into the business.", "=-{capex}/{cfo}")
    b.resolve()
    conv = (cfo + capex) / ni

    def interp(_: dict) -> Interpretation:
        lvl = "good" if conv >= 0.9 else "watch" if conv >= 0.5 else "bad"
        return Interpretation(
            f"{c.company} turned {conv:.2f} dollars of free cash flow out of every dollar of net income, after reinvesting {-capex / cfo:.0%} of operating cash.",
            "Free cash flow is the input to every DCF and the source of dividends, buybacks and debt repayment. Analysts and lenders check that profit turns into cash.",
            "Conversion near or above 1.0x means earnings are backed by cash. Persistent low conversion calls for a look at working capital and capitalised costs.",
            H({"good": "Cash-backed earnings", "watch": "Partial conversion", "bad": "Weak conversion"}[lvl], lvl),
            ["CFO adds back non-cash charges such as depreciation, which is why it usually exceeds net income.",
             "Heavy capex lowers free cash flow today but can raise future revenue."])

    return Built("Free cash flow and conversion",
                 "Build free cash flow from the cash flow statement and test how much of reported profit turns into cash.",
                 b.cells, b.targets,
                 [{"title": "Profit is an opinion, cash is a fact", "animation": "cash-bridge",
                   "text": "Net income follows accrual accounting. Operating cash flow strips out non-cash items and timing. Subtract the money spent on equipment and facilities and you get free cash flow, the cash truly available to investors."}],
                 [{"name": "Free cash flow", "formula": "CFO + Capex (capex negative)"}, {"name": "Cash conversion", "formula": "FCF / Net income"}],
                 interp, [300, 120], [("CFO", f"{cfo:,.0f}"), ("Capex", f"{capex:,.0f}"), ("Net income", f"{ni:,.0f}")])


def p_discount(c: Ctx) -> Built:
    f0 = g(c, "cfo") + g(c, "capex")
    r, gr = 0.08, 0.03
    flows = [f0 * (1 + gr) ** t for t in range(1, 6)]
    dfs = [1 / (1 + r) ** t for t in range(1, 6)]
    pvs = [a * d for a, d in zip(flows, dfs, strict=True)]
    b = SheetBuilder(6)
    b.header("Assumptions", ["Value"])
    b.given("r", "Discount rate", r, "pct", source="Teaching assumption")
    b.given("f0", f"Free cash flow, {c.fy(c.last)} (USD m)", f0, "usd_m", source="CFO + capex from the filing")
    b.given("gr", "Growth per year", gr, "pct", source="Teaching assumption")
    b.blank()
    b.header("Discounting (USD millions)", ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5"])
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    fa = lambda k: "$B$" + b.addr(k)[1:]  # noqa: E731
    b.target("cf", "Free cash flow", flows, "usd_m", "Grow last year's FCF by (1 + g) for each year.", f"={fa('f0')}*(1+{fa('gr')})^{{t}}")
    b.target("df", "Discount factor", dfs, "num", "1 / (1 + r)^t", f"=1/(1+{fa('r')})^{{t}}", abs_tol=1e-4)
    b.target("pv", "Present value", pvs, "usd_m", "Cash flow times discount factor.", "={cf}*{df}")
    b.blank()
    b.target("tot", "Sum of present values", sum(pvs), "usd_m", "Add the present values.", "=SUM({pv:B}:{pv:F})", bold=True)
    b.target("cost", "Value lost to waiting (1 - PV / undiscounted)", 1 - sum(pvs) / sum(flows), "pct", "Compare the PV sum with the plain sum of cash flows.", "=1-{tot}/SUM({cf:B}:{cf:F})")
    b.resolve()
    lost = 1 - sum(pvs) / sum(flows)

    def interp(_: dict) -> Interpretation:
        return Interpretation(
            f"Five years of {c.company}'s growing free cash flow are worth {sum(pvs):,.0f} million today, {lost:.1%} less than the undiscounted total.",
            "Discounting is the core operation of valuation, capital budgeting and bond pricing. Every later level reuses this sheet.",
            "A higher discount rate or later cash flows means a bigger haircut. Long-dated value is the most sensitive to the rate.",
            H(f"Time cost: {lost:.0%} of value", "info"),
            ["Each year further out is divided by (1 + r) once more, so the discount factor falls geometrically.",
             f"Growth of {gr:.0%} partly offsets the {r:.0%} discount rate, so present values fall slowly."])

    return Built("Discount five years of cash flow",
                 "Project five years of free cash flow, discount each year back to today, and measure how much value the time delay costs.",
                 b.cells, b.targets,
                 [{"title": "A dollar later is worth less", "animation": "discount",
                   "text": "Money today can be invested. Waiting means giving up that return, so future cash is divided by (1 + r) for every year of delay. The discount factor is what one future dollar is worth now."}],
                 [{"name": "Discount factor", "formula": "DF_t = 1 / (1 + r)^t"}, {"name": "Present value", "formula": "PV = CF_t x DF_t"},
                  {"name": "Absolute reference", "formula": "$B$5 stays fixed when a formula is copied across"}],
                 interp, [300, 110, 110, 110, 110, 110], [("FCF", f"{f0:,.0f}")])


def p_cash(c: Ctx) -> Built:
    beg = g(c, "cash_incl_restricted", c.prior)
    cfo, cfi, cff = g(c, "cfo"), g(c, "cfi"), g(c, "cff")
    fx = (c.opt("fx_effect") or 0.0) / M
    end = g(c, "cash_incl_restricted")
    b = SheetBuilder()
    b.header(f"Cash roll-forward, {c.fy(c.last)} (USD millions)", ["Value"])
    b.given("beg", "Opening cash (incl. restricted)", beg, "usd_m", sources=[src(c, "cash_incl_restricted", c.prior)])
    b.given("cfo", "Operating cash flow", cfo, "usd_m", sources=[src(c, "cfo")])
    b.given("cfi", "Investing cash flow", cfi, "usd_m", sources=[src(c, "cfi")])
    b.given("cff", "Financing cash flow", cff, "usd_m", sources=[src(c, "cff")])
    b.given("fx", "Exchange rate effect", fx, "usd_m", sources=[src(c, "fx_effect")], source="Not reported, treated as zero")
    b.blank()
    b.header("Your analysis")
    b.target("chg", "Net change in cash", cfo + cfi + cff + fx, "usd_m", "Sum the three sections and FX.", "={cfo}+{cfi}+{cff}+{fx}")
    b.target("end", "Closing cash", beg + cfo + cfi + cff + fx, "usd_m", "Opening cash plus the change.", "={beg}+{chg}", bold=True)
    b.target("self", "Self-funding surplus (CFO + CFI)", cfo + cfi, "usd_m", "Does operating cash cover investment?", "={cfo}+{cfi}")
    b.resolve()

    def interp(_: dict) -> Interpretation:
        ok = cfo + cfi > 0
        return Interpretation(
            f"Your closing cash of {beg + cfo + cfi + cff + fx:,.0f} million compares with {end:,.0f} million reported on the balance sheet, a difference of {beg + cfo + cfi + cff + fx - end:,.0f} million.",
            "The roll-forward is how analysts check that statements tie together, and how treasurers plan liquidity.",
            "If operating cash covers investment, the company funds growth internally and financing flows are a choice. If not, it depends on capital markets.",
            H("Self-funding" if ok else "Relies on external funding", "good" if ok else "watch"),
            [f"Operating cash of {cfo:,.0f} million against investing outflows of {cfi:,.0f} million.",
             f"Financing flows of {cff:,.0f} million: negative usually means dividends, buybacks or debt repayment."])

    return Built("Roll cash forward",
                 "Rebuild the year's cash movement from the cash flow statement and check it against the balance sheet.",
                 b.cells, b.targets,
                 [{"title": "The statements are one system", "animation": "cash-bridge",
                   "text": "The cash flow statement explains why the cash line on the balance sheet changed. Opening cash plus operating, investing and financing flows, plus currency effects, must equal closing cash. If it does not, something is missing."}],
                 [{"name": "Change in cash", "formula": "CFO + CFI + CFF + FX"}, {"name": "Closing cash", "formula": "Opening + Change"}],
                 interp, [300, 120])


# ------------------------------------------------------------------ Medium
def p_wc(c: Ctx) -> Built:
    rev, cogs, ar, inv, ap = (g(c, k) for k in ("revenue", "cost_of_revenue", "receivables", "inventory", "accounts_payable"))
    dso, dio, dpo = ar / rev * 365, inv / cogs * 365, ap / cogs * 365
    ccc = dso + dio - dpo
    b = SheetBuilder()
    b.header(f"{c.fy(c.last)} (USD millions)", ["Value"])
    for k, lab, con in (("rev", "Revenue", "revenue"), ("cogs", "Cost of revenue", "cost_of_revenue"), ("ar", "Accounts receivable", "receivables"),
                        ("inv", "Inventory", "inventory"), ("ap", "Accounts payable", "accounts_payable")):
        b.given(k, lab, g(c, con), "usd_m", sources=[src(c, con)])
    b.blank()
    b.header("Your analysis")
    b.target("dso", "Days sales outstanding", dso, "days", "Receivables / revenue x 365", "={ar}/{rev}*365", abs_tol=0.1)
    b.target("dio", "Days inventory outstanding", dio, "days", "Inventory / cost of revenue x 365", "={inv}/{cogs}*365", abs_tol=0.1)
    b.target("dpo", "Days payables outstanding", dpo, "days", "Payables / cost of revenue x 365", "={ap}/{cogs}*365", abs_tol=0.1)
    b.target("ccc", "Cash conversion cycle", ccc, "days", "DSO + DIO - DPO", "={dso}+{dio}-{dpo}", bold=True, abs_tol=0.1)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        lvl, lab = (("good", "Supplier-funded") if ccc < 0 else ("good", "Efficient cycle") if ccc < 60 else ("watch", "Cash tied up") if ccc < 120 else ("bad", "Stretched cycle"))
        return Interpretation(
            f"Cash is tied up for {ccc:.0f} days between paying suppliers and collecting from customers.",
            "Working capital analysis drives cash flow forecasts, revolver sizing in banking, and supply chain finance decisions.",
            "A negative cycle means suppliers fund the business. A lengthening cycle consumes cash as the company grows.",
            H(lab, lvl),
            [f"Customers pay in about {dso:.0f} days and inventory sits {dio:.0f} days.",
             f"The company pays suppliers in about {dpo:.0f} days, {'longer' if dpo > dso + dio else 'shorter'} than the operating cycle of {dso + dio:.0f} days."])

    return Built("Cash conversion cycle", "Measure how long cash is tied up in receivables and inventory, net of payables.",
                 b.cells, b.targets,
                 [{"title": "Cash goes round in a loop", "animation": "cycle",
                   "text": "Cash buys inventory, inventory becomes a sale, the sale becomes a receivable, the receivable becomes cash. Payables delay the first step. The cycle length is how long each dollar is away."}],
                 [{"name": "DSO", "formula": "AR / Revenue x 365"}, {"name": "DIO", "formula": "Inventory / COGS x 365"},
                  {"name": "DPO", "formula": "AP / COGS x 365"}, {"name": "CCC", "formula": "DSO + DIO - DPO"}],
                 interp, [300, 120])


def p_dupont(c: Ctx) -> Built:
    ni, rev = g(c, "net_income"), g(c, "revenue")
    a1, a0, e1, e0 = g(c, "total_assets"), g(c, "total_assets", c.prior), g(c, "total_equity"), g(c, "total_equity", c.prior)
    aa, ae = (a1 + a0) / 2, (e1 + e0) / 2
    nm, at, em = ni / rev, rev / aa, aa / ae
    b = SheetBuilder(3)
    b.header("Inputs (USD millions)", [c.fy(c.prior), c.fy(c.last)])
    b.given("ni", "Net income", [None, ni], "usd_m", sources=[None, src(c, "net_income")])
    b.given("rev", "Revenue", [None, rev], "usd_m", sources=[None, src(c, "revenue")])
    b.given("ta", "Total assets", [a0, a1], "usd_m", sources=[src(c, "total_assets", c.prior), src(c, "total_assets")])
    b.given("te", "Total equity", [e0, e1], "usd_m", sources=[src(c, "total_equity", c.prior), src(c, "total_equity")])
    b.blank()
    b.header("Your analysis", ["", c.fy(c.last)])
    b.target("aa", "Average total assets", aa, "usd_m", "Average of opening and closing.", "=AVERAGE({ta:B}:{ta:C})", start_col=2)
    b.target("ae", "Average total equity", ae, "usd_m", "Average of opening and closing.", "=AVERAGE({te:B}:{te:C})", start_col=2)
    b.target("nm", "Net margin", nm, "pct", "Net income / revenue", "={ni:C}/{rev:C}", start_col=2)
    b.target("at", "Asset turnover", at, "x", "Revenue / average assets", "={rev:C}/{aa:C}", start_col=2)
    b.target("em", "Equity multiplier", em, "x", "Average assets / average equity", "={aa:C}/{ae:C}", start_col=2)
    b.target("roe", "Return on equity", nm * at * em, "pct", "Multiply the three parts.", "={nm:C}*{at:C}*{em:C}", bold=True, start_col=2)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        driver = "leverage" if em > 3 else "margin" if nm > 0.15 else "turnover"
        lvl = "watch" if driver == "leverage" else "good"
        return Interpretation(
            f"ROE of {nm * at * em:.1%} comes from a {nm:.1%} margin, {at:.2f}x turnover and {em:.2f}x leverage.",
            "DuPont is how equity analysts explain returns and compare business models, and how lenders spot ROE that is borrowed rather than earned.",
            "High ROE from margins or turnover is durable. High ROE from leverage, or from equity shrunk by buybacks, carries more risk.",
            H({"leverage": "Leverage-driven ROE", "margin": "Margin-driven ROE", "turnover": "Turnover-driven ROE"}[driver], lvl),
            [f"The largest contributor relative to a typical company is {driver}.",
             "Buybacks reduce book equity, which raises the equity multiplier without changing operations."])

    return Built("DuPont decomposition", "Split return on equity into profitability, efficiency and leverage.",
                 b.cells, b.targets,
                 [{"title": "Three gears drive ROE", "animation": "dupont",
                   "text": "Return on equity equals net margin times asset turnover times the equity multiplier. Each gear tells a different story: pricing power, efficient use of assets, and how much debt amplifies returns."}],
                 [{"name": "ROE", "formula": "NI/Revenue x Revenue/Avg assets x Avg assets/Avg equity"}],
                 interp, [300, 120, 120])


def p_accruals(c: Ctx) -> Built:
    ni, cfo = g(c, "net_income"), g(c, "cfo")
    a1, a0 = g(c, "total_assets"), g(c, "total_assets", c.prior)
    acc, aa = ni - cfo, (a1 + a0) / 2
    ratio = acc / aa
    b = SheetBuilder(3)
    b.header("Inputs (USD millions)", [c.fy(c.prior), c.fy(c.last)])
    b.given("ni", "Net income", [None, ni], "usd_m", sources=[None, src(c, "net_income")])
    b.given("cfo", "Operating cash flow", [None, cfo], "usd_m", sources=[None, src(c, "cfo")])
    b.given("ta", "Total assets", [a0, a1], "usd_m", sources=[src(c, "total_assets", c.prior), src(c, "total_assets")])
    b.blank()
    b.header("Your analysis", ["", c.fy(c.last)])
    b.target("acc", "Total accruals (NI - CFO)", acc, "usd_m", "Net income minus operating cash flow.", "={ni:C}-{cfo:C}", start_col=2)
    b.target("aa", "Average total assets", aa, "usd_m", "Average of the two balance sheets.", "=AVERAGE({ta:B}:{ta:C})", start_col=2)
    b.target("ratio", "Accrual ratio", ratio, "pct", "Accruals / average assets", "={acc:C}/{aa:C}", bold=True, start_col=2)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        lvl, lab = ("good", "High quality: cash exceeds profit") if ratio < -0.05 else ("good", "Normal accruals") if ratio <= 0.05 else ("bad", "Low quality: profit ahead of cash")
        return Interpretation(
            f"Accruals equal {ratio:.1%} of average assets: reported profit is {'below' if acc < 0 else 'above'} operating cash by {abs(acc):,.0f} million.",
            "Forensic accountants, short sellers and credit analysts use accrual ratios to spot earnings that may not persist.",
            "Research links high accruals with weaker future earnings. A negative ratio, usually from depreciation and tight collections, is reassuring.",
            H(lab, lvl),
            ["Depreciation reduces net income without using cash, which pushes accruals negative for capital-intensive firms.",
             "Rising receivables or capitalised costs push accruals positive."])

    return Built("Earnings quality screen", "Measure how much of reported profit is not yet backed by cash.",
                 b.cells, b.targets,
                 [{"title": "Two scales for profit", "animation": "accrual",
                   "text": "Put net income on one side of a scale and operating cash flow on the other. The gap is accruals. Scaled by assets, it tells you whether earnings run ahead of cash."}],
                 [{"name": "Accrual ratio", "formula": "(Net income - CFO) / Average total assets"}],
                 interp, [300, 120, 120])


def p_credit(c: Ctx) -> Built:
    oi, da, intr, ltd, cash = (g(c, k) for k in ("operating_income", "depreciation", "interest_expense", "long_term_debt", "cash"))
    ebitda = oi + da
    nd = ltd - cash
    lev, cov = nd / ebitda, ebitda / intr
    b = SheetBuilder()
    b.header(f"{c.fy(c.last)} (USD millions)", ["Value"])
    for k, lab, con in (("oi", "Operating income", "operating_income"), ("da", "Depreciation and amortization", "depreciation"),
                        ("int", "Interest expense", "interest_expense"), ("ltd", "Long-term debt", "long_term_debt"), ("cash", "Cash and equivalents", "cash")):
        b.given(k, lab, g(c, con), "usd_m", sources=[src(c, con)])
    b.blank()
    b.header("Your credit memo")
    b.target("ebitda", "EBITDA", ebitda, "usd_m", "Operating income plus D&A.", "={oi}+{da}")
    b.target("nd", "Net debt", nd, "usd_m", "Long-term debt minus cash.", "={ltd}-{cash}")
    b.target("lev", "Net leverage (net debt / EBITDA)", lev, "x", "Turns of EBITDA.", "={nd}/{ebitda}", bold=True, abs_tol=0.01)
    b.target("cov", "Interest coverage (EBITDA / interest)", cov, "x", "How many times EBITDA covers interest.", "={ebitda}/{int}", bold=True, abs_tol=0.01)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        if lev < 1.5 and cov > 8:
            lab, lvl = "Strong investment-grade profile", "good"
        elif lev < 3 and cov > 4:
            lab, lvl = "Investment-grade profile", "good"
        elif lev < 5 and cov > 2:
            lab, lvl = "High-yield profile", "watch"
        else:
            lab, lvl = "Distressed profile", "bad"
        return Interpretation(
            f"Net debt is {lev:.2f}x EBITDA and EBITDA covers interest {cov:.1f} times.",
            "Leverage and coverage are the first two numbers in every credit committee memo, loan covenant and rating report.",
            "Banks typically set covenants such as net leverage below 3.5x and coverage above 3x. Breaching them triggers renegotiation.",
            H(lab, lvl),
            ["Negative net debt means the company holds more cash than long-term debt." if nd < 0 else f"Net debt of {nd:,.0f} million against EBITDA of {ebitda:,.0f} million.",
             "Profiles are indicative teaching bands, not a credit rating."])

    return Built("Credit memo: leverage and coverage", "Prepare the two headline credit metrics a lending committee asks for first.",
                 b.cells, b.targets,
                 [{"title": "How a lender sees a company", "animation": "leverage",
                   "text": "A lender asks two questions: how many years of earnings would repay the debt, and how comfortably do earnings cover interest. EBITDA approximates cash earnings before financing."}],
                 [{"name": "EBITDA", "formula": "Operating income + D&A"}, {"name": "Net leverage", "formula": "(Debt - Cash) / EBITDA"},
                  {"name": "Coverage", "formula": "EBITDA / Interest expense"}],
                 interp, [300, 120])


# ------------------------------------------------------------------ Hard
def p_wacc(c: Ctx) -> Built:
    tax_raw, pre = g(c, "income_tax"), g(c, "pretax_income")
    ltd, eq, intr = g(c, "long_term_debt"), g(c, "total_equity"), g(c, "interest_expense")
    rf, mrp, pb, pde = 0.04, 0.05, 1.10, 0.30
    t = tax_raw / pre
    de = ltd / eq
    bu = pb / (1 + (1 - t) * pde)
    bl = bu * (1 + (1 - t) * de)
    re = rf + bl * mrp
    rd = intr / ltd
    we, wd = eq / (eq + ltd), ltd / (eq + ltd)
    wacc = we * re + wd * rd * (1 - t)
    b = SheetBuilder()
    b.header("From the filing (USD millions)", ["Value"])
    for k, lab, con in (("tax", "Income tax expense", "income_tax"), ("pre", "Income before taxes", "pretax_income"),
                        ("ltd", "Long-term debt (book)", "long_term_debt"), ("eq", "Total equity (book)", "total_equity"), ("int", "Interest expense", "interest_expense")):
        b.given(k, lab, g(c, con), "usd_m", sources=[src(c, con)])
    b.header("Market assumptions", ["Value"])
    b.given("rf", "Risk-free rate", rf, "pct", source="Assumption")
    b.given("mrp", "Market risk premium", mrp, "pct", source="Assumption")
    b.given("pb", "Peer levered beta", pb, "num", source="Assumption")
    b.given("pde", "Peer D/E", pde, "num", source="Assumption")
    b.blank()
    b.header("Your build")
    b.target("t", "Effective tax rate", t, "pct", "Tax expense / pretax income", "={tax}/{pre}")
    b.target("de", "Book D/E", de, "num", "Debt / equity", "={ltd}/{eq}", abs_tol=1e-3)
    b.target("bu", "Unlevered beta", bu, "num", "Peer beta / (1 + (1 - t) x peer D/E)", "={pb}/(1+(1-{t})*{pde})", abs_tol=1e-3)
    b.target("bl", "Relevered beta", bl, "num", "Unlevered beta x (1 + (1 - t) x D/E)", "={bu}*(1+(1-{t})*{de})", abs_tol=1e-3)
    b.target("re", "Cost of equity (CAPM)", re, "pct", "rf + beta x MRP", "={rf}+{bl}*{mrp}")
    b.target("rd", "Pre-tax cost of debt", rd, "pct", "Interest / debt", "={int}/{ltd}")
    b.target("wacc", "WACC", wacc, "pct", "E/V x re + D/V x rd x (1 - t)", "={eq}/({eq}+{ltd})*{re}+{ltd}/({eq}+{ltd})*{rd}*(1-{t})", bold=True)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        return Interpretation(
            f"{c.company} must earn about {wacc:.2%} on new investment to satisfy both lenders and shareholders.",
            "WACC is the discount rate in a firm-level DCF and the hurdle rate in capital budgeting and M&A.",
            "Accept projects whose return exceeds WACC. Because book values stand in for market values here, treat the number as a teaching estimate.",
            H(f"Hurdle rate {wacc:.1%}", "info"),
            [f"Equity weight {we:.0%}: the cost of equity dominates." if we > 0.6 else f"Debt weight {wd:.0%} pulls WACC down through the cheaper, tax-shielded debt.",
             "Relevering raises beta when the company carries more debt than the peer."])

    return Built("Build a cost of capital", "From tax, debt and equity in the filing plus market assumptions, build the WACC step by step.",
                 b.cells, b.targets,
                 [{"title": "Blending two required returns", "animation": "wacc",
                   "text": "Shareholders and lenders each require a return. WACC blends them by their share of capital. Debt is cheaper, and interest is tax deductible, so its cost enters after tax."},
                  {"title": "Hamada: moving beta between capital structures", "animation": "leverage",
                   "text": "A peer's beta includes the peer's debt. Unlever it to get business risk alone, then relever at the target's debt-to-equity ratio. The formula assumes riskless debt and a stable debt ratio."}],
                 [{"name": "CAPM", "formula": "re = rf + beta x MRP"}, {"name": "Hamada", "formula": "beta_L = beta_U x (1 + (1 - t) x D/E)"},
                  {"name": "WACC", "formula": "E/V x re + D/V x rd x (1 - t)"}],
                 interp, [300, 120])


def p_dcf(c: Ctx) -> Built:
    f0 = g(c, "cfo") + g(c, "capex")
    revs = [g(c, "revenue", d) for d in c.periods[-4:]]
    gr = min(max(statistics.fmean(b2 / a - 1 for a, b2 in zip(revs, revs[1:], strict=False)), -0.05), 0.15)
    r, tg = 0.08, 0.025
    nd = g(c, "long_term_debt") - g(c, "cash")
    flows = [f0 * (1 + gr) ** t for t in range(1, 6)]
    dfs = [1 / (1 + r) ** t for t in range(1, 6)]
    pvs = [a * d for a, d in zip(flows, dfs, strict=True)]
    tv = flows[-1] * (1 + tg) / (r - tg)
    pvtv = tv * dfs[-1]
    ev = sum(pvs) + pvtv
    b = SheetBuilder(6)
    b.header("Inputs", ["Value"])
    b.given("f0", f"Free cash flow {c.fy(c.last)} (USD m)", f0, "usd_m", source="CFO + capex from the filing")
    b.given("g", "Growth, years 1-5", round(gr, 4), "pct", source="Mean revenue growth, last 3 years, capped -5% to 15%")
    b.given("r", "Discount rate (WACC)", r, "pct", source="Assumption")
    b.given("tg", "Terminal growth", tg, "pct", source="Assumption")
    b.given("nd", "Net debt (USD m)", nd, "usd_m", source="Long-term debt - cash, from the filing")
    gr = round(gr, 4)
    flows = [f0 * (1 + gr) ** t for t in range(1, 6)]
    pvs = [a * d for a, d in zip(flows, dfs, strict=True)]
    tv = flows[-1] * (1 + tg) / (r - tg)
    pvtv = tv * dfs[-1]
    ev = sum(pvs) + pvtv
    b.blank()
    b.header("Projection (USD millions)", ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5"])
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    fa = lambda k: "$B$" + b.addr(k)[1:]  # noqa: E731
    b.target("cf", "Free cash flow", flows, "usd_m", "FCF_0 x (1 + g)^t", f"={fa('f0')}*(1+{fa('g')})^{{t}}")
    b.target("df", "Discount factor", dfs, "num", "1 / (1 + r)^t", f"=1/(1+{fa('r')})^{{t}}", abs_tol=1e-4)
    b.target("pv", "Present value", pvs, "usd_m", "CF x DF", "={cf}*{df}")
    b.blank()
    b.header("Valuation (USD millions)", ["Value"])
    b.target("spv", "Sum of PV, years 1-5", sum(pvs), "usd_m", "SUM of the PV row", "=SUM({pv:B}:{pv:F})")
    b.target("tv", "Terminal value at year 5", tv, "usd_m", "FCF_5 x (1 + g_T) / (r - g_T)", f"={{cf:F}}*(1+{fa('tg')})/({fa('r')}-{fa('tg')})")
    b.target("pvtv", "PV of terminal value", pvtv, "usd_m", "TV x DF_5", "={tv}*{df:F}")
    b.target("ev", "Enterprise value", ev, "usd_m", "Sum of PV + PV of TV", "={spv}+{pvtv}", bold=True)
    b.target("eqv", "Equity value", ev - nd, "usd_m", "EV - net debt", f"={{ev}}-{fa('nd')}", bold=True)
    b.target("share", "Terminal value share of EV", pvtv / ev, "pct", "PV of TV / EV", "={pvtv}/{ev}")
    b.resolve()
    share = pvtv / ev

    def interp(_: dict) -> Interpretation:
        lvl, lab = ("good", "Balanced valuation") if share < 0.6 else ("watch", "Terminal-heavy valuation") if share < 0.8 else ("bad", "Mostly terminal value")
        return Interpretation(
            f"The DCF values {c.company}'s operations at {ev:,.0f} million and its equity at {ev - nd:,.0f} million; {share:.0%} of value sits in the terminal value.",
            "DCF is the intrinsic valuation used in equity research, fairness opinions, M&A and impairment tests.",
            "Compare equity value with market capitalisation to judge whether the market price implies more or less growth than your inputs. A terminal-heavy result means small changes in r or g swing the answer.",
            H(lab, lvl),
            [f"Growth of {gr:.1%} against a discount rate of {r:.0%} drives the explicit period.",
             f"Terminal growth of {tg:.1%} must stay below long-run nominal GDP growth to be credible."])

    return Built("Build a two-stage DCF", "Project five years of free cash flow, discount them, add a terminal value, and bridge to equity value.",
                 b.cells, b.targets,
                 [{"title": "Two stages of value", "animation": "dcf",
                   "text": "Forecast cash flows for a few years where you can reason about the business, then capture everything after with a growing perpetuity. Discount both to today at the cost of capital."},
                  {"title": "Why terminal value dominates", "animation": "discount",
                   "text": "A perpetuity starting in year 6 covers decades of cash flow, so it often holds most of the value. That is why analysts always show sensitivity to r and g."}],
                 [{"name": "Terminal value", "formula": "TV = FCF_N x (1 + g) / (r - g)"}, {"name": "EV", "formula": "Sum PV(FCF) + PV(TV)"},
                  {"name": "Equity value", "formula": "EV - Net debt"}],
                 interp, [300, 110, 110, 110, 110, 110], [("FCF", f"{f0:,.0f}"), ("Net debt", f"{nd:,.0f}")])


def p_capacity(c: Ctx) -> Built:
    oi, da = g(c, "operating_income"), g(c, "depreciation")
    ex = g(c, "long_term_debt") - g(c, "cash")
    rate, maxlev, mincov = 0.06, 3.0, 4.0
    ebitda = oi + da
    d1, d2 = maxlev * ebitda, ebitda / (mincov * rate)
    cap = min(d1, d2)
    b = SheetBuilder()
    b.header(f"{c.fy(c.last)} (USD millions)", ["Value"])
    b.given("oi", "Operating income", oi, "usd_m", sources=[src(c, "operating_income")])
    b.given("da", "Depreciation and amortization", da, "usd_m", sources=[src(c, "depreciation")])
    b.given("ex", "Existing net debt", ex, "usd_m", source="Long-term debt - cash, from the filing")
    b.header("Term sheet", ["Value"])
    b.given("rate", "Interest rate on new debt", rate, "pct", source="Assumption")
    b.given("maxlev", "Maximum net leverage covenant", maxlev, "x", source="Assumption")
    b.given("mincov", "Minimum interest coverage covenant", mincov, "x", source="Assumption")
    b.blank()
    b.header("Your sizing")
    b.target("ebitda", "EBITDA", ebitda, "usd_m", "Operating income + D&A", "={oi}+{da}")
    b.target("d1", "Debt allowed by leverage test", d1, "usd_m", "Max leverage x EBITDA", "={maxlev}*{ebitda}")
    b.target("d2", "Debt allowed by coverage test", d2, "usd_m", "EBITDA / (min coverage x rate)", "={ebitda}/({mincov}*{rate})")
    b.target("cap", "Debt capacity (binding constraint)", cap, "usd_m", "The smaller of the two.", "=MIN({d1},{d2})", bold=True)
    b.target("head", "Headroom over existing net debt", cap - ex, "usd_m", "Capacity minus existing net debt.", "={cap}-{ex}", bold=True)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        binding = "leverage" if d1 < d2 else "coverage"
        return Interpretation(
            f"Under these covenants {c.company} could carry {cap:,.0f} million of net debt; the {binding} test binds. Headroom is {cap - ex:,.0f} million.",
            "Debt sizing is daily work in leveraged finance, corporate banking and LBO modelling.",
            "Lenders size to the tightest constraint. If headroom is positive the company can fund buybacks, capex or acquisitions with debt.",
            H("Room to borrow" if cap > ex else "Over the covenant limit", "good" if cap > ex else "bad"),
            [f"The leverage test allows {d1:,.0f} million and the coverage test {d2:,.0f} million.",
             "Higher interest rates shrink the coverage test, which is why rate rises cut debt capacity."])

    return Built("Size a loan against covenants", "As a corporate banker, size the maximum debt the company can carry under two covenants.",
                 b.cells, b.targets,
                 [{"title": "Two walls, one door", "animation": "capacity",
                   "text": "Each covenant sets a ceiling on debt. The leverage test caps debt as a multiple of EBITDA. The coverage test caps interest, and so debt, given the rate. The lower ceiling is the capacity."}],
                 [{"name": "Leverage limit", "formula": "D = max leverage x EBITDA"}, {"name": "Coverage limit", "formula": "D = EBITDA / (min coverage x r)"},
                  {"name": "Capacity", "formula": "MIN(leverage limit, coverage limit)"}],
                 interp, [300, 120])


def p_backtest(c: Ctx) -> Built:
    ps = c.periods
    if len(ps) < 6:
        raise Missing("needs at least six fiscal years")
    hist, nxt = ps[-6:-2], ps[-2]
    revs = [g(c, "revenue", d) for d in hist]
    actual = g(c, "revenue", nxt)
    grs = [b2 / a - 1 for a, b2 in zip(revs, revs[1:], strict=False)]
    mg = statistics.fmean(grs)
    fc = revs[-1] * (1 + mg)
    sm = 2 * abs(fc - actual) / (abs(fc) + abs(actual))
    naive = 2 * abs(revs[-1] - actual) / (abs(revs[-1]) + abs(actual))
    b = SheetBuilder(5)
    b.header("Revenue known at the cutoff (USD millions)", [c.fy(d) for d in hist])
    b.given("rev", "Revenue", revs, "usd_m", sources=[src(c, "revenue", d) for d in hist])
    b.blank()
    b.header("Your forecast", ["", c.fy(hist[1]), c.fy(hist[2]), c.fy(hist[3])])
    b.target("gr", "Annual growth", grs, "pct", "This year / last year - 1", "={rev}/{rev:-1}-1", start_col=2)
    b.target("mg", "Mean growth", mg, "pct", "Average of the three growth rates", "=AVERAGE({gr:C}:{gr:E})", start_col=4)
    b.target("fc", f"Forecast for {c.fy(nxt)}", fc, "usd_m", "Last revenue x (1 + mean growth)", "={rev:E}*(1+{mg:E})", bold=True, start_col=4)
    b.blank()
    b.header("Out-of-sample test", ["", "", "", c.fy(nxt)])
    b.given("act", f"Actual revenue {c.fy(nxt)}", [None, None, None, actual], "usd_m", sources=[None, None, None, src(c, "revenue", nxt)])
    b.target("sm", "sMAPE of your forecast", sm, "pct", "2|F - A| / (|F| + |A|)", "=2*ABS({fc:E}-{act:E})/(ABS({fc:E})+ABS({act:E}))", bold=True, start_col=4)
    b.target("nv", "sMAPE of no-change forecast", naive, "pct", "Use last known revenue as the forecast.", "=2*ABS({rev:E}-{act:E})/(ABS({rev:E})+ABS({act:E}))", start_col=4)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        beat = sm < naive
        lvl = "good" if sm < 0.05 else "watch" if sm < 0.15 else "bad"
        return Interpretation(
            f"Your forecast missed by {sm:.1%} (sMAPE); the no-change forecast missed by {naive:.1%}.",
            "Out-of-sample testing is how quant researchers, FP&A teams and sell-side analysts prove a model adds value.",
            "A model is only worth using if it beats simple baselines on data it has not seen. " + ("This one did." if beat else "This one did not, so prefer the simpler rule here."),
            H({"good": "Accurate", "watch": "Usable", "bad": "Unreliable"}[lvl] + (", beats baseline" if beat else ", loses to baseline"), lvl if beat else "bad"),
            ["Only revenue filed before the cutoff was used, so the test has no look-ahead bias.",
             f"Growth rates were {', '.join(f'{x:.1%}' for x in grs)}."])

    return Built("Forecast, then test it", "Forecast next year's revenue from data available at a past cutoff, then score it against what was actually reported.",
                 b.cells, b.targets,
                 [{"title": "No peeking", "animation": "forecast",
                   "text": "A backtest pretends you are standing at a past date. You may use only what had been filed then. The future is revealed only after you commit, and you compare against a naive baseline."}],
                 [{"name": "Growth", "formula": "g_t = R_t / R_(t-1) - 1"}, {"name": "sMAPE", "formula": "2|F - A| / (|F| + |A|)"}],
                 interp, [300, 110, 110, 110, 110])


# ------------------------------------------------------------------ Expert (fictional scenarios)
def _seed(c: Ctx) -> int:
    import hashlib
    return int(hashlib.sha256(c.company.encode()).hexdigest()[:8], 16) % 10_000


@dataclass
class Scenario:
    seed: int

    def rng(self, salt: str) -> random.Random:
        return random.Random(f"{self.seed}:{salt}")


def p_lbo(c: Ctx) -> Built:
    rng = Scenario(_seed(c)).rng("lbo")
    e0 = round(rng.uniform(80, 160), 1)
    mult = round(rng.uniform(8.0, 10.5), 1)
    lev = round(rng.uniform(4.5, 6.0), 1)
    gr = round(rng.uniform(0.04, 0.09), 3)
    rate = round(rng.uniform(0.07, 0.10), 3)
    conv = round(rng.uniform(0.40, 0.55), 2)
    ev0 = e0 * mult
    d0 = e0 * lev
    eq0 = ev0 - d0
    eb, it, fc, debt = [], [], [], []
    d = d0
    for t in range(1, 6):
        e = e0 * (1 + gr) ** t
        i = d * rate
        f = e * conv - i
        d = d - f
        eb.append(e)
        it.append(i)
        fc.append(f)
        debt.append(d)
    exit_ev = eb[-1] * mult
    exit_eq = exit_ev - debt[-1]
    moic = exit_eq / eq0
    irr = moic ** (1 / 5) - 1
    b = SheetBuilder(6)
    b.header("Deal terms (fictional, USD millions)", ["Value"])
    b.given("e0", "Entry EBITDA", e0, "usd_m", source="Fictional scenario")
    b.given("mult", "Entry and exit EV / EBITDA", mult, "x", source="Fictional scenario")
    b.given("lev", "Debt at entry (x EBITDA)", lev, "x", source="Fictional scenario")
    b.given("gr", "EBITDA growth", gr, "pct", source="Fictional scenario")
    b.given("rate", "Interest rate", rate, "pct", source="Fictional scenario")
    b.given("conv", "Cash conversion (pre-interest FCF / EBITDA)", conv, "pct", source="Fictional scenario")
    b.blank()
    b.header("Sources and uses", ["Value"])
    fa = lambda k: "$B$" + b.addr(k)[1:]  # noqa: E731
    b.target("ev0", "Entry enterprise value", ev0, "usd_m", "EBITDA x multiple", "={e0}*{mult}")
    b.target("d0", "Entry debt", d0, "usd_m", "EBITDA x leverage", "={e0}*{lev}")
    b.target("eq0", "Sponsor equity", eq0, "usd_m", "EV - debt", "={ev0}-{d0}", bold=True)
    b.blank()
    b.header("Debt schedule (cash sweep)", ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5"])
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    b.target("eb", "EBITDA", eb, "usd_m", "Entry EBITDA x (1 + g)^t", f"={fa('e0')}*(1+{fa('gr')})^{{t}}")
    b.target("it", "Interest on opening debt", it, "usd_m", "Opening debt x rate (year 1 opens at entry debt)",
             [f"={fa('d0')}*{fa('rate')}"] + [f"={{db:-1}}*{fa('rate')}"] * 4)
    b.target("fc", "Cash available to repay debt", fc, "usd_m", "EBITDA x conversion - interest", f"={{eb}}*{fa('conv')}-{{it}}")
    b.target("db", "Closing debt", debt, "usd_m", "Opening debt - repayment", [f"={fa('d0')}-{{fc}}"] + ["={db:-1}-{fc}"] * 4)
    b.blank()
    b.header("Returns", ["Value"])
    b.target("xev", "Exit enterprise value", exit_ev, "usd_m", "Year-5 EBITDA x exit multiple", f"={{eb:F}}*{fa('mult')}")
    b.target("xeq", "Exit equity", exit_eq, "usd_m", "Exit EV - closing debt", "={xev}-{db:F}")
    b.target("moic", "Multiple of invested capital", moic, "x", "Exit equity / entry equity", "={xeq}/{eq0}", abs_tol=0.01)
    b.target("irr", "IRR", irr, "pct", "MOIC^(1/5) - 1", "={moic}^(1/5)-1", bold=True)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        lvl, lab = ("good", "Meets 20% sponsor hurdle") if irr >= 0.20 else ("watch", "Below hurdle, above cost of equity") if irr >= 0.15 else ("bad", "Pass on the deal")
        return Interpretation(
            f"The sponsor turns {eq0:,.0f} million into {exit_eq:,.0f} million: {moic:.2f}x and an IRR of {irr:.1%}.",
            "LBO models are the core test in private equity and leveraged finance interviews, and the basis for sponsor bids.",
            "Returns come from three sources: EBITDA growth, debt paydown, and multiple change (zero here). Sponsors typically need 20% or more.",
            H(lab, lvl),
            [f"Debt falls from {d0:,.0f} to {debt[-1]:,.0f} million as cash is swept.",
             f"EBITDA growth adds {(eb[-1] - e0) * mult:,.0f} million of enterprise value at exit."])

    return Built("LBO: sponsor returns", f"FICTIONAL. A sponsor buys {c.company}. Build sources and uses, a five-year debt schedule with a full cash sweep, and the returns.",
                 b.cells, b.targets,
                 [{"title": "Buy with debt, repay with the company's cash", "animation": "lbo",
                   "text": "A leveraged buyout funds most of the price with debt. The company's own cash flow repays it. At exit, the shrinking debt and growing earnings both flow to the equity, magnifying returns."}],
                 [{"name": "Equity", "formula": "EV - Debt"}, {"name": "Interest", "formula": "Opening debt x rate"},
                  {"name": "MOIC", "formula": "Exit equity / Entry equity"}, {"name": "IRR (single exit)", "formula": "MOIC^(1/n) - 1"}],
                 interp, [300, 110, 110, 110, 110, 110])


def p_project(c: Ctx) -> Built:
    rng = Scenario(_seed(c)).rng("project")
    capex = round(rng.uniform(400, 700), 0)
    rev0 = round(capex * rng.uniform(0.16, 0.22), 1)
    opex0 = round(rev0 * rng.uniform(0.25, 0.35), 1)
    esc_r, esc_o = 0.02, 0.03
    gear = round(rng.uniform(0.60, 0.75), 2)
    rate = round(rng.uniform(0.055, 0.075), 3)
    n = 8
    cf = [rev0 * (1 + esc_r) ** (t - 1) - opex0 * (1 + esc_o) ** (t - 1) for t in range(1, n + 1)]
    debt = capex * gear
    ds = debt * rate / (1 - (1 + rate) ** -n)
    dscr = [x / ds for x in cf]
    llcr = sum(x / (1 + rate) ** t for t, x in enumerate(cf, 1)) / debt
    b = SheetBuilder(9)
    b.header("Project terms (fictional, USD millions)", ["Value"])
    b.given("capex", "Construction cost", capex, "usd_m", source="Fictional scenario")
    b.given("rev0", "Year-1 revenue", rev0, "usd_m", source="Fictional scenario")
    b.given("opex0", "Year-1 operating cost", opex0, "usd_m", source="Fictional scenario")
    b.given("er", "Revenue escalation", esc_r, "pct", source="Fictional scenario")
    b.given("eo", "Cost escalation", esc_o, "pct", source="Fictional scenario")
    b.given("gear", "Gearing (debt / cost)", gear, "pct", source="Fictional scenario")
    b.given("rate", "Loan interest rate", rate, "pct", source="Fictional scenario")
    b.given("n", "Loan tenor (years)", n, "num", source="Fictional scenario")
    b.blank()
    fa = lambda k: "$B$" + b.addr(k)[1:]  # noqa: E731
    b.header("Debt", ["Value"])
    b.target("debt", "Senior debt", debt, "usd_m", "Cost x gearing", "={capex}*{gear}")
    b.target("ds", "Annual debt service (level annuity)", ds, "usd_m", "PMT: D x r / (1 - (1 + r)^-n)", "={debt}*{rate}/(1-(1+{rate})^-{n})", bold=True)
    b.blank()
    b.header("Operations", [f"Y{t}" for t in range(1, n + 1)])
    b.given("t", "Year", list(range(1, n + 1)), "num")
    b.target("cf", "CFADS (revenue - opex)", cf, "usd_m", "Revenue and cost each escalate from year 1.",
             f"={fa('rev0')}*(1+{fa('er')})^({{t}}-1)-{fa('opex0')}*(1+{fa('eo')})^({{t}}-1)")
    b.target("dscr", "DSCR", dscr, "x", "CFADS / debt service", f"={{cf}}/{fa('ds')}", abs_tol=0.005)
    b.blank()
    b.header("Lender tests", ["Value"])
    first, last = b.addr("cf", 1), b.addr("cf", n)
    b.target("min", "Minimum DSCR", min(dscr), "x", "MIN of the DSCR row", f"=MIN({b.addr('dscr', 1)}:{b.addr('dscr', n)})", bold=True, abs_tol=0.005)
    b.target("avg", "Average DSCR", statistics.fmean(dscr), "x", "AVERAGE of the DSCR row", f"=AVERAGE({b.addr('dscr', 1)}:{b.addr('dscr', n)})", abs_tol=0.005)
    b.target("llcr", "LLCR", llcr, "x", "NPV of CFADS at the loan rate / debt", f"=NPV({{rate}},{first}:{last})/{{debt}}", bold=True, abs_tol=0.005)
    b.resolve()
    mn = min(dscr)

    def interp(_: dict) -> Interpretation:
        lvl, lab = ("good", "Bankable") if mn >= 1.30 else ("watch", "Marginal: resize or sculpt debt") if mn >= 1.15 else ("bad", "Not bankable as structured")
        worst = dscr.index(mn) + 1
        return Interpretation(
            f"Minimum DSCR is {mn:.2f}x in year {worst}; LLCR is {llcr:.2f}x.",
            "Project finance banks size non-recourse loans on DSCR and LLCR for infrastructure, energy and PPP deals.",
            "Lenders typically require a minimum DSCR of 1.30x for merchant-free contracted assets. If costs escalate faster than revenue, coverage erodes over time, so sculpt repayments or lower gearing.",
            H(lab, lvl),
            [f"Costs escalate at {esc_o:.0%} against revenue at {esc_r:.0%}, so CFADS {'falls' if cf[-1] < cf[0] else 'rises'} over the tenor.",
             "A level annuity keeps debt service flat, so DSCR tracks CFADS."])

    return Built("Project finance: debt coverage", "FICTIONAL. Size senior debt for a new project, build CFADS and DSCR across the loan, and run the lender tests.",
                 b.cells, b.targets,
                 [{"title": "The cash waterfall", "animation": "waterfall",
                   "text": "In project finance the loan is repaid only from the project's own cash. Revenue pays operating costs first; what is left, cash flow available for debt service, pays the lenders; equity gets the rest."},
                  {"title": "DSCR and LLCR", "animation": "capacity",
                   "text": "DSCR is each year's CFADS divided by that year's debt service. LLCR compares the present value of CFADS over the loan life with the debt outstanding. Both are covenant tests."}],
                 [{"name": "Annuity payment", "formula": "PMT = D x r / (1 - (1 + r)^-n)"}, {"name": "DSCR", "formula": "CFADS / Debt service"},
                  {"name": "LLCR", "formula": "NPV(r, CFADS over loan life) / Debt"}, {"name": "Excel NPV", "formula": "NPV(rate, range) discounts the first cell by one period"}],
                 interp, [300] + [96] * n)


def _tree(rng: random.Random):
    v0 = round(rng.uniform(80, 120), 1)
    vol = round(rng.uniform(0.25, 0.40), 2)
    rf = 0.04
    u = math.exp(vol)
    d = 1 / u
    p = (math.exp(rf) - d) / (u - d)
    return v0, vol, rf, u, d, p


def p_expand(c: Ctx) -> Built:
    rng = Scenario(_seed(c)).rng("expand")
    v0, vol, rf, u, d, p = _tree(rng)
    inv = round(v0 * rng.uniform(1.02, 1.10), 1)
    k = round(rng.uniform(0.3, 0.5), 2)
    cost = round(v0 * rng.uniform(0.30, 0.40), 1)
    vuu, vud, vdd = v0 * u * u, v0, v0 * d * d
    pay = [max(k * x - cost, 0) for x in (vuu, vud, vdd)]
    disc = math.exp(-rf)
    ou, od = disc * (p * pay[0] + (1 - p) * pay[1]), disc * (p * pay[1] + (1 - p) * pay[2])
    o0 = disc * (p * ou + (1 - p) * od)
    static = v0 - inv
    b = SheetBuilder(4)
    b.header("Project (fictional, USD millions)", ["Value"])
    b.given("v0", "PV of project cash flows today", v0, "usd_m", source="Fictional scenario")
    b.given("inv", "Investment required today", inv, "usd_m", source="Fictional scenario")
    b.given("vol", "Volatility of project value", vol, "pct", source="Fictional scenario")
    b.given("rf", "Risk-free rate (continuous)", rf, "pct", source="Fictional scenario")
    b.given("k", "Expansion: extra scale (share of value)", k, "pct", source="Option term")
    b.given("cost", "Expansion cost at year 2", cost, "usd_m", source="Option term")
    b.blank()
    b.header("Tree parameters", ["Value"])
    b.target("u", "Up factor u = e^vol", u, "num", "EXP(vol)", "=EXP({vol})", abs_tol=1e-4)
    b.target("d", "Down factor d = 1/u", d, "num", "1 / u", "=1/{u}", abs_tol=1e-4)
    b.target("p", "Risk-neutral probability", p, "num", "(e^rf - d) / (u - d)", "=(EXP({rf})-{d})/({u}-{d})", abs_tol=1e-4)
    b.blank()
    b.header("Year 2 nodes", ["Up-up", "Up-down", "Down-down"])
    b.target("v2", "Project value", [vuu, vud, vdd], "usd_m", "V0 x u^2, V0, V0 x d^2", ["={v0:B}*{u:B}^2", "={v0:B}", "={v0:B}*{d:B}^2"])
    b.target("pay", "Option payoff: MAX(k x V - cost, 0)", pay, "usd_m", "Expand only if it adds value.", "=MAX({k:B}*{v2}-{cost:B},0)")
    b.blank()
    b.header("Roll back", ["Up", "Down"])
    b.target("o1", "Option value, year 1", [ou, od], "usd_m", "e^-rf x (p x up + (1 - p) x down)",
             ["=EXP(-{rf:B})*({p:B}*{pay:B}+(1-{p:B})*{pay:C})", "=EXP(-{rf:B})*({p:B}*{pay:C}+(1-{p:B})*{pay:D})"])
    b.target("o0", "Option value today", o0, "usd_m", "Discount the year-1 values the same way.", "=EXP(-{rf:B})*({p:B}*{o1:B}+(1-{p:B})*{o1:C})", bold=True)
    b.blank()
    b.header("Decision", ["Value"])
    b.target("st", "Static NPV (V0 - I)", static, "usd_m", "Without the option", "={v0}-{inv}")
    b.target("xn", "Expanded NPV", static + o0, "usd_m", "Static NPV + option value", "={st}+{o0}", bold=True)
    b.resolve()

    def interp(_: dict) -> Interpretation:
        flips = static < 0 < static + o0
        return Interpretation(
            f"The option to expand is worth {o0:,.1f} million; NPV moves from {static:,.1f} to {static + o0:,.1f} million.",
            "Real options value flexibility in R&D, natural resources, platform investments and staged venture funding, where a static DCF undervalues the right to act later.",
            "Accept if expanded NPV is positive. " + ("Here the option turns a reject into an accept." if flips else "Here the decision does not change, but the option adds value."),
            H("Accept: flexibility pays" if static + o0 > 0 else "Reject even with flexibility", "good" if static + o0 > 0 else "bad"),
            [f"Volatility of {vol:.0%} widens the tree, which raises option value: flexibility is worth most under uncertainty.",
             "Risk-neutral probabilities let you discount at the risk-free rate."])

    return Built("Real option to expand", "FICTIONAL. Value the right to scale up a project in year 2 using a two-step binomial tree, then decide.",
                 b.cells, b.targets,
                 [{"title": "A decision tree that prices flexibility", "animation": "tree",
                   "text": "Project value moves up or down each year. At year 2 you choose whether to expand, so you only take the good branches. Roll the payoffs back with risk-neutral probabilities to get today's value of that choice."}],
                 [{"name": "u, d", "formula": "u = e^sigma, d = 1/u"}, {"name": "p", "formula": "(e^r - d) / (u - d)"},
                  {"name": "Call payoff", "formula": "MAX(k x V - cost, 0)"}, {"name": "Roll back", "formula": "e^-r x (p x Vu + (1 - p) x Vd)"}],
                 interp, [300, 110, 110, 110])


def p_abandon(c: Ctx) -> Built:
    rng = Scenario(_seed(c)).rng("abandon")
    v0, vol, rf, u, d, p = _tree(rng)
    inv = round(v0 * rng.uniform(1.00, 1.08), 1)
    sal = round(v0 * rng.uniform(0.80, 0.92), 1)
    disc = math.exp(-rf)
    v1 = [v0 * u, v0 * d]
    v2 = [v0 * u * u, v0, v0 * d * d]
    put2 = [max(sal - x, 0) for x in v2]
    cont = [disc * (p * put2[0] + (1 - p) * put2[1]), disc * (p * put2[1] + (1 - p) * put2[2])]
    ex1 = [max(sal - x, 0) for x in v1]
    o1 = [max(a, b2) for a, b2 in zip(ex1, cont, strict=True)]
    o0 = disc * (p * o1[0] + (1 - p) * o1[1])
    static = v0 - inv
    b = SheetBuilder(4)
    b.header("Project (fictional, USD millions)", ["Value"])
    b.given("v0", "PV of project cash flows today", v0, "usd_m", source="Fictional scenario")
    b.given("inv", "Investment today", inv, "usd_m", source="Fictional scenario")
    b.given("vol", "Volatility", vol, "pct", source="Fictional scenario")
    b.given("rf", "Risk-free rate (continuous)", rf, "pct", source="Fictional scenario")
    b.given("sal", "Salvage value if abandoned (year 1 or 2)", sal, "usd_m", source="Option term")
    b.blank()
    b.header("Tree parameters", ["Value"])
    b.target("u", "Up factor", u, "num", "EXP(vol)", "=EXP({vol})", abs_tol=1e-4)
    b.target("d", "Down factor", d, "num", "1 / u", "=1/{u}", abs_tol=1e-4)
    b.target("p", "Risk-neutral probability", p, "num", "(e^rf - d) / (u - d)", "=(EXP({rf})-{d})/({u}-{d})", abs_tol=1e-4)
    b.blank()
    b.header("Year 2", ["Up-up", "Up-down", "Down-down"])
    b.target("v2", "Project value", v2, "usd_m", "V0 x u^2, V0, V0 x d^2", ["={v0:B}*{u:B}^2", "={v0:B}", "={v0:B}*{d:B}^2"])
    b.target("p2", "Abandon payoff: MAX(salvage - V, 0)", put2, "usd_m", "Walk away only if salvage beats staying.", "=MAX({sal:B}-{v2},0)")
    b.blank()
    b.header("Year 1 (early exercise check)", ["Up", "Down"])
    b.target("v1", "Project value", v1, "usd_m", "V0 x u, V0 x d", ["={v0:B}*{u:B}", "={v0:B}*{d:B}"])
    b.target("cn", "Continuation value", cont, "usd_m", "Discounted expected year-2 payoff",
             ["=EXP(-{rf:B})*({p:B}*{p2:B}+(1-{p:B})*{p2:C})", "=EXP(-{rf:B})*({p:B}*{p2:C}+(1-{p:B})*{p2:D})"])
    b.target("o1", "Option value: MAX(abandon now, continue)", o1, "usd_m", "Compare exercising now with waiting.", "=MAX({sal:B}-{v1},{cn})")
    b.blank()
    b.header("Decision", ["Value"])
    b.target("o0", "Abandonment option today", o0, "usd_m", "Roll back year 1", "=EXP(-{rf:B})*({p:B}*{o1:B}+(1-{p:B})*{o1:C})", bold=True)
    b.target("st", "Static NPV", static, "usd_m", "V0 - investment", "={v0}-{inv}")
    b.target("xn", "NPV with abandonment option", static + o0, "usd_m", "Static + option", "={st}+{o0}", bold=True)
    b.resolve()
    early = ex1[1] > cont[1]

    def interp(_: dict) -> Interpretation:
        return Interpretation(
            f"The right to abandon is worth {o0:,.1f} million, lifting NPV from {static:,.1f} to {static + o0:,.1f} million." + (" After a bad first year it is optimal to abandon immediately." if early else ""),
            "Abandonment options matter in mining, drug development and any project with resaleable assets. Lenders also value them as downside protection.",
            "An American-style option can be exercised early, so at each node compare exercising now with the value of waiting.",
            H("Accept: downside is protected" if static + o0 > 0 else "Reject even with the exit", "good" if static + o0 > 0 else "bad"),
            ["The option acts like a put on the project with strike equal to salvage value.",
             "Early exercise happens when salvage minus value exceeds the discounted value of keeping the choice open."])

    return Built("Real option to abandon", "FICTIONAL. Value an American-style option to abandon a project for its salvage value, checking for early exercise.",
                 b.cells, b.targets,
                 [{"title": "An insurance policy on the project", "animation": "tree",
                   "text": "If things go badly you can sell the assets for salvage. That floor is a put option. Because you can use it in year 1 or year 2, check at every node whether walking away now beats waiting."}],
                 [{"name": "Put payoff", "formula": "MAX(Salvage - V, 0)"}, {"name": "American node", "formula": "MAX(exercise now, discounted continuation)"}],
                 interp, [300, 110, 110, 110])


# ------------------------------------------------------------------ Company workspace: market and implied projects
def p_market(c: Ctx) -> Built:
    q = c.market
    if not q or not q.get("price") or not q.get("shares"):
        raise Missing("no delayed quote is available for this company right now")
    price, shares_m = q["price"], q["shares"] / M
    ni, ebit, da = g(c, "net_income"), g(c, "operating_income"), g(c, "depreciation")
    debt, cash = g(c, "long_term_debt"), g(c, "cash")
    mcap = price * shares_m
    ev = mcap + debt - cash
    ebitda = ebit + da
    when = (q.get("market_time") or q.get("fetched_at") or "")[:10]
    ysrc = {"note": f"Yahoo Finance via yfinance, delayed, {when}. Personal-use data, not from a filing.", "source_record_id": q.get("source_record_id")}
    b = SheetBuilder(2)
    b.header(f"Market inputs ({q.get('currency') or 'USD'})", ["Value"])
    b.given("px", "Share price", price, "num", sources=[ysrc])
    b.given("sh", "Shares outstanding (millions)", shares_m, "num", sources=[ysrc])
    b.blank()
    b.header(f"From the {c.fy(c.last)} 10-K (USD millions)", ["Value"])
    b.given("ni", "Net income", ni, "usd_m", sources=[src(c, "net_income")])
    b.given("ebit", "Operating income", ebit, "usd_m", sources=[src(c, "operating_income")])
    b.given("da", "Depreciation and amortisation", da, "usd_m", sources=[src(c, "depreciation")])
    b.given("debt", "Long-term debt", debt, "usd_m", sources=[src(c, "long_term_debt")])
    b.given("cash", "Cash", cash, "usd_m", sources=[src(c, "cash")])
    b.blank()
    b.header("What the market is paying", ["Value"])
    b.target("mcap", "Market capitalisation", mcap, "usd_m", "Price x shares (in millions).", "={px:B}*{sh:B}", bold=True)
    b.target("ev", "Enterprise value", ev, "usd_m", "Market cap + debt - cash.", "={mcap:B}+{debt:B}-{cash:B}", bold=True)
    b.target("ebitda", "EBITDA", ebitda, "usd_m", "Operating income + D&A.", "={ebit:B}+{da:B}")
    b.target("evx", "EV / EBITDA", ev / ebitda, "x", "Enterprise value divided by EBITDA.", "={ev:B}/{ebitda:B}", bold=True)
    b.target("pe", "Price / earnings", mcap / ni, "x", "Market cap divided by net income.", "={mcap:B}/{ni:B}", bold=True)
    b.target("ey", "Earnings yield", ni / mcap, "pct", "Net income divided by market cap: the inverse of P/E.", "={ni:B}/{mcap:B}")
    b.resolve()

    def interp(_: dict) -> Interpretation:
        x = ev / ebitda
        lvl = "info" if 6 <= x <= 20 else "watch"
        return Interpretation(
            f"Investors pay {x:.1f}x last year's EBITDA for the whole business and {mcap / ni:.1f}x its earnings for the shares.",
            "Trading multiples are the first sanity check in equity research and in banking pitch books: a DCF far away from them needs a reason.",
            "Compare these with peers in the same industry and with your DCF. A multiple is a price, not a value: it says what the market expects, not whether it is right.",
            H(f"EV/EBITDA {x:.1f}x" + ("" if lvl == "info" else ", unusual"), lvl),
            [f"The price is a delayed Yahoo Finance quote from {when}; the earnings are from the {c.fy(c.last)} 10-K, so they are a year apart.",
             "Enterprise value adds debt and subtracts cash so it prices the business before financing, which is why it pairs with EBITDA."])

    return Built("Market check: what investors pay", "Combine a delayed share price with the latest 10-K to compute market value, enterprise value and the two multiples analysts quote first.",
                 b.cells, b.targets,
                 [{"title": "Price versus value", "animation": "leverage",
                   "text": "The share price times the shares gives the market value of equity. Add debt and subtract cash to price the whole business, the enterprise value. Dividing by earnings turns those prices into multiples you can compare across companies."}],
                 [{"name": "Market cap", "formula": "Price x Shares"}, {"name": "Enterprise value", "formula": "Market cap + Debt - Cash"},
                  {"name": "EV / EBITDA", "formula": "EV / EBITDA"}, {"name": "P/E", "formula": "Market cap / Net income"}],
                 interp, [300, 140], [("Quote", f"{price} {q.get('currency')} on {when}")])


def p_implied_project(c: Ctx) -> Built:
    ps = c.periods
    if len(ps) < 6:
        raise Missing("needs six fiscal years to rebuild and test a past program")
    yrs = ps[-6:]
    capex = [g(c, "capex", d) for d in yrs]  # negative: cash spent
    cfo = [g(c, "cfo", d) for d in yrs]
    rev = [g(c, "revenue", d) for d in yrs]
    gcx = [capex[0] - capex[i] for i in (1, 2)]  # spend above the base year's level
    if sum(gcx) <= 0:
        raise Missing("capex did not rise above the base year, so there is no program to rebuild")
    dcfo = [cfo[i] - cfo[0] for i in range(1, 6)]
    gr = (rev[1] / rev[0] - 1 + rev[2] / rev[1] - 1) / 2
    fc = [dcfo[1] * (1 + gr) ** k for k in (1, 2, 3)]
    r = 0.08
    disc = [(1 + r) ** t for t in range(1, 6)]
    npv_f = -gcx[0] / disc[0] - gcx[1] / disc[1] + sum(fc[k] / disc[k + 2] for k in range(3))
    npv_a = -gcx[0] / disc[0] - gcx[1] / disc[1] + sum(dcfo[k + 2] / disc[k + 2] for k in range(3))
    sf, sa = sum(fc), sum(dcfo[2:])
    sm = 2 * abs(sf - sa) / (abs(sf) + abs(sa)) if (sf or sa) else 0.0
    cols = [c.fy(d) for d in yrs]
    b = SheetBuilder(7)
    b.header("Reported (USD millions)", [f"{cols[0]} base"] + cols[1:])
    b.given("capex", "Capital expenditure (cash out, negative)", capex, "usd_m", sources=[src(c, "capex", d) for d in yrs])
    b.given("cfo", "Operating cash flow", cfo, "usd_m", sources=[src(c, "cfo", d) for d in yrs])
    b.given("rev", "Revenue", rev, "usd_m", sources=[src(c, "revenue", d) for d in yrs])
    b.blank()
    b.header("Rebuild the program (implied, not a disclosed project)", ["", cols[1], cols[2], cols[3], cols[4], cols[5]])
    b.target("gcx", "Spend above base-year capex", gcx, "usd_m", "Base capex minus this year's capex (both negative).", "={capex:B}-{capex}", start_col=2)
    b.target("dcfo", "Operating cash flow above base year", dcfo, "usd_m", "This year's CFO minus the base year's.", "={cfo}-{cfo:B}", start_col=2)
    b.blank()
    b.header(f"Forecast made with data filed by {cols[2]}", ["", "", cols[2], cols[3], cols[4], cols[5]])
    b.target("g", "Mean revenue growth to the cutoff", gr, "pct", "Average of the two growth rates from the base year.", "=AVERAGE({rev:C}/{rev:B}-1,{rev:D}/{rev:C}-1)", start_col=3)
    b.target("fc", "Forecast extra cash flow", fc, "usd_m", f"Start from the {cols[2]} uplift and grow it at the mean rate each year.",
             ["={dcfo:D}*(1+{g:D})", "={fc:E}*(1+{g:D})", "={fc:F}*(1+{g:D})"], start_col=4)
    b.given("r", "Hurdle rate (assumption, not from a filing)", r, "pct", source="Assumption: 8% hurdle rate, editable in your own copy.")
    b.target("npvf", "NPV of the program as forecast", npv_f, "usd_m", "Spend in years 1-2 is negative; forecast uplifts in years 3-5; discount year t by (1 + r)^t.",
             "=-{gcx:C}/(1+{r:B})-{gcx:D}/(1+{r:B})^2+{fc:E}/(1+{r:B})^3+{fc:F}/(1+{r:B})^4+{fc:G}/(1+{r:B})^5", bold=True)
    b.blank()
    b.header("Backtest against what was later reported", ["Value"])
    b.target("npva", "NPV of the program as it turned out", npv_a, "usd_m", "Same as the forecast NPV, using the reported uplifts.",
             "=-{gcx:C}/(1+{r:B})-{gcx:D}/(1+{r:B})^2+{dcfo:E}/(1+{r:B})^3+{dcfo:F}/(1+{r:B})^4+{dcfo:G}/(1+{r:B})^5", bold=True)
    b.target("sm", "sMAPE of forecast vs reported uplift (years 3-5 total)", sm, "pct", "2|F - A| / (|F| + |A|) on the three-year sums.",
             "=2*ABS(SUM({fc:E}:{fc:G})-SUM({dcfo:E}:{dcfo:G}))/(ABS(SUM({fc:E}:{fc:G}))+ABS(SUM({dcfo:E}:{dcfo:G})))")
    b.resolve()

    def interp(_: dict) -> Interpretation:
        lvl = "good" if npv_a > 0 and sm < 0.25 else "watch" if npv_a > 0 else "bad"
        return Interpretation(
            f"Treating the {cols[1]}-{cols[2]} capex step-up as one project, it was worth {npv_f:,.0f}m at an 8% hurdle on the forecast and {npv_a:,.0f}m on what was reported; the forecast missed the uplift by {sm:.0%}.",
            "Post-investment reviews and capital allocation reports compare what a program promised with what it delivered; lenders run the same test before refinancing a project.",
            ("The program paid back above the hurdle." if npv_a > 0 else "On these numbers the program did not clear the hurdle.") + " Because every dollar of cash flow growth is credited to it, this is an upper bound: acquisitions, pricing and the cycle also move operating cash flow.",
            H(("Cleared the hurdle" if npv_a > 0 else "Below the hurdle") + (", forecast close" if sm < 0.25 else ", forecast far off"), lvl),
            ["Implied, not disclosed: filings report total capex, not one project's cash flows.",
             f"The forecast used only figures for {cols[0]} to {cols[2]}; {cols[3]} to {cols[5]} were revealed after it was made.",
             "The 8% hurdle rate is an assumption. Use the WACC problem's result for this company to replace it in your own copy."])

    return Built("Implied project: rebuild and backtest a capex program",
                 "Treat a past rise in capital spending as one project, forecast its cash payoff with only the data filed at the time, then test the forecast against what the company later reported.",
                 b.cells, b.targets,
                 [{"title": "A project hidden in the statements", "animation": "waterfall",
                   "text": "Filings show total capital spending, not each project. When spending steps up for two years, you can treat the extra spend as one program and the later rise in operating cash flow as its payoff. That credits all growth to the program, so it is an upper bound."},
                  {"title": "Forecast first, then look", "animation": "forecast",
                   "text": "Stand at the end of year 2 and forecast the payoff using only what had been filed. Then reveal years 3 to 5 and score the forecast. This is how a post-investment review works."}],
                 [{"name": "Spend above base", "formula": "Capex_base - Capex_t"}, {"name": "Uplift", "formula": "CFO_t - CFO_base"},
                  {"name": "NPV", "formula": "Sum CF_t / (1 + r)^t"}, {"name": "sMAPE", "formula": "2|F - A| / (|F| + |A|)"}],
                 interp, [330, 120, 110, 110, 110, 110, 110], [("Hurdle", "8% assumption")])


@dataclass
class Spec:
    id: str
    title: str
    difficulty: str
    track: str
    pattern: str
    requires: tuple[str, ...]
    builder: object
    fictional: bool = False
    unlocks: str = ""
    needs_market: bool = False
    market_only: bool = False  # built on official market data, not on a company; never labelled FICTIONAL
    workspace_only: bool = False  # shown in a company's analysis tree, not in the 16-problem ladder


CATALOGUE: list[Spec] = [
    Spec("gross-margin", "Gross margin and its trend", "Easy", "Foundations", "Subtotal and ratio", ("revenue", "cost_of_revenue"), p_margins, unlocks="margins"),
    Spec("free-cash-flow", "Free cash flow and conversion", "Easy", "Foundations", "Cash bridge", ("cfo", "capex", "net_income"), p_fcf, unlocks="fcf"),
    Spec("discounting", "Discount five years of cash flow", "Easy", "Foundations", "Discounting a series", ("cfo", "capex"), p_discount, unlocks="discount"),
    Spec("cash-rollforward", "Roll cash forward", "Easy", "Foundations", "Roll-forward", ("cfo", "cfi", "cff", "cash_incl_restricted"), p_cash, unlocks="cash"),
    Spec("cash-cycle", "Cash conversion cycle", "Medium", "Statement analysis", "Days conversion", ("revenue", "cost_of_revenue", "receivables", "inventory", "accounts_payable"), p_wc, unlocks="cycle"),
    Spec("dupont", "DuPont decomposition", "Medium", "Statement analysis", "Multiplicative decomposition", ("net_income", "revenue", "total_assets", "total_equity"), p_dupont, unlocks="dupont"),
    Spec("earnings-quality", "Earnings quality screen", "Medium", "Statement analysis", "Quality check", ("net_income", "cfo", "total_assets"), p_accruals, unlocks="quality"),
    Spec("credit-memo", "Credit memo: leverage and coverage", "Medium", "Banking", "Credit metrics", ("operating_income", "depreciation", "interest_expense", "long_term_debt", "cash"), p_credit, unlocks="credit"),
    Spec("wacc", "Build a cost of capital", "Hard", "Valuation", "Weighted blend", ("income_tax", "pretax_income", "long_term_debt", "total_equity", "interest_expense"), p_wacc, unlocks="wacc"),
    Spec("dcf", "Build a two-stage DCF", "Hard", "Valuation", "Two-stage valuation", ("cfo", "capex", "revenue", "long_term_debt", "cash"), p_dcf, unlocks="dcf"),
    Spec("debt-capacity", "Size a loan against covenants", "Hard", "Banking", "Constraint solving", ("operating_income", "depreciation", "long_term_debt", "cash"), p_capacity, unlocks="capacity"),
    Spec("backtest", "Forecast, then test it", "Hard", "Prediction", "Out-of-sample testing", ("revenue",), p_backtest, unlocks="forecast"),
    Spec("lbo", "LBO: sponsor returns", "Expert", "Banking", "Leveraged returns", (), p_lbo, True, "lbo"),
    Spec("project-finance", "Project finance: debt coverage", "Expert", "Project finance", "Waterfall and coverage", (), p_project, True, "project"),
    Spec("option-expand", "Real option to expand", "Expert", "Real options", "Binomial call", (), p_expand, True, "options"),
    Spec("option-abandon", "Real option to abandon", "Expert", "Real options", "American put", (), p_abandon, True, "options"),
    Spec("market-check", "Market check: what investors pay", "Medium", "Valuation", "Market multiples",
         ("net_income", "operating_income", "depreciation", "long_term_debt", "cash"), p_market, unlocks="market", needs_market=True, workspace_only=True),
    Spec("implied-project", "Implied project: rebuild and backtest", "Hard", "Project finance", "Implied program backtest",
         ("capex", "cfo", "revenue"), p_implied_project, unlocks="project-backtest", workspace_only=True),
]


def _pro() -> list[Spec]:
    from corpus.challenges.markets_real import EQUITY, MARKETS
    from corpus.challenges.pro import PRO
    from corpus.challenges.rates_real import REAL_RATES
    from corpus.challenges.variants import VE, V
    return ([Spec(i, t, "Professional", tr, pat, (), fn, True) for i, t, tr, pat, fn in PRO]
            + [Spec(i, t, "Professional", tr, pat, (), fn, market_only=True) for i, t, tr, pat, fn in REAL_RATES + MARKETS + V]
            + [Spec(i, t, "Professional", tr, pat, (), fn, True) for i, t, tr, pat, fn in EQUITY + VE])


CATALOGUE += _pro()
BY_ID = {s.id: s for s in CATALOGUE}
