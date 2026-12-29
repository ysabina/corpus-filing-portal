"""Objectives per trader career, with KPIs and pass thresholds.

A skill counts as mastered only after the learner passes it in MASTERY distinct cases, each case a
different circumstance (another pair, ratio, window, side or market path). Every case is graded in code.
Side: "sell" (dealing for clients, market making, inventory) or "buy" (investing for a fund) or "both".
Tier: template (structure given), guided (fewer hints), advanced (end-to-end study, no hints).
"""

MASTERY = 3

# A case passes when every KPI holds. The values are the published thresholds.
KPIS = [
    {"id": "cells", "label": "Cells correct", "threshold": "100% of targets, inside each cell's tolerance"},
    {"id": "reveal", "label": "No reveal", "threshold": "Solution never revealed"},
    {"id": "hints", "label": "Hints", "threshold": "At most 1 hint"},
    {"id": "time", "label": "Time", "threshold": "Within the case's target minutes"},
]
STUDY_KPIS = [
    {"id": "stages", "label": "Stages", "threshold": "Every numeric stage accepted"},
    {"id": "memo", "label": "Memo", "threshold": "Rubric score of 3 out of 5 or more"},
    {"id": "trade", "label": "Trade booked", "threshold": "Hedge within 2% of the risk-neutral size"},
    {"id": "chat", "label": "Counterparty", "threshold": "Issue resolved in the chat"},
]
SIDES = {
    "sell": "Sell side: banks and dealers. You quote clients, make markets, hold inventory and hedge it. Paid on flow and spread.",
    "buy": "Buy side: funds and asset managers. You invest for the fund, execute through brokers and answer to a portfolio manager. Paid on performance.",
    "both": "Done on both sides of the street.",
    "corp": "Corporate: inside an operating company, using markets rather than making them.",
}


def _o(oid, title, side, tier, minutes, cases, study=None, why=""):
    return {"id": oid, "title": title, "side": side, "tier": tier, "minutes": minutes, "cases": cases, "study": study, "why": why}


OBJECTIVES: dict[str, list[dict]] = {
    "rates-trader": [
        _o("rt-price", "Price bonds and read the curve", "both", "template", 20, ["bond-price", "duration", "bootstrap", "swap-value"],
           why="Every rates conversation starts from price, yield and duration."),
        _o("rt-hedge", "Hedge curve risk in DV01", "sell", "guided", 25, ["dv01-hedge", "ust-flattener-dec26", "ust-10s30s-dec26", "ust-2s5s-dec26"],
           study="rs-curve-dec26", why="A dealer who buys a client's 10-year must hedge it within minutes."),
        _o("rt-carry", "Fund positions and earn carry", "buy", "guided", 25, ["repo", "carry-roll", "fra", "breakeven"],
           why="Funds hold positions for carry and roll, financed in repo."),
    ],
    "fx-trader": [
        _o("fx-cross", "Price crosses and attribute moves", "sell", "template", 15, ["fx-cross-dec26", "fx-cross-gbp-q4", "fx-cross-aud-nov", "fx-cross-nzd-dec"],
           why="Sales quotes a client a cross; the trader prices it off the dollar legs."),
        _o("fx-risk", "Size FX risk with volatility and VaR", "both", "guided", 25, ["fx-var-dec26", "fx-var-eur", "fx-var-gbp", "fx-var-aud"],
           study="fs-yen-dec26",
           why="Limits are set in VaR; each pair carries its own volatility."),
    ],
    "commodities-trader": [
        _o("cm-crack", "Price refining margins", "both", "template", 20, ["oil-crack-dec26", "oil-crack-211", "oil-crack-532"],
           study="os-refiner-dec26", why="A refiner's margin is the crack; the ratio should match its yield."),
        _o("cm-basis", "Hedge physical cargoes", "sell", "guided", 20, ["oil-basis-dec26", "oil-basis-wti", "oil-basis-gas"],
           why="Trading houses hedge inventory with the liquid benchmark and keep the basis."),
        _o("cm-curve", "Read the futures curve", "buy", "guided", 15, ["oil-curve-2024", "oil-curve-mar", "oil-curve-apr"],
           why="Commodity funds earn or pay roll yield depending on the curve's shape."),
    ],
    "equity-trader": [
        _o("eq-exec", "Execute and report transaction costs", "both", "template", 20, ["eq-tca", "eq-tca-sell", "eq-tca-quiet"],
           study="es-exec", why="Buy-side traders are judged on TCA; brokers report it to keep the flow."),
        _o("eq-hedge", "Hedge beta and isolate alpha", "buy", "guided", 15, ["eq-beta-hedge", "eq-beta-up", "eq-beta-high"],
           why="A PM hedges the market to show stock-picking alone."),
        _o("eq-rv", "Trade relative value with discipline", "buy", "guided", 20, ["eq-pairs", "eq-pairs-low", "eq-pairs-band"],
           why="Stat-arb trades only past a threshold; inside the band, no trade is the trade."),
    ],
}

