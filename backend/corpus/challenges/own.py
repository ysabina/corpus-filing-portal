"""Analyse your own statement: the learner types a few lines from any statement they have, and the
same sheet engine builds and grades a ratio analysis. Inputs are labelled "Your input" and are
never stored; they are not filed facts.
"""

from corpus.challenges.framework import Built, Health, Interpretation, SheetBuilder

FIELDS: list[tuple[str, str]] = [
    ("revenue", "Revenue"), ("cogs", "Cost of revenue"), ("op_income", "Operating income"),
    ("interest", "Interest expense"), ("net_income", "Net income"), ("cfo", "Cash from operations"),
    ("capex", "Capital expenditure"), ("cur_assets", "Current assets"), ("cur_liab", "Current liabilities"),
    ("total_assets", "Total assets"), ("debt", "Total debt"), ("equity", "Total equity"),
]
SRC = "Your input"


class OwnError(ValueError):
    pass


def build(v: dict[str, float]) -> Built:
    vals = {k: float(v[k]) for k, _ in FIELDS if v.get(k) is not None}
    if "revenue" not in vals or vals["revenue"] <= 0:
        raise OwnError("Enter a positive revenue")
    b = SheetBuilder(2)
    b.header("Your statement (as entered)", ["Value"])
    for k, label in FIELDS:
        if k in vals:
            b.given(k, label, vals[k], "usd_m", source=SRC)
    b.blank()
    b.header("Analysis", ["Value"])
    has = vals.__contains__
    pos = lambda k: has(k) and vals[k] > 0  # noqa: E731
    R = vals["revenue"]
    out: list[str] = []
    if has("cogs"):
        b.target("gm", "Gross margin", (R - vals["cogs"]) / R, "pct", "(Revenue - cost of revenue) / revenue", "=({revenue}-{cogs})/{revenue}")
        out.append("gm")
    if has("op_income"):
        b.target("om", "Operating margin", vals["op_income"] / R, "pct", "Operating income / revenue", "={op_income}/{revenue}")
    if has("net_income"):
        b.target("nm", "Net margin", vals["net_income"] / R, "pct", "Net income / revenue", "={net_income}/{revenue}")
    if has("net_income") and pos("equity"):
        b.target("roe", "Return on equity", vals["net_income"] / vals["equity"], "pct", "Net income / equity", "={net_income}/{equity}")
    if has("net_income") and pos("total_assets"):
        b.target("roa", "Return on assets", vals["net_income"] / vals["total_assets"], "pct", "Net income / total assets", "={net_income}/{total_assets}")
    if has("cur_assets") and pos("cur_liab"):
        b.target("cr", "Current ratio", vals["cur_assets"] / vals["cur_liab"], "x", "Current assets / current liabilities", "={cur_assets}/{cur_liab}", abs_tol=0.01)
    if has("debt") and pos("equity"):
        b.target("de", "Debt to equity", vals["debt"] / vals["equity"], "x", "Debt / equity", "={debt}/{equity}", abs_tol=0.01)
    if has("op_income") and pos("interest"):
        b.target("ic", "Interest coverage", vals["op_income"] / vals["interest"], "x", "Operating income / interest", "={op_income}/{interest}", abs_tol=0.01)
    if has("cfo") and has("capex"):
        fcf = vals["cfo"] - abs(vals["capex"])
        b.target("fcf", "Free cash flow", fcf, "usd_m", "CFO - capex", "={cfo}-ABS({capex})")
        if has("net_income") and vals["net_income"] != 0:
            b.target("conv", "Cash conversion (FCF / net income)", fcf / vals["net_income"], "x", "FCF / net income", "={fcf}/{net_income}", abs_tol=0.01)
    if not b.targets:
        raise OwnError("Add at least one more line, such as cost of revenue or net income")
    b.resolve()
    ex = {t.label: t.expected for t in b.targets}
    why = []
    if "Net margin" in ex:
        why.append(f"You keep {ex['Net margin']:.1%} of each dollar of revenue as profit.")
    if "Current ratio" in ex:
        why.append(f"Current assets cover short-term bills {ex['Current ratio']:.2f} times.")
    if "Interest coverage" in ex:
        why.append(f"Operating income covers interest {ex['Interest coverage']:.1f} times.")
    lvl = "good" if ex.get("Net margin", 0) > 0.1 else "watch" if ex.get("Net margin", 0) > 0 else "info"
    interp = Interpretation("A ratio read of the statement you entered.", "The same ratios analysts, lenders and FP&A teams start every review with.",
                            "Compare each ratio with last year and with two peers before drawing a conclusion.",
                            Health("Profitable" if ex.get("Net margin", 0) > 0 else "Check profitability", lvl), why or ["Add more lines for a fuller read."])
    return Built("Analyse your own statement", "Built from the numbers you entered. Fill each analysis cell with a formula that points at your inputs.",
                 b.cells, b.targets, [{"title": "Your numbers, the same checks", "text": "The answer key is computed in code from your inputs, exactly as for filed statements. Nothing you type is saved on the server."}],
                 [{"name": "Margin", "formula": "Profit line / revenue"}, {"name": "ROE", "formula": "Net income / equity"},
                  {"name": "Coverage", "formula": "Operating income / interest"}, {"name": "FCF", "formula": "CFO - capex"}],
                 lambda _v: interp, [300, 140])