# Career-level side, used for filters on the careers list.
CAREER_SIDE = {"rates-trader": "both", "fx-trader": "both", "commodities-trader": "both", "equity-trader": "both", "ib-analyst": "sell",
               "equity-research": "sell", "lev-fin": "sell", "restructuring": "sell", "valuation-advisory": "sell", "market-risk": "sell",
               "credit-analyst": "both", "private-equity": "buy", "asset-management": "buy", "corp-dev-fpa": "corp", "project-finance": "corp"}


def case_passed(p: dict | None) -> bool:
    return bool(p and p.get("solved") and not p.get("revealed") and p.get("kpi"))


def status(cid: str, progress: dict[str, dict]) -> list[dict]:
    out = []
    for o in OBJECTIVES.get(cid, []):
        passed = [c for c in o["cases"] if case_passed(progress.get(c))]
        out.append({**o, "passed": passed, "mastered": len(passed) >= MASTERY, "need": MASTERY})
    return out


# ---------- theory modules, kept separate from the calculation tasks ----------
CME_CRACK = {"name": "CME Group, An introduction to crack spreads", "url": "https://www.cmegroup.com/articles/whitepapers/an-introduction-to-crack-spreads.html"}
EIA_CRACK = {"name": "EIA, crack spread explainer", "url": "https://www.eia.gov/todayinenergy/includes/CrackSpread_Explain.php"}
H10 = {"name": "Federal Reserve H.10 foreign exchange rates", "url": "https://www.federalreserve.gov/releases/h10/current/"}
UST = {"name": "U.S. Treasury daily par yield curve", "url": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve"}
EIA_FUT = {"name": "EIA NYMEX futures prices", "url": "https://www.eia.gov/dnav/pet/pet_pri_fut_s1_d.htm"}


# What each symbol means, keyed by formula name. Display only.
WHERE: dict[str, str] = {
    "Bond price": "P: price per 100 face. c: coupon per period, per 100 face. y: yield per period. n: periods to maturity.",
    "Modified duration": "D_mod: modified duration. P: price. ∂P/∂y: change in price per unit change in yield.",
    "Spot from par (bootstrap)": "s_n: n-year spot (zero) rate. c_n: n-year par yield, used as the coupon. s_t: spot rates already found for earlier years. Solve one maturity at a time.",
    "Forward rate": "f_(m,n): annual rate agreed today for borrowing from year m to year n. s_m, s_n: m and n-year spot rates. The power 1/(n - m) annualises it; it is 1 for a one-year forward.",
    "DV01": "DV01: dollar change for a 1bp move in yield. D_mod: modified duration. P: price. 0.0001: one basis point.",
    "Hedge ratio": "N: face of the position. N_hedge: face of the hedge. DV01_pos, DV01_hedge: DV01 per unit face of each.",
    "Carry": "y: bond yield. r_repo: repo rate paid to finance it.",
    "Break-even": "Δy*: yield rise that wipes out carry and roll. roll: gain from rolling down the curve. D_mod: modified duration.",
    "Cross rate": "Each pair is units of the second currency per one of the first, so the dollars cancel.",
    "Log split": "a, b: percentage moves of the two dollar legs. c: move in the cross. Log returns add; percentages do not.",
    "Log return": "r_t: log return on day t. S_t, S_(t-1): rate today and yesterday.",
    "Parametric VaR": "VaR: one-day loss not exceeded 99% of the time. z_0.99: 2.326. σ_d: daily volatility. N: notional.",
    "Annualise": "σ_a: annual volatility. σ_d: daily volatility. 252: trading days a year.",
    "3:2:1 crack": "G: gasoline. D: diesel (heating oil). C: crude. All in $/bbl.",
    "Hedged P&L": "Π: P&L after the hedge. ΔP_cargo: change in the physical price. ΔF_hedge: change in the hedge future. What is left is basis.",
    "Roll yield": "F_1, F_2: front and second-month futures. 12: monthly to annual. Positive in backwardation.",
    "VWAP": "p_i, v_i: price and volume of each trade.",
    "Shortfall": "IS: implementation shortfall. s: +1 for a buy, -1 for a sell. p bar: average fill. p_0: arrival price. p_c: close. q: shares filled. Q: order size.",
    "Contracts": "N: futures contracts. V: portfolio value. β: portfolio beta. F: futures price. m: contract multiplier.",
    "Alpha": "α: return not explained by the market. r_p: portfolio return. β: beta. r_m: market (index) return.",
    "Z-score": "z: standard deviations from the mean. R_t: today's price ratio. R bar, s_R: mean and standard deviation of the ratio.",
}


def _t(points, formulas, mistakes, read=()):
    return {"points": points, "formulas": [{"name": n, "tex": t, "where": WHERE.get(n)} for n, t in formulas], "mistakes": mistakes, "read": list(read)}


THEORY: dict[str, dict] = {
    "rt-price": _t(["A bond's price is its cash flows discounted at the yield.", "Modified duration is the percentage price change per unit change in yield.",
                    "Bootstrapping turns par yields into zero rates one maturity at a time."],
                   [("Bond price", r"P = \sum_{t=1}^{n} \frac{c}{(1+y)^t} + \frac{100}{(1+y)^n}"), ("Modified duration", r"D_{mod} = -\frac{1}{P}\frac{\partial P}{\partial y}"),
                    ("Spot from par (bootstrap)", r"1 = \sum_{t=1}^{n-1} \frac{c_n}{(1+s_t)^t} + \frac{1 + c_n}{(1+s_n)^n}"),
                    ("Forward rate", r"f_{m,n} = \left(\frac{(1+s_n)^n}{(1+s_m)^m}\right)^{\frac{1}{n-m}} - 1")],
                   ["Mixing annual and semiannual compounding.", "Reading duration as years to maturity."], [UST]),
    "rt-hedge": _t(["Hedge in DV01, not face value: a 2-year moves far less per bp than a 10-year.", "DV01-neutral removes parallel risk and leaves curve (slope) risk.",
                    "A long 10s, short 2s position is a flattener."],
                   [("DV01", r"\mathrm{DV01} = D_{mod} \times P \times 0.0001"), ("Hedge ratio", r"N_{hedge} = N \times \frac{\mathrm{DV01}_{pos}}{\mathrm{DV01}_{hedge}}")],
                   ["Hedging equal face.", "Forgetting the hedge is a curve position of its own."], [UST]),
    "rt-carry": _t(["Carry is what you earn holding the position if nothing moves: yield less funding.", "Roll-down is the gain as the bond ages along a sloped curve.",
                    "Repo funds the position; the repo rate is the funding cost."],
                   [("Carry", r"\text{carry} \approx y - r_{repo}"), ("Break-even", r"\Delta y^{*} = \frac{\text{carry} + \text{roll}}{D_{mod}}")],
                   ["Calling a forward a forecast.", "Ignoring the repo rate."], [UST]),
    "fx-cross": _t(["Most currencies trade against the dollar, so crosses are priced through two dollar legs.", "Percentage moves compound; log moves add.",
                    "Attribute a cross move leg by leg before hedging."],
                   [("Cross rate", r"\frac{EUR}{JPY} = \frac{EUR}{USD} \times \frac{USD}{JPY}"), ("Log split", r"\ln(1+c) = \ln(1+a) + \ln(1+b)")],
                   ["Adding percentage changes.", "Inverting a quote by mistake: USD/JPY is yen per dollar."], [H10]),
    "fx-risk": _t(["Volatility is the standard deviation of daily log returns.", "Parametric VaR scales volatility by a z-score and the position.",
                   "Back-test VaR against the worst actual day."],
                  [("Log return", r"r_t = \ln\frac{S_t}{S_{t-1}}"), ("Parametric VaR", r"\mathrm{VaR} = z_{0.99}\,\sigma_{d}\,N"), ("Annualise", r"\sigma_{a} = \sigma_{d}\sqrt{252}")],
                  ["Dividing by n instead of n - 1.", "Trusting a calm 20-day window before a central bank meeting."], [H10]),
    "cm-crack": _t(["A crack is the margin between refined products and crude.", "Ratios follow refinery yields: 3:2:1, 5:3:2, 2:1:1.", "Convert products from dollars a gallon at 42 gallons a barrel."],
                   [("3:2:1 crack", r"\text{crack} = \frac{2G + D}{3} - C")], ["Forgetting the 42 gallons.", "Using a ratio that does not match the refinery."], [CME_CRACK, EIA_CRACK]),
    "cm-basis": _t(["A cross hedge leaves basis risk: the gap between the hedge and the exposure.", "Hedge with the benchmark the exposure is priced on, if it is liquid enough."],
                   [("Hedged P&L", r"\Pi = \Delta P_{cargo} - \Delta F_{hedge}")], ["Assuming a hedge is perfect because it is the right size."], [EIA_CRACK]),
    "cm-curve": _t(["Backwardation: prompt above deferred, a sign of tight supply.", "Contango: deferred above prompt; storage and financing set the limit.",
                    "Long index investors earn roll yield in backwardation and pay it in contango."],
                   [("Roll yield", r"\text{roll} \approx \left(\frac{F_1}{F_2} - 1\right) \times 12")], ["Reading the front contract alone."], [EIA_FUT]),
    "eq-exec": _t(["VWAP compares fills with the day's volume-weighted price.", "Implementation shortfall compares with the arrival price and counts unfilled shares.",
                   "Sign costs by side so positive always means worse."],
                  [("VWAP", r"\mathrm{VWAP} = \frac{\sum p_i v_i}{\sum v_i}"), ("Shortfall", r"IS = \frac{s(\bar{p} - p_0)q + s(p_c - p_0)(Q - q)}{p_0 Q}")],
                  ["Beating VWAP while missing the move.", "Forgetting the side sign on sells."]),
    "eq-hedge": _t(["Sell futures worth beta times the portfolio to remove market risk.", "What is left is alpha: return beyond beta times the index."],
                   [("Contracts", r"N = \frac{V\beta}{F \times m}"), ("Alpha", r"\alpha = r_p - \beta r_m")], ["Hedging notional instead of beta-weighted value."]),
    "eq-rv": _t(["A pair trade bets the ratio returns to its mean.", "Trade only past a threshold, and check the link has not broken."],
                [("Z-score", r"z = \frac{R_t - \bar{R}}{s_R}")], ["Trading every wiggle.", "Ignoring a fundamental break."]),
}
