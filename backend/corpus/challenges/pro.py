"""Professional level: fictional desk and deal problems that each career relies on.

Every input is an invented scenario, labelled FICTIONAL, and every answer is computed here in Python.
The numbers are fixed per problem so a case built on several problems always tells the same story.
"""

from corpus.challenges.framework import Built, Health, Interpretation, SheetBuilder
from corpus.learning.lessons import Ctx

FIC = "Fictional scenario"
YEARS = ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5"]


def H(label: str, level: str) -> Health:
    return Health(label, level)


def _done(title: str, brief: str, b: SheetBuilder, bg_title: str, bg: str, refs: list[tuple[str, str]],
          shows: str, used: str, decision: str, health: Health, why: list[str], widths: list[int]) -> Built:
    b.resolve()
    interp = Interpretation(shows, used, decision, health, why)
    return Built(title, "FICTIONAL. " + brief, b.cells, b.targets, [{"title": bg_title, "text": bg}],
                 [{"name": n, "formula": f} for n, f in refs], lambda _v: interp, widths)


def _fa(b: SheetBuilder, k: str) -> str:
    return "$B$" + b.addr(k)[1:]


# ---------- Fixed income ----------

BOND = {"face": 100.0, "cpn": 0.045, "ytm": 0.052}


def _bond_rows():
    f, c, y = BOND["face"], BOND["cpn"], BOND["ytm"]
    cf = [f * c + (f if t == 5 else 0) for t in range(1, 6)]
    df = [1 / (1 + y) ** t for t in range(1, 6)]
    pv = [a * d for a, d in zip(cf, df, strict=True)]
    return f, c, y, cf, df, pv


def p_bond_price(_: Ctx) -> Built:
    f, c, y, cf, df, pv = _bond_rows()
    price = sum(pv)
    b = SheetBuilder(6)
    b.header("Bond terms (fictional)", ["Value"])
    b.given("face", "Face value", f, "num", source=FIC)
    b.given("cpn", "Annual coupon rate", c, "pct", source=FIC)
    b.given("ytm", "Yield to maturity", y, "pct", source=FIC)
    b.blank()
    b.header("Cash flows", YEARS)
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    fa = lambda k: _fa(b, k)  # noqa: E731
    b.target("cf", "Cash flow (coupon, plus face in year 5)", cf, "num", "Coupon x face; add face at maturity",
             [f"={fa('cpn')}*{fa('face')}"] * 4 + [f"={fa('cpn')}*{fa('face')}+{fa('face')}"])
    b.target("df", "Discount factor", df, "num", "1 / (1 + y)^t", f"=1/(1+{fa('ytm')})^{{t}}")
    b.target("pv", "Present value", pv, "num", "Cash flow x discount factor", "={cf}*{df}")
    b.blank()
    b.header("Price", ["Value"])
    b.target("price", "Price per 100 face", price, "num", "Sum of present values", "=SUM({pv:B}:{pv:F})", bold=True, abs_tol=0.01)
    b.target("disc", "Discount to par", f - price, "num", "Face - price", "={face}-{price}", abs_tol=0.01)
    return _done("Price a bond from its yield", "A five-year annual-coupon bond. Discount each cash flow at the yield and sum them.",
                 b, "Price is the present value of promised cash", "A bond's price is every coupon and the final principal discounted at one rate, the yield. When the yield is above the coupon, the bond trades below par.",
                 [("Bond price", "P = Sum C / (1 + y)^t + F / (1 + y)^n")],
                 f"The bond is worth {price:.2f} per 100 face, a {f - price:.2f} discount because the 5.2% yield is above the 4.5% coupon.",
                 "Traders quote and mark every bond this way; it is the first question on any fixed-income desk.",
                 "Yield above coupon means a discount; below coupon means a premium.", H("Priced at a discount", "info"),
                 ["Each later cash flow is worth less today.", "The final principal is about 80% of the price."], [300, 100, 100, 100, 100, 100])


def p_duration(_: Ctx) -> Built:
    f, c, y, cf, df, pv = _bond_rows()
    price = sum(pv)
    tpv = [t * v for t, v in zip(range(1, 6), pv, strict=True)]
    mac = sum(tpv) / price
    mod = mac / (1 + y)
    cvx_rows = [t * (t + 1) * v for t, v in zip(range(1, 6), pv, strict=True)]
    cvx = sum(cvx_rows) / (price * (1 + y) ** 2)
    dy = 0.01
    d_only = -mod * price * dy
    d_c = d_only + 0.5 * cvx * price * dy ** 2
    b = SheetBuilder(6)
    b.header("Bond (fictional)", ["Value"])
    b.given("ytm", "Yield to maturity", y, "pct", source=FIC)
    b.given("dy", "Yield shock", dy, "pct", source=FIC)
    b.blank()
    b.header("Cash flows", YEARS)
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    b.given("pv", "Present value of cash flow", pv, "num", source=FIC)
    b.target("tpv", "t x PV", tpv, "num", "Year x present value", "={t}*{pv}")
    b.target("cv", "t (t + 1) x PV", cvx_rows, "num", "Year x (year + 1) x PV", "={t}*({t}+1)*{pv}")
    b.blank()
    b.header("Risk", ["Value"])
    b.target("price", "Price", price, "num", "Sum of PV", "=SUM({pv:B}:{pv:F})", abs_tol=0.01)
    b.target("mac", "Macaulay duration (years)", mac, "num", "Sum of t x PV / price", "=SUM({tpv:B}:{tpv:F})/{price}", abs_tol=0.001)
    b.target("mod", "Modified duration", mod, "num", "Macaulay / (1 + y)", "={mac}/(1+{ytm})", abs_tol=0.001)
    b.target("cvx", "Convexity", cvx, "num", "Sum t(t+1)PV / (P (1 + y)^2)", "=SUM({cv:B}:{cv:F})/({price}*(1+{ytm})^2)", abs_tol=0.01)
    b.target("dp1", "Price change, duration only", d_only, "num", "-ModD x P x dy", "=-{mod}*{price}*{dy}", abs_tol=0.005)
    b.target("dp2", "Price change, with convexity", d_c, "num", "Add 0.5 x convexity x P x dy^2", "={dp1}+0.5*{cvx}*{price}*{dy}^2", bold=True, abs_tol=0.005)
    return _done("Duration and convexity", "Measure how far the bond's price moves when yields rise 100 basis points.",
                 b, "Duration is the slope, convexity the curve", "Modified duration gives the percentage price change for a small yield move. Convexity corrects for the curve, so large moves lose less than duration alone predicts.",
                 [("Macaulay duration", "D = Sum t PV_t / P"), ("Modified duration", "D* = D / (1 + y)"),
                  ("Price change", "dP = -D* P dy + 0.5 C P dy^2")],
                 f"A 100 bp rise costs {-d_c:.2f} per 100 face; duration alone says {-d_only:.2f}.",
                 "Rates traders size and hedge positions in duration terms every day.",
                 "Hedge with duration; trust convexity for big moves.", H(f"Modified duration {mod:.2f}", "info"),
                 [f"Macaulay duration is {mac:.2f} years.", "Convexity makes the loss smaller than the straight-line estimate."], [300, 100, 100, 100, 100, 100])


PAR = [0.040, 0.045, 0.049]


def _spots():
    p1, p2, p3 = PAR
    s1 = p1
    s2 = ((1 + p2) / (1 - p2 / (1 + s1))) ** 0.5 - 1
    s3 = ((1 + p3) / (1 - p3 / (1 + s1) - p3 / (1 + s2) ** 2)) ** (1 / 3) - 1
    return s1, s2, s3


def p_bootstrap(_: Ctx) -> Built:
    s1, s2, s3 = _spots()
    f12 = (1 + s2) ** 2 / (1 + s1) - 1
    f23 = (1 + s3) ** 3 / (1 + s2) ** 2 - 1
    b = SheetBuilder(2)
    b.header("Par yields, annual coupons (fictional)", ["Value"])
    b.given("p1", "1-year par yield", PAR[0], "pct", source=FIC)
    b.given("p2", "2-year par yield", PAR[1], "pct", source=FIC)
    b.given("p3", "3-year par yield", PAR[2], "pct", source=FIC)
    b.blank()
    b.header("Spot curve", ["Value"])
    b.target("s1", "1-year spot", s1, "pct", "Equals the 1-year par yield", "={p1}")
    b.target("s2", "2-year spot", s2, "pct", "Solve p/(1+s1) + (1+p)/(1+s2)^2 = 1",
             "=((1+{p2})/(1-{p2}/(1+{s1})))^(1/2)-1")
    b.target("s3", "3-year spot", s3, "pct", "Strip the first two coupons at s1, s2",
             "=((1+{p3})/(1-{p3}/(1+{s1})-{p3}/(1+{s2})^2))^(1/3)-1", bold=True)
    b.blank()
    b.header("Forwards", ["Value"])
    b.target("f12", "1-year rate, 1 year forward", f12, "pct", "(1+s2)^2 / (1+s1) - 1", "=(1+{s2})^2/(1+{s1})-1")
    b.target("f23", "1-year rate, 2 years forward", f23, "pct", "(1+s3)^3 / (1+s2)^2 - 1", "=(1+{s3})^3/(1+{s2})^2-1", bold=True)
    return _done("Bootstrap a spot curve", "Turn three par yields into zero-coupon spot rates, then read the forward rates they imply.",
                 b, "Strip coupons one maturity at a time", "Each par bond prices at 100. Discount its early coupons with spot rates you already know, and the only unknown left is the last spot rate.",
                 [("Par bond", "1 = Sum p / (1 + s_t)^t + 1 / (1 + s_n)^n"), ("Forward", "(1 + s_n)^n / (1 + s_m)^m - 1")],
                 f"Spots rise from {s1:.2%} to {s3:.2%}; the market prices one-year rates at {f23:.2%} two years out.",
                 "Desks price off-the-run bonds, swaps and forwards from a bootstrapped curve.",
                 "An upward-sloping curve means forwards sit above spots.", H("Upward sloping", "info"),
                 ["Spot rates sit above par yields when the curve slopes up.", "Forwards are the break-even future rates."], [300, 110])


def p_dv01(_: Ctx) -> Built:
    na, pa, da = 50.0, 97.80, 7.9
    pb, db = 101.20, 4.3
    dva = na * 1e6 * pa / 100 * da * 0.0001
    dvb1 = 1e6 * pb / 100 * db * 0.0001
    hedge = dva / dvb1
    b = SheetBuilder(2)
    b.header("Position (fictional)", ["Value"])
    b.given("na", "Long 10-year bond, face (millions)", na, "num", source=FIC)
    b.given("pa", "10-year price", pa, "num", source=FIC)
    b.given("da", "10-year modified duration", da, "num", source=FIC)
    b.given("pb", "5-year hedge bond price", pb, "num", source=FIC)
    b.given("db", "5-year modified duration", db, "num", source=FIC)
    b.blank()
    b.header("Hedge", ["Value"])
    b.target("dva", "Position DV01 (USD per bp)", dva, "num", "Face x price/100 x ModD x 0.0001", "={na}*1000000*{pa}/100*{da}*0.0001", abs_tol=1)
    b.target("dvb", "Hedge DV01 per 1m face", dvb1, "num", "1m x price/100 x ModD x 0.0001", "=1000000*{pb}/100*{db}*0.0001", abs_tol=1)
    b.target("h", "5-year face to sell (millions)", hedge, "num", "Position DV01 / hedge DV01 per million", "={dva}/{dvb}", bold=True, abs_tol=0.05)
    return _done("DV01 hedge ratio", "Neutralise a long 10-year position with a short in the 5-year bond.",
                 b, "Match dollar risk, not face value", "DV01 is the dollar change for a one basis point move. A hedge matches DV01, so a shorter bond needs more face to offset a longer one.",
                 [("DV01", "Price x ModD x 0.0001 x face"), ("Hedge ratio", "DV01_position / DV01_hedge")],
                 f"Sell about {hedge:.1f} million face of the 5-year to offset {dva:,.0f} dollars per basis point.",
                 "Every rates trader quotes risk in DV01 and hedges this way.",
                 "Hedging duration removes level risk but leaves curve risk.", H("Duration neutral", "good"),
                 ["The hedge face is larger because the 5-year has less duration.", "A steepener or flattener still moves the P&L."], [320, 120])


def p_swap(_: Ctx) -> Built:
    s1, s2, s3 = _spots()
    df = [1 / (1 + s1), 1 / (1 + s2) ** 2, 1 / (1 + s3) ** 3]
    n, k = 100.0, 0.052
    fixed = k * n * sum(df)
    flt = n * (1 - df[2])
    par = (1 - df[2]) / sum(df)
    b = SheetBuilder(4)
    b.header("Swap (fictional): receive fixed, pay floating", ["Value"])
    b.given("n", "Notional (millions)", n, "num", source=FIC)
    b.given("k", "Fixed rate", k, "pct", source=FIC)
    b.blank()
    b.header("Curve", ["Year 1", "Year 2", "Year 3"])
    b.given("t", "Year", [1, 2, 3], "num")
    b.given("s", "Spot rate", [s1, s2, s3], "pct", source="From the bootstrap problem")
    b.target("df", "Discount factor", df, "num", "1 / (1 + s)^t", "=1/(1+{s})^{t}")
    b.blank()
    b.header("Value", ["Value"])
    b.target("fx", "PV of fixed leg", fixed, "num", "Rate x notional x sum of DFs", "={k}*{n}*SUM({df:B}:{df:D})", abs_tol=0.01)
    b.target("fl", "PV of floating leg", flt, "num", "Notional x (1 - last DF)", "={n}*(1-{df:D})", abs_tol=0.01)
    b.target("v", "Swap value to receiver", fixed - flt, "num", "Fixed - floating", "={fx}-{fl}", bold=True, abs_tol=0.01)
    b.target("par", "Par swap rate", par, "pct", "(1 - last DF) / sum of DFs", "=(1-{df:D})/SUM({df:B}:{df:D})")
    return _done("Value an interest rate swap", "Value a three-year swap that receives a fixed 5.2% against floating.",
                 b, "A floating leg is worth par minus the final discount factor", "The floating leg resets to market, so it is worth the notional less the discounted notional at the end. The fixed leg is an annuity.",
                 [("Fixed leg", "K N Sum DF_t"), ("Floating leg", "N (1 - DF_n)"), ("Par rate", "(1 - DF_n) / Sum DF_t")],
                 f"Receiving 5.2% is worth {fixed - flt:.2f} million because the par rate is only {par:.2%}.",
                 "Swaps desks, ALM and corporate treasuries value and hedge with this every day.",
                 "Receive fixed above par and the swap starts in the money.", H("In the money", "good"),
                 ["The par rate sets the value to zero.", "Each basis point above par adds about the annuity factor."], [300, 100, 100, 100])


def p_fx_forward(_: Ctx) -> Built:
    s, rd, rf, t, mkt = 1.0850, 0.0525, 0.0350, 0.5, 1.0960
    fwd = s * (1 + rd * t) / (1 + rf * t)
    pts = (fwd - s) * 10000
    profit = 1e6 * (mkt - fwd)
    b = SheetBuilder(2)
    b.header("EUR/USD (fictional), USD per EUR", ["Value"])
    b.given("s", "Spot", s, "num", source=FIC)
    b.given("rd", "USD rate (simple)", rd, "pct", source=FIC)
    b.given("rf", "EUR rate (simple)", rf, "pct", source=FIC)
    b.given("t", "Tenor (years)", t, "num", source=FIC)
    b.given("m", "Dealer's 6-month forward quote", mkt, "num", source=FIC)
    b.blank()
    b.header("Covered interest parity", ["Value"])
    b.target("f", "Fair forward", fwd, "num", "S x (1 + rd t) / (1 + rf t)", "={s}*(1+{rd}*{t})/(1+{rf}*{t})", abs_tol=0.00005)
    b.target("pts", "Forward points (pips)", pts, "num", "(F - S) x 10,000", "=({f}-{s})*10000", abs_tol=0.5)
    b.target("pr", "Arbitrage profit per EUR 1m (USD)", profit, "num", "Sell EUR forward at the quote, buy synthetically: 1m x (quote - fair)",
             "=1000000*({m}-{f})", bold=True, abs_tol=5)
    return _done("FX forward and covered interest parity", "Price a six-month EUR/USD forward and test a dealer quote for arbitrage.",
                 b, "Forwards are set by interest rates, not forecasts", "Borrowing in one currency, converting and lending in the other must cost the same as a forward. The higher-yielding currency trades at a forward discount.",
                 [("Covered interest parity", "F = S (1 + r_d t) / (1 + r_f t)"), ("Points", "(F - S) x 10,000")],
                 f"Fair forward is {fwd:.4f}; the quote of {mkt:.4f} is rich, worth about {profit:,.0f} dollars per million euros.",
                 "FX forwards, swaps and corporate hedges are priced from parity.",
                 "If the quote is above fair, sell EUR forward and replicate a long forward.", H("Quote is rich", "watch"),
                 ["EUR trades at a forward premium because its rate is lower.", "Real quotes include bid-ask, which often removes the gap."], [320, 120])


def p_carry(_: Ctx) -> Built:
    y5, y4, repo, d4 = 0.0480, 0.0455, 0.0430, 3.6
    carry = y5 - repo
    roll = (y5 - y4) * d4
    total = carry + roll
    be = total / d4
    b = SheetBuilder(2)
    b.header("Curve trade (fictional), one-year horizon", ["Value"])
    b.given("y5", "5-year yield today", y5, "pct", source=FIC)
    b.given("y4", "4-year yield today", y4, "pct", source=FIC)
    b.given("r", "One-year repo (funding) rate", repo, "pct", source=FIC)
    b.given("d", "Duration of a 4-year bond", d4, "num", source=FIC)
    b.blank()
    b.header("Expected return if the curve does not move", ["Value"])
    b.target("c", "Carry", carry, "pct", "Yield - funding", "={y5}-{r}")
    b.target("rd", "Roll-down", roll, "pct", "(5y - 4y yield) x duration after one year", "=({y5}-{y4})*{d}")
    b.target("tot", "Carry plus roll-down", total, "pct", "Sum", "={c}+{rd}", bold=True)
    b.target("be", "Break-even yield rise", be, "pct", "Total / duration", "={tot}/{d}")
    return _done("Carry and roll-down", "Estimate the one-year return from buying a 5-year bond on repo if the curve stays put.",
                 b, "Time passing pays you on a steep curve", "Carry is what you earn over your funding cost. Roll-down is the gain as the bond ages into a lower yield on a positively sloped curve.",
                 [("Carry", "Yield - repo"), ("Roll-down", "(y_n - y_n-1) x D"), ("Break-even", "(Carry + roll) / D")],
                 f"Unchanged curve earns {total:.2%}; yields can rise {be * 10000:.0f} basis points before the trade loses.",
                 "Rates traders rank every point on the curve by carry and roll before taking a view.",
                 "Prefer points with the most carry and roll per unit of risk.", H(f"Break-even {be * 10000:.0f} bp", "info"),
                 ["Roll-down is larger than carry here.", "A flatter curve would shrink the roll-down."], [320, 120])


# ---------- Credit ----------

LOANS = [("Harbour Logistics", 40.0, 0.012, 0.45), ("Pinecrest Retail", 25.0, 0.035, 0.60), ("Orbit Chemicals", 35.0, 0.020, 0.40)]


def p_expected_loss(_: Ctx) -> Built:
    ead = [x[1] for x in LOANS]
    pd = [x[2] for x in LOANS]
    lgd = [x[3] for x in LOANS]
    el = [a * p * g for a, p, g in zip(ead, pd, lgd, strict=True)]
    b = SheetBuilder(4)
    b.header("Loan book (fictional, USD millions)", [x[0] for x in LOANS])
    b.given("ead", "Exposure at default", ead, "usd_m", source=FIC)
    b.given("pd", "One-year probability of default", pd, "pct", source=FIC)
    b.given("lgd", "Loss given default", lgd, "pct", source=FIC)
    b.target("el", "Expected loss", el, "usd_m", "EAD x PD x LGD", "={ead}*{pd}*{lgd}", abs_tol=0.005)
    b.target("sp", "Loss spread (EL / EAD)", [p * g for p, g in zip(pd, lgd, strict=True)], "pct", "PD x LGD", "={pd}*{lgd}")
    b.blank()
    b.header("Book", ["Value"])
    b.target("tel", "Total expected loss", sum(el), "usd_m", "Sum", "=SUM({el:B}:{el:D})", abs_tol=0.005)
    b.target("rate", "Loss rate on the book", sum(el) / sum(ead), "pct", "Total EL / total EAD", "={tel}/SUM({ead:B}:{ead:D})", bold=True)
    return _done("Expected loss on a loan book", "Size the expected credit loss on three loans and the whole book.",
                 b, "Loss = chance x exposure x severity", "Banks price and provision for credit with three numbers: how likely default is, how much is owed then, and how much is lost after recovery.",
                 [("Expected loss", "EL = PD x LGD x EAD")],
                 f"The book should expect {sum(el):.2f} million of losses a year, {sum(el) / sum(ead):.2%} of exposure.",
                 "Credit analysts price spreads above this floor and banks book provisions against it.",
                 "A loan whose spread does not cover its loss spread plus capital cost destroys value.", H("Pinecrest drives the loss", "watch"),
                 ["Pinecrest is a quarter of exposure but over half the loss.", "LGD depends on collateral and seniority."], [300, 130, 130, 130])


def p_spread_pd(_: Ctx) -> Built:
    yc, yt, rec = 0.0735, 0.0450, 0.40
    sp = yc - yt
    pd = sp / (1 - rec)
    cum = 1 - (1 - pd) ** 5
    b = SheetBuilder(2)
    b.header("Five-year bonds (fictional)", ["Value"])
    b.given("yc", "Corporate bond yield", yc, "pct", source=FIC)
    b.given("yt", "Treasury yield", yt, "pct", source=FIC)
    b.given("rec", "Assumed recovery rate", rec, "pct", source=FIC)
    b.blank()
    b.header("Implied default risk", ["Value"])
    b.target("sp", "Credit spread", sp, "pct", "Corporate - treasury", "={yc}-{yt}")
    b.target("pd", "Implied annual default probability", pd, "pct", "Spread / (1 - recovery)", "={sp}/(1-{rec})", bold=True)
    b.target("cum", "Five-year cumulative default", cum, "pct", "1 - (1 - PD)^5", "=1-(1-{pd})^5")
    return _done("Spread to default probability", "Back out the default probability that a bond's spread implies.",
                 b, "The spread pays for expected loss", "If investors were risk-neutral, the spread would equal the annual default rate times the loss on default. Real spreads also include a risk premium, so this is an upper bound on real-world default.",
                 [("Credit triangle", "Spread = PD x (1 - R)")],
                 f"A {sp * 10000:.0f} bp spread implies {pd:.2%} a year, or {cum:.1%} over five years.",
                 "Credit traders compare implied and historical default to decide whether a spread is cheap.",
                 "Implied PD far above the rating's history suggests the bond is cheap or the market knows more.", H("High yield territory", "watch"),
                 ["The risk premium makes this higher than real default rates.", "Lower recovery raises the implied PD less than proportionally."], [320, 120])


# ---------- Investment banking and M&A ----------

def p_accretion(_: Ctx) -> Built:
    nia, sha, pxa = 850.0, 400.0, 42.0
    nit, price, stock, kd, tax, syn = 120.0, 1800.0, 0.5, 0.06, 0.25, 40.0
    eps0 = nia / sha
    new_sh = price * stock / pxa
    intr = price * (1 - stock) * kd * (1 - tax)
    ni = nia + nit + syn * (1 - tax) - intr
    eps1 = ni / (sha + new_sh)
    acc = eps1 / eps0 - 1
    b = SheetBuilder(2)
    b.header("Deal (fictional, USD millions)", ["Value"])
    b.given("nia", "Acquirer net income", nia, "usd_m", source=FIC)
    b.given("sha", "Acquirer shares (millions)", sha, "num", source=FIC)
    b.given("pxa", "Acquirer share price", pxa, "num", source=FIC)
    b.given("nit", "Target net income", nit, "usd_m", source=FIC)
    b.given("px", "Purchase price for target equity", price, "usd_m", source=FIC)
    b.given("st", "Share of price paid in stock", stock, "pct", source=FIC)
    b.given("kd", "Pre-tax cost of new debt", kd, "pct", source=FIC)
    b.given("tax", "Tax rate", tax, "pct", source=FIC)
    b.given("syn", "Pre-tax synergies", syn, "usd_m", source=FIC)
    b.blank()
    b.header("Pro forma", ["Value"])
    b.target("e0", "Standalone EPS", eps0, "num", "NI / shares", "={nia}/{sha}", abs_tol=0.001)
    b.target("ns", "New shares issued (millions)", new_sh, "num", "Price x stock share / share price", "={px}*{st}/{pxa}", abs_tol=0.01)
    b.target("int", "After-tax interest on new debt", intr, "usd_m", "Price x debt share x kd x (1 - t)", "={px}*(1-{st})*{kd}*(1-{tax})", abs_tol=0.01)
    b.target("ni", "Pro forma net income", ni, "usd_m", "NI_a + NI_t + synergies after tax - interest", "={nia}+{nit}+{syn}*(1-{tax})-{int}", abs_tol=0.01)
    b.target("e1", "Pro forma EPS", eps1, "num", "Pro forma NI / total shares", "={ni}/({sha}+{ns})", abs_tol=0.001)
    b.target("acc", "Accretion (dilution)", acc, "pct", "EPS1 / EPS0 - 1", "={e1}/{e0}-1", bold=True)
    return _done("Accretion and dilution", "Will buying the target raise or lower the acquirer's earnings per share?",
                 b, "Compare what you pay with what you get", "Paying with stock costs the acquirer's earnings yield; paying with debt costs after-tax interest. A deal is accretive when the target's earnings plus synergies beat that cost.",
                 [("Pro forma EPS", "(NI_a + NI_t + Syn(1 - t) - Int(1 - t)) / (Sh_a + New shares)")],
                 f"EPS moves from {eps0:.3f} to {eps1:.3f}, {acc:+.2%}.",
                 "Every M&A pitch book has an accretion/dilution page; it is a standard IB interview question.",
                 "Accretion is not value creation; check the price against intrinsic value too.", H("Accretive" if acc > 0 else "Dilutive", "good" if acc > 0 else "watch"),
                 ["The target's P/E is 15x, above the acquirer's earnings yield at 20x.", "Synergies tip the result."], [320, 120])


PEERS = [("Alder Foods", 6400.0, 710.0), ("Birch Brands", 3900.0, 380.0), ("Cedar Pantry", 9100.0, 1050.0), ("Delta Snacks", 2600.0, 290.0)]


def p_comps(_: Ctx) -> Built:
    ev = [p[1] for p in PEERS]
    eb = [p[2] for p in PEERS]
    m = [a / c for a, c in zip(ev, eb, strict=True)]
    mean = sum(m) / 4
    teb, nd, sh = 520.0, 900.0, 150.0
    tev = mean * teb
    per = (tev - nd) / sh
    b = SheetBuilder(5)
    b.header("Peers (fictional, USD millions)", [p[0] for p in PEERS])
    b.given("ev", "Enterprise value", ev, "usd_m", source=FIC)
    b.given("eb", "EBITDA", eb, "usd_m", source=FIC)
    b.target("m", "EV / EBITDA", m, "x", "EV / EBITDA", "={ev}/{eb}", abs_tol=0.01)
    b.blank()
    b.header("Target: Evergreen Kitchens", ["Value"])
    b.given("teb", "Target EBITDA", teb, "usd_m", source=FIC)
    b.given("nd", "Target net debt", nd, "usd_m", source=FIC)
    b.given("sh", "Target shares (millions)", sh, "num", source=FIC)
    b.target("avg", "Mean peer multiple", mean, "x", "Average of the four", "=AVERAGE({m:B}:{m:E})", abs_tol=0.01)
    b.target("tev", "Implied enterprise value", tev, "usd_m", "Multiple x target EBITDA", "={avg}*{teb}")
    b.target("eq", "Implied equity value", tev - nd, "usd_m", "EV - net debt", "={tev}-{nd}")
    b.target("ps", "Implied value per share", per, "num", "Equity / shares", "={eq}/{sh}", bold=True, abs_tol=0.05)
    return _done("Trading comparables", "Value a private food company from four listed peers.",
                 b, "Price it like its peers", "Comparable companies trade at similar multiples of earnings. Apply the peer multiple to the target's EBITDA to get enterprise value, then subtract net debt.",
                 [("Implied EV", "Peer EV/EBITDA x target EBITDA"), ("Equity", "EV - net debt")],
                 f"Peers trade at {mean:.2f}x, valuing the target at {per:.2f} per share.",
                 "Comps anchor every pitch, fairness opinion and equity research target price.",
                 "Check the peer range before trusting the mean.", H(f"{mean:.1f}x EBITDA", "info"),
                 [f"Multiples range from {min(m):.1f}x to {max(m):.1f}x.", "Use the median when one peer is an outlier."], [280, 120, 120, 120, 120])


def p_sotp(_: Ctx) -> Built:
    seg = [("Packaging", 310.0, 7.5), ("Specialty chemicals", 220.0, 11.0), ("Services", 90.0, 14.0)]
    eb = [s[1] for s in seg]
    mu = [s[2] for s in seg]
    ev = [a * c for a, c in zip(eb, mu, strict=True)]
    nd, sh, px = 1600.0, 120.0, 32.0
    eq = sum(ev) - nd
    per = eq / sh
    disc = 1 - px / per
    b = SheetBuilder(4)
    b.header("Segments (fictional, USD millions)", [s[0] for s in seg])
    b.given("eb", "Segment EBITDA", eb, "usd_m", source=FIC)
    b.given("mu", "Peer EV / EBITDA", mu, "x", source=FIC)
    b.target("ev", "Segment value", ev, "usd_m", "EBITDA x multiple", "={eb}*{mu}")
    b.blank()
    b.header("Group", ["Value"])
    b.given("nd", "Net debt", nd, "usd_m", source=FIC)
    b.given("sh", "Shares (millions)", sh, "num", source=FIC)
    b.given("px", "Share price", px, "num", source=FIC)
    b.target("tev", "Sum of the parts EV", sum(ev), "usd_m", "Sum of segment values", "=SUM({ev:B}:{ev:D})")
    b.target("ps", "Value per share", per, "num", "(EV - net debt) / shares", "=({tev}-{nd})/{sh}", abs_tol=0.05)
    b.target("cd", "Conglomerate discount", disc, "pct", "1 - price / value", "=1-{px}/{ps}", bold=True)
    return _done("Sum of the parts", "Value a three-division group piece by piece and measure its conglomerate discount.",
                 b, "Each business at its own multiple", "Divisions with different growth and risk deserve different multiples. Valuing them separately often shows the group trades below the sum, a case for a spin-off.",
                 [("SOTP", "Sum EBITDA_i x multiple_i - net debt")],
                 f"The parts are worth {per:.2f} per share; the market pays {px:.2f}, a {disc:.1%} discount.",
                 "Equity researchers and activists use SOTP to argue for breakups.",
                 "A discount over 15% supports a separation thesis.", H("Wide discount" if disc > 0.15 else "Fair", "watch" if disc > 0.15 else "info"),
                 ["Services earns the highest multiple on the smallest EBITDA.", "Dis-synergies and tax leakage reduce the real gain."], [280, 130, 130, 130])


def p_ddm(_: Ctx) -> Built:
    d0, g1, g2, r = 2.40, 0.10, 0.03, 0.085
    d = [d0 * (1 + g1) ** t for t in range(1, 4)]
    pv = [x / (1 + r) ** t for t, x in zip(range(1, 4), d, strict=True)]
    tv = d[-1] * (1 + g2) / (r - g2)
    pvtv = tv / (1 + r) ** 3
    val = sum(pv) + pvtv
    b = SheetBuilder(4)
    b.header("Assumptions (fictional)", ["Value"])
    b.given("d0", "Dividend just paid", d0, "num", source=FIC)
    b.given("g1", "Growth, years 1 to 3", g1, "pct", source=FIC)
    b.given("g2", "Growth after year 3", g2, "pct", source=FIC)
    b.given("r", "Cost of equity", r, "pct", source=FIC)
    b.blank()
    b.header("High-growth stage", ["Year 1", "Year 2", "Year 3"])
    b.given("t", "Year", [1, 2, 3], "num")
    b.target("d", "Dividend", d, "num", "D0 x (1 + g1)^t", f"={_fa(b, 'd0')}*(1+{_fa(b, 'g1')})^{{t}}", abs_tol=0.001)
    b.target("pv", "Present value", pv, "num", "D / (1 + r)^t", f"={{d}}/(1+{_fa(b, 'r')})^{{t}}", abs_tol=0.001)
    b.blank()
    b.header("Value", ["Value"])
    b.target("tv", "Terminal value at year 3", tv, "num", "D3 (1 + g2) / (r - g2)", "={d:D}*(1+{g2})/({r}-{g2})", abs_tol=0.01)
    b.target("ptv", "PV of terminal value", pvtv, "num", "TV / (1 + r)^3", "={tv}/(1+{r})^3", abs_tol=0.01)
    b.target("v", "Value per share", val, "num", "Sum of PVs + PV of TV", "=SUM({pv:B}:{pv:D})+{ptv}", bold=True, abs_tol=0.02)
    return _done("Two-stage dividend discount model", "Value a dividend payer that grows fast for three years, then slows.",
                 b, "A share is worth its future dividends", "Discount each dividend in the fast-growth phase, then capture everything after with the Gordon growth formula.",
                 [("Gordon growth", "P = D_1 / (r - g)"), ("Two stage", "Sum D_t / (1 + r)^t + P_n / (1 + r)^n")],
                 f"The share is worth {val:.2f}; {pvtv / val:.0%} of it comes from the terminal value.",
                 "Bank and utility analysts use dividend models; every CFA candidate must know them.",
                 "Value is very sensitive to r - g; test both.", H("Terminal-heavy", "watch"),
                 ["A 0.5 point change in r moves value by more than 8%.", "Growth must stay below the cost of equity."], [300, 110, 110, 110])


def p_synergy(_: Ctx) -> Built:
    run, phase, cost, tax, r, prem = 60.0, [0.3, 0.7, 1.0, 1.0, 1.0], 80.0, 0.25, 0.09, 350.0
    real = [run * p * (1 - tax) for p in phase]
    pv = [x / (1 + r) ** t for t, x in zip(range(1, 6), real, strict=True)]
    tv = real[-1] / r / (1 + r) ** 5
    npv = sum(pv) + tv - cost * (1 - tax)
    b = SheetBuilder(6)
    b.header("Synergies (fictional, USD millions)", ["Value"])
    b.given("run", "Run-rate pre-tax synergies", run, "usd_m", source=FIC)
    b.given("tax", "Tax rate", tax, "pct", source=FIC)
    b.given("r", "Discount rate", r, "pct", source=FIC)
    b.given("cost", "One-off cost to achieve (pre-tax)", cost, "usd_m", source=FIC)
    b.given("pr", "Premium offered over market value", prem, "usd_m", source=FIC)
    b.blank()
    b.header("Phase-in", YEARS)
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    b.given("ph", "Share of run-rate achieved", phase, "pct", source=FIC)
    b.target("as", "After-tax synergies", real, "usd_m", "Run-rate x phase x (1 - t)", f"={_fa(b, 'run')}*{{ph}}*(1-{_fa(b, 'tax')})", abs_tol=0.01)
    b.target("pv", "Present value", pv, "usd_m", "/(1 + r)^t", f"={{as}}/(1+{_fa(b, 'r')})^{{t}}", abs_tol=0.01)
    b.blank()
    b.header("Value of synergies", ["Value"])
    b.target("tv", "PV of perpetuity after year 5", tv, "usd_m", "Year-5 synergy / r, discounted 5 years", "={as:F}/{r}/(1+{r})^5", abs_tol=0.05)
    b.target("npv", "NPV of synergies net of costs", npv, "usd_m", "Sum PV + TV - cost x (1 - t)", "=SUM({pv:B}:{pv:F})+{tv}-{cost}*(1-{tax})", abs_tol=0.05)
    b.target("sh", "Value kept by acquirer", npv - prem, "usd_m", "Synergy NPV - premium", "={npv}-{pr}", bold=True, abs_tol=0.05)
    return _done("Synergies and the premium", "Is the takeover premium covered by the value of synergies?",
                 b, "Never pay away more than the synergies", "A premium transfers value to the target's shareholders. The acquirer only gains if the present value of synergies, net of costs, exceeds it.",
                 [("Synergy NPV", "Sum S_t (1 - t) / (1 + r)^t + TV - Cost (1 - t)"), ("Acquirer gain", "NPV - premium")],
                 f"Synergies are worth {npv:.0f} million against a {prem:.0f} million premium: {npv - prem:+.0f} million for the buyer.",
                 "Corporate development teams and boards use this to set a walk-away price.",
                 "If value kept is negative, lower the bid or walk.", H("Premium covered" if npv > prem else "Overpaying", "good" if npv > prem else "bad"),
                 ["Most of the value sits in the perpetuity.", "Delayed phase-in cuts the NPV quickly."], [300, 100, 100, 100, 100, 100])


# ---------- Project finance and FP&A ----------

def p_sculpt(_: Ctx) -> Built:
    cfads = [62.0, 66.0, 70.0, 73.0, 75.0]
    dscr, kd, capex = 1.35, 0.065, 520.0
    ds = [c / dscr for c in cfads]
    pv = [x / (1 + kd) ** t for t, x in zip(range(1, 6), ds, strict=True)]
    debt = sum(pv)
    b = SheetBuilder(6)
    b.header("Solar farm (fictional, USD millions)", ["Value"])
    b.given("dscr", "Target DSCR", dscr, "x", source=FIC)
    b.given("kd", "Debt interest rate", kd, "pct", source=FIC)
    b.given("cx", "Construction cost", capex, "usd_m", source=FIC)
    b.blank()
    b.header("Sculpted debt", YEARS)
    b.given("t", "Year", [1, 2, 3, 4, 5], "num")
    b.given("cf", "Cash flow available for debt service", cfads, "usd_m", source=FIC)
    b.target("ds", "Debt service allowed", ds, "usd_m", "CFADS / target DSCR", f"={{cf}}/{_fa(b, 'dscr')}", abs_tol=0.01)
    b.target("pv", "PV at the debt rate", pv, "usd_m", "Debt service / (1 + kd)^t", f"={{ds}}/(1+{_fa(b, 'kd')})^{{t}}", abs_tol=0.01)
    b.blank()
    b.header("Sizing", ["Value"])
    b.target("debt", "Maximum debt", debt, "usd_m", "Sum of PVs", "=SUM({pv:B}:{pv:F})", bold=True, abs_tol=0.05)
    b.target("g", "Gearing (debt / cost)", debt / capex, "pct", "Debt / construction cost", "={debt}/{cx}")
    b.target("eq", "Equity required", capex - debt, "usd_m", "Cost - debt", "={cx}-{debt}", abs_tol=0.05)
    return _done("Sculpt project debt to a DSCR", "Size the largest loan that keeps debt service cover at 1.35x every year.",
                 b, "Debt follows the cash", "Sculpting sets each year's debt service to cash flow divided by the target cover ratio. The loan is the present value of that debt service at the loan rate.",
                 [("Debt service", "CFADS_t / DSCR"), ("Debt size", "Sum DS_t / (1 + kd)^t")],
                 f"The project supports {debt:.0f} million of debt, {debt / capex:.0%} gearing.",
                 "Project finance bankers and infrastructure investors size every deal this way.",
                 "A tighter DSCR cuts gearing and raises the equity cheque.", H(f"{debt / capex:.0%} gearing", "info"),
                 ["Cover stays exactly at target each year.", "Lenders may also cap tenor and require reserves."], [300, 100, 100, 100, 100, 100])


def p_variance(_: Ctx) -> Built:
    pb, qb, pa, qa, cb, ca = 24.0, 50.0, 22.5, 56.0, 14.0, 14.6
    rb, ra = pb * qb, pa * qa
    pv = (pa - pb) * qa
    vv = (qa - qb) * pb
    mb, ma = (pb - cb) * qb, (pa - ca) * qa
    cv = -(ca - cb) * qa
    vm = (qa - qb) * (pb - cb)
    b = SheetBuilder(3)
    b.header("Quarter (fictional): units in thousands, USD", ["Budget", "Actual"])
    b.given("p", "Price per unit", [pb, pa], "num", source=FIC)
    b.given("q", "Units sold (thousands)", [qb, qa], "num", source=FIC)
    b.given("c", "Variable cost per unit", [cb, ca], "num", source=FIC)
    b.target("rev", "Revenue (thousands)", [rb, ra], "num", "Price x units", "={p}*{q}", abs_tol=0.5)
    b.target("cm", "Contribution margin (thousands)", [mb, ma], "num", "(Price - cost) x units", "=({p}-{c})*{q}", abs_tol=0.5)
    b.blank()
    b.header("Revenue variance", ["Value"])
    b.target("pv", "Price variance", pv, "num", "(Actual - budget price) x actual units", "=({p:C}-{p:B})*{q:C}", abs_tol=0.5)
    b.target("vv", "Volume variance", vv, "num", "(Actual - budget units) x budget price", "=({q:C}-{q:B})*{p:B}", abs_tol=0.5)
    b.blank()
    b.header("Margin variance", ["Value"])
    b.target("vm", "Volume effect on margin", vm, "num", "(Actual - budget units) x budget unit margin", "=({q:C}-{q:B})*({p:B}-{c:B})", abs_tol=0.5)
    b.target("cv", "Cost variance", cv, "num", "-(Actual - budget cost) x actual units", "=-({c:C}-{c:B})*{q:C}", abs_tol=0.5)
    b.target("tot", "Total margin variance", ma - mb, "num", "Actual - budget margin", "={cm:C}-{cm:B}", bold=True, abs_tol=0.5)
    return _done("Budget versus actual", "Explain why contribution margin missed budget even though revenue beat it.",
                 b, "Split each miss into price, volume and cost", "FP&A teams explain every variance by holding all but one driver constant. Price and cost effects use actual volume; the volume effect uses budget prices.",
                 [("Price variance", "(P_a - P_b) Q_a"), ("Volume variance", "(Q_a - Q_b) P_b"), ("Cost variance", "-(C_a - C_b) Q_a")],
                 f"Revenue beat budget by {ra - rb:,.0f} thousand, but margin moved {ma - mb:+,.0f} thousand because discounts and costs ate the volume gain.",
                 "Monthly business reviews in FP&A and corporate finance are built on this table.",
                 "Discounting to win volume only pays if the volume effect exceeds the price effect.", H("Margin miss", "bad" if ma < mb else "good"),
                 [f"Price cuts cost {-pv:,.0f} thousand.", f"Higher unit costs cost {-cv:,.0f} thousand."], [320, 120, 120])


def p_three(_: Ctx) -> Built:
    rev0, g, m, da, cxp, nwc, rate, tax = 1200.0, 0.08, 0.18, 0.04, 0.06, 0.12, 0.06, 0.25
    debt0, cash0, re0 = 500.0, 150.0, 640.0
    rev = rev0 * (1 + g)
    ebit = rev * m
    intr = debt0 * rate
    ni = (ebit - intr) * (1 - tax)
    dnwc = (rev - rev0) * nwc
    cfo = ni + rev * da - dnwc
    cash1 = cash0 + cfo - rev * cxp
    b = SheetBuilder(2)
    b.header("Assumptions (fictional, USD millions)", ["Value"])
    b.given("r0", "Last year revenue", rev0, "usd_m", source=FIC)
    b.given("g", "Revenue growth", g, "pct", source=FIC)
    b.given("m", "EBIT margin", m, "pct", source=FIC)
    b.given("da", "D&A (% revenue)", da, "pct", source=FIC)
    b.given("cx", "Capex (% revenue)", cxp, "pct", source=FIC)
    b.given("nw", "Working capital (% of revenue change)", nwc, "pct", source=FIC)
    b.given("d0", "Opening debt", debt0, "usd_m", source=FIC)
    b.given("ir", "Interest rate", rate, "pct", source=FIC)
    b.given("tx", "Tax rate", tax, "pct", source=FIC)
    b.given("c0", "Opening cash", cash0, "usd_m", source=FIC)
    b.given("re0", "Opening retained earnings", re0, "usd_m", source=FIC)
    b.blank()
    b.header("Income statement", ["Value"])
    b.target("rev", "Revenue", rev, "usd_m", "R0 x (1 + g)", "={r0}*(1+{g})")
    b.target("ebit", "EBIT", ebit, "usd_m", "Revenue x margin", "={rev}*{m}")
    b.target("int", "Interest", intr, "usd_m", "Opening debt x rate", "={d0}*{ir}")
    b.target("ni", "Net income", ni, "usd_m", "(EBIT - interest) x (1 - t)", "=({ebit}-{int})*(1-{tx})")
    b.blank()
    b.header("Cash flow and balance sheet", ["Value"])
    b.target("cfo", "Cash from operations", cfo, "usd_m", "NI + D&A - increase in working capital", "={ni}+{rev}*{da}-({rev}-{r0})*{nw}")
    b.target("c1", "Closing cash (no dividends, no debt change)", cash1, "usd_m", "Opening cash + CFO - capex", "={c0}+{cfo}-{rev}*{cx}", bold=True)
    b.target("re1", "Closing retained earnings", re0 + ni, "usd_m", "Opening + net income", "={re0}+{ni}")
    return _done("Link the three statements", "Roll a company one year forward so the income statement, cash flow and balance sheet agree.",
                 b, "Net income flows twice", "Net income adds to retained earnings on the balance sheet and starts the cash flow statement. Non-cash charges are added back; working capital and capex use cash.",
                 [("CFO", "NI + D&A - change in NWC"), ("Closing cash", "Opening + CFO + CFI + CFF")],
                 f"Net income of {ni:.1f} million becomes {cfo:.1f} million of operating cash; cash ends at {cash1:.1f} million.",
                 "Building a linked model is the core FP&A, corporate development and banking analyst skill.",
                 "If cash falls while profit rises, check working capital and capex first.", H("Self-funding", "good" if cash1 > cash0 else "watch"),
                 ["Growth ties up working capital.", "Capex exceeds D&A, so the asset base is growing."], [340, 120])


def p_beta(_: Ctx) -> Built:
    peers = [("Northline", 1.30, 0.50), ("Quarry Bay", 1.10, 0.30), ("Westmark", 1.45, 0.80)]
    tax, de_t, rf, erp, kd = 0.25, 0.40, 0.042, 0.055, 0.065
    bl = [p[1] for p in peers]
    de = [p[2] for p in peers]
    bu = [x / (1 + (1 - tax) * d) for x, d in zip(bl, de, strict=True)]
    avg = sum(bu) / 3
    brl = avg * (1 + (1 - tax) * de_t)
    ke = rf + brl * erp
    wd = de_t / (1 + de_t)
    wacc = (1 - wd) * ke + wd * kd * (1 - tax)
    b = SheetBuilder(4)
    b.header("Peers (fictional)", [p[0] for p in peers])
    b.given("bl", "Levered beta", bl, "num", source=FIC)
    b.given("de", "Debt / equity", de, "num", source=FIC)
    b.given("tx", "Tax rate", [tax] * 3, "pct", source=FIC)
    b.target("bu", "Unlevered beta", bu, "num", "Levered / (1 + (1 - t) D/E)", "={bl}/(1+(1-{tx})*{de})", abs_tol=0.001)
    b.blank()
    b.header("Target", ["Value"])
    b.given("dt", "Target debt / equity", de_t, "num", source=FIC)
    b.given("rf", "Risk-free rate", rf, "pct", source=FIC)
    b.given("erp", "Equity risk premium", erp, "pct", source=FIC)
    b.given("kd", "Pre-tax cost of debt", kd, "pct", source=FIC)
    b.target("ab", "Average unlevered beta", avg, "num", "Mean of peers", "=AVERAGE({bu:B}:{bu:D})", abs_tol=0.001)
    b.target("rb", "Relevered beta", brl, "num", "Bu x (1 + (1 - t) D/E target)", "={ab}*(1+(1-{tx:B})*{dt})", abs_tol=0.001)
    b.target("ke", "Cost of equity", ke, "pct", "rf + beta x ERP", "={rf}+{rb}*{erp}")
    b.target("wacc", "WACC", wacc, "pct", "E/V ke + D/V kd (1 - t)", "=(1/(1+{dt}))*{ke}+({dt}/(1+{dt}))*{kd}*(1-{tx:B})", bold=True)
    return _done("Unlever and relever beta", "Build a private company's cost of capital from listed peers' betas.",
                 b, "Strip out the peers' debt, add back yours", "A levered beta mixes business risk and financial risk. Unlevering removes each peer's leverage; relevering applies the target's capital structure.",
                 [("Hamada", "B_L = B_U (1 + (1 - t) D/E)"), ("CAPM", "k_e = r_f + B ERP"), ("WACC", "E/V k_e + D/V k_d (1 - t)")],
                 f"The relevered beta is {brl:.2f}, giving a cost of equity of {ke:.2%} and a WACC of {wacc:.2%}.",
                 "Valuation advisory, fairness opinions and impairment tests all need a defensible discount rate.",
                 "Use the median if one peer has an unusual capital structure.", H(f"WACC {wacc:.1%}", "info"),
                 ["Unlevered betas cluster closer than levered ones.", "The tax shield lowers the cost of debt."], [300, 120, 120, 120])


PRO = [
    ("bond-price", "Price a bond from its yield", "Fixed income", "Discounting a bond", p_bond_price),
    ("duration", "Duration and convexity", "Fixed income", "Rate sensitivity", p_duration),
    ("bootstrap", "Bootstrap a spot curve", "Fixed income", "Curve building", p_bootstrap),
    ("dv01-hedge", "DV01 hedge ratio", "Fixed income", "Risk matching", p_dv01),
    ("carry-roll", "Carry and roll-down", "Fixed income", "Curve trade return", p_carry),
    ("swap-value", "Value an interest rate swap", "Fixed income", "Leg valuation", p_swap),
    ("fx-forward", "FX forward and covered interest parity", "FX", "No-arbitrage pricing", p_fx_forward),
    ("expected-loss", "Expected loss on a loan book", "Credit", "Credit loss", p_expected_loss),
    ("spread-pd", "Spread to default probability", "Credit", "Credit triangle", p_spread_pd),
    ("accretion", "Accretion and dilution", "Banking", "Pro forma EPS", p_accretion),
    ("comps", "Trading comparables", "Valuation", "Relative valuation", p_comps),
    ("sotp", "Sum of the parts", "Valuation", "Segment valuation", p_sotp),
    ("ddm", "Two-stage dividend discount model", "Valuation", "Dividend valuation", p_ddm),
    ("synergy", "Synergies and the premium", "Banking", "Deal value", p_synergy),
    ("sculpt", "Sculpt project debt to a DSCR", "Project finance", "Debt sizing", p_sculpt),
    ("variance", "Budget versus actual", "FP&A", "Variance analysis", p_variance),
    ("three-statement", "Link the three statements", "FP&A", "Model linking", p_three),
    ("beta", "Unlever and relever beta", "Valuation", "Capital structure", p_beta),
]


# ---------- More desk and deal problems ----------

def p_fra(_: Ctx) -> Built:
    s1, s2 = _spots()[:2]
    fwd = (1 + s2) ** 2 / (1 + s1) - 1
    n, k = 50.0, 0.0560
    pay = n * (k - fwd) / (1 + fwd) / (1 + s1)
    b = SheetBuilder(2)
    b.header("1x2 FRA (fictional), annual periods", ["Value"])
    b.given("s1", "1-year spot", s1, "pct", source="From the bootstrap problem")
    b.given("s2", "2-year spot", s2, "pct", source="From the bootstrap problem")
    b.given("n", "Notional (millions)", n, "num", source=FIC)
    b.given("k", "Dealer's FRA rate (you receive)", k, "pct", source=FIC)
    b.blank()
    b.header("Value", ["Value"])
    b.target("f", "Fair 1-year rate, 1 year forward", fwd, "pct", "(1 + s2)^2 / (1 + s1) - 1", "=(1+{s2})^2/(1+{s1})-1")
    b.target("v", "Value of receiving the dealer rate today (millions)", pay, "num", "N (K - F) / (1 + F), discounted one year at s1", "={n}*({k}-{f})/(1+{f})/(1+{s1})", bold=True, abs_tol=0.005)
    return _done("Price a forward rate agreement", "Find the fair FRA rate from the spot curve and value a dealer's quote.",
                 b, "An FRA locks in a future borrowing rate", "The fair FRA rate is the forward rate the curve already implies. Settlement is paid at the start of the period, so the rate difference is discounted by one period of the forward rate, then back to today.",
                 [("Forward", "(1 + s_2)^2 / (1 + s_1) - 1"), ("FRA value", "N (K - F) / (1 + F) / (1 + s_1)")],
                 f"The curve implies {fwd:.2%}; receiving {k:.2%} is worth {pay:.3f} million today.",
                 "Rates desks quote and hedge FRAs and short-dated swaps from the forward curve.",
                 "Receive when the quote is above fair, pay when below.", H("Quote above fair" if pay > 0 else "Quote below fair", "good" if pay > 0 else "watch"),
                 ["The forward sits above the 1-year spot because the curve slopes up.", "One basis point on 50 million for a year is about 4,700 dollars."], [340, 120])


def p_repo(_: Ctx) -> Built:
    face, px0, px1, cpn, repo, days, hair = 20.0, 99.40, 99.85, 0.0475, 0.0435, 30, 0.02
    cost = face * 1e6 * px0 / 100
    fin = cost * (1 - hair)
    accr = face * 1e6 * cpn * days / 360
    intr = fin * repo * days / 360
    pnl = face * 1e6 * (px1 - px0) / 100 + accr - intr
    b = SheetBuilder(2)
    b.header("Repo-financed bond position (fictional)", ["Value"])
    b.given("f", "Face (millions)", face, "num", source=FIC)
    b.given("p0", "Clean price today", px0, "num", source=FIC)
    b.given("p1", "Clean price in 30 days", px1, "num", source=FIC)
    b.given("c", "Coupon", cpn, "pct", source=FIC)
    b.given("r", "Repo rate", repo, "pct", source=FIC)
    b.given("d", "Days held (actual/360)", days, "num", source=FIC)
    b.given("h", "Haircut", hair, "pct", source=FIC)
    b.blank()
    b.header("P&L in USD", ["Value"])
    b.target("cost", "Purchase cost", cost, "num", "Face x 1m x price / 100", "={f}*1000000*{p0}/100", abs_tol=1)
    b.target("fin", "Cash borrowed in repo", fin, "num", "Cost x (1 - haircut)", "={cost}*(1-{h})", abs_tol=1)
    b.target("eq", "Your own cash needed", cost - fin, "num", "Cost - borrowed", "={cost}-{fin}", abs_tol=1)
    b.target("acc", "Coupon accrued", accr, "num", "Face x 1m x coupon x days / 360", "={f}*1000000*{c}*{d}/360", abs_tol=1)
    b.target("int", "Repo interest", intr, "num", "Borrowed x repo x days / 360", "={fin}*{r}*{d}/360", abs_tol=1)
    b.target("pnl", "Total P&L", pnl, "num", "Price gain + accrual - repo interest", "={f}*1000000*({p1}-{p0})/100+{acc}-{int}", bold=True, abs_tol=1)
    b.target("roe", "Return on your own cash (30 days)", pnl / (cost - fin), "pct", "P&L / own cash", "={pnl}/{eq}")
    return _done("Repo financing P&L", "Buy a bond with borrowed cash, hold it 30 days, and work out the P&L and the return on your own money.",
                 b, "Repo is how desks fund bonds", "In a repo you sell the bond and agree to buy it back, which is a secured loan. The haircut is the part you fund yourself, so leverage magnifies both the carry and the price move.",
                 [("Repo interest", "Cash borrowed x rate x days / 360"), ("P&L", "Price change + accrued coupon - repo interest")],
                 f"The trade makes {pnl:,.0f} dollars, a {pnl / (cost - fin):.1%} return on {cost - fin:,.0f} dollars of your own cash in a month.",
                 "Government bond and basis traders live on repo funding.",
                 "Positive carry helps, but leverage means a small price drop wipes out the month.", H("Leveraged carry", "watch"),
                 ["The haircut sets leverage at about 50 times.", "Most of the P&L is the price move, not carry."], [320, 140])


def p_breakeven(_: Ctx) -> Built:
    nom, real, view = 0.0445, 0.0195, 0.0290
    be = (1 + nom) / (1 + real) - 1
    b = SheetBuilder(2)
    b.header("10-year bonds (fictional)", ["Value"])
    b.given("n", "Nominal treasury yield", nom, "pct", source=FIC)
    b.given("r", "Inflation-linked (real) yield", real, "pct", source=FIC)
    b.given("v", "Your inflation forecast", view, "pct", source=FIC)
    b.blank()
    b.header("Breakeven", ["Value"])
    b.target("be", "Breakeven inflation", be, "pct", "(1 + nominal) / (1 + real) - 1", "=(1+{n})/(1+{r})-1", bold=True)
    b.target("ap", "Approximate breakeven", nom - real, "pct", "Nominal - real", "={n}-{r}")
    b.target("edge", "Your view minus breakeven", view - be, "pct", "Forecast - breakeven", "={v}-{be}")
    return _done("Breakeven inflation", "Read the inflation rate the market prices between nominal and inflation-linked bonds.",
                 b, "Two bonds, one inflation bet", "A nominal bond pays a fixed yield; an inflation-linked bond pays a real yield plus realised inflation. They earn the same if inflation equals the breakeven, by the Fisher relation.",
                 [("Fisher", "(1 + nominal) = (1 + real)(1 + inflation)")],
                 f"The market prices {be:.2%} inflation; your {view:.2%} forecast is {(view - be) * 10000:+.0f} bp away.",
                 "Inflation and rates traders, and central banks, watch breakevens daily.",
                 "If you expect more inflation than the breakeven, own the linker over the nominal.", H("Linker looks cheap" if view > be else "Nominal looks better", "info"),
                 ["The simple difference understates breakeven slightly.", "Liquidity premia make linkers trade a little cheap."], [320, 120])


def p_ev_bridge(_: Ctx) -> Built:
    px, sh, debt, pref, nci, cash, ebitda = 54.0, 310.0, 4200.0, 300.0, 250.0, 1350.0, 2100.0
    eq = px * sh
    ev = eq + debt + pref + nci - cash
    b = SheetBuilder(2)
    b.header("Target (fictional, USD millions)", ["Value"])
    b.given("px", "Share price", px, "num", source=FIC)
    b.given("sh", "Diluted shares (millions)", sh, "num", source=FIC)
    b.given("d", "Total debt", debt, "usd_m", source=FIC)
    b.given("pf", "Preferred stock", pref, "usd_m", source=FIC)
    b.given("nci", "Non-controlling interest", nci, "usd_m", source=FIC)
    b.given("c", "Cash and equivalents", cash, "usd_m", source=FIC)
    b.given("e", "EBITDA", ebitda, "usd_m", source=FIC)
    b.blank()
    b.header("Bridge", ["Value"])
    b.target("eq", "Equity value", eq, "usd_m", "Price x diluted shares", "={px}*{sh}")
    b.target("ev", "Enterprise value", ev, "usd_m", "Equity + debt + preferred + NCI - cash", "={eq}+{d}+{pf}+{nci}-{c}", bold=True)
    b.target("m", "EV / EBITDA", ev / ebitda, "x", "EV / EBITDA", "={ev}/{e}", abs_tol=0.01)
    return _done("Equity value to enterprise value", "Bridge from market cap to enterprise value, the number every multiple uses.",
                 b, "EV is the price of the whole business", "Enterprise value is what you would pay for all the capital: equity plus every other claim, less the cash you get. It pairs with EBITDA because both belong to all capital providers.",
                 [("EV bridge", "Equity + debt + preferred + NCI - cash")],
                 f"Equity of {eq:,.0f} million becomes an EV of {ev:,.0f} million, {ev / ebitda:.2f}x EBITDA.",
                 "Every comps table, pitch and merger model starts with this bridge.",
                 "Use diluted shares and include every claim senior to common equity.", H(f"{ev / ebitda:.1f}x EBITDA", "info"),
                 ["Leaving out NCI overstates the multiple's denominator match.", "Cash is netted because the buyer gets it."], [320, 120])


def p_exchange(_: Ctx) -> Built:
    pa, sha, pt, sht, prem = 80.0, 500.0, 36.0, 200.0, 0.30
    offer = pt * (1 + prem)
    ratio = offer / pa
    new = ratio * sht
    own_t = new / (sha + new)
    b = SheetBuilder(2)
    b.header("All-stock merger (fictional)", ["Value"])
    b.given("pa", "Acquirer share price", pa, "num", source=FIC)
    b.given("sa", "Acquirer shares (millions)", sha, "num", source=FIC)
    b.given("pt", "Target share price", pt, "num", source=FIC)
    b.given("st", "Target shares (millions)", sht, "num", source=FIC)
    b.given("pr", "Offer premium", prem, "pct", source=FIC)
    b.blank()
    b.header("Terms", ["Value"])
    b.target("op", "Offer price per target share", offer, "num", "Target price x (1 + premium)", "={pt}*(1+{pr})", abs_tol=0.01)
    b.target("er", "Exchange ratio (acquirer shares per target share)", ratio, "num", "Offer price / acquirer price", "={op}/{pa}", abs_tol=0.0005)
    b.target("ns", "New acquirer shares issued (millions)", new, "num", "Ratio x target shares", "={er}*{st}", abs_tol=0.05)
    b.target("own", "Target holders' share of the combined company", own_t, "pct", "New shares / (acquirer shares + new)", "={ns}/({sa}+{ns})", bold=True)
    return _done("Exchange ratio and ownership", "Set the exchange ratio for an all-stock deal and see who owns the combined company.",
                 b, "Paying in shares hands over ownership", "In a stock deal the target's holders receive acquirer shares. The exchange ratio fixes how many, so it decides how the combined company is split.",
                 [("Exchange ratio", "Offer price / acquirer price"), ("Ownership", "New shares / total shares")],
                 f"At a 30% premium, target holders get {ratio:.4f} shares each and own {own_t:.1%} of the combined company.",
                 "Boards negotiate the ratio and the pro forma ownership in every stock merger.",
                 "A fixed ratio shares price risk; a fixed value protects the target.", H(f"{own_t:.0%} to target holders", "info"),
                 ["The premium transfers ownership, not just cash value.", "A collar can cap how far the ratio moves."], [340, 120])


DEALS = [("Rowan Foods / Fernhill", 3400.0, 310.0), ("Kestrel Brands / Lumen", 1900.0, 165.0), ("Cobalt Pantry / Arden", 5200.0, 455.0), ("Marlow Snacks / Ivy", 1250.0, 120.0)]


def p_precedents(_: Ctx) -> Built:
    ev = [d[1] for d in DEALS]
    eb = [d[2] for d in DEALS]
    m = [a / c for a, c in zip(ev, eb, strict=True)]
    lo, hi = min(m), max(m)
    srt = sorted(m)
    med = (srt[1] + srt[2]) / 2
    teb, nd, sh = 520.0, 900.0, 150.0
    b = SheetBuilder(5)
    b.header("Precedent deals (fictional, USD millions)", [d[0] for d in DEALS])
    b.given("ev", "Deal enterprise value", ev, "usd_m", source=FIC)
    b.given("eb", "Target LTM EBITDA", eb, "usd_m", source=FIC)
    b.target("m", "EV / EBITDA paid", m, "x", "EV / EBITDA", "={ev}/{eb}", abs_tol=0.01)
    b.blank()
    b.header("Range for Evergreen Kitchens", ["Value"])
    b.given("teb", "Target EBITDA", teb, "usd_m", source=FIC)
    b.given("nd", "Net debt", nd, "usd_m", source=FIC)
    b.given("sh", "Shares (millions)", sh, "num", source=FIC)
    b.target("lo", "Low: value per share at the lowest multiple", (lo * teb - nd) / sh, "num", "(MIN x EBITDA - net debt) / shares", "=(MIN({m:B}:{m:E})*{teb}-{nd})/{sh}", abs_tol=0.05)
    b.target("md", "Mid: at the median multiple", (med * teb - nd) / sh, "num", "MEDIAN is the mean of the middle two of four", "=((SUM({m:B}:{m:E})-MIN({m:B}:{m:E})-MAX({m:B}:{m:E}))/2*{teb}-{nd})/{sh}", bold=True, abs_tol=0.05)
    b.target("hi", "High: at the highest multiple", (hi * teb - nd) / sh, "num", "(MAX x EBITDA - net debt) / shares", "=(MAX({m:B}:{m:E})*{teb}-{nd})/{sh}", abs_tol=0.05)
    return _done("Precedent transactions", "Value a target from what buyers paid in four past deals, as a low, mid and high range.",
                 b, "What control has cost before", "Precedent multiples include a control premium, so they usually sit above trading comps. Bankers show them as a range on the football field.",
                 [("Implied value", "(Deal multiple x EBITDA - net debt) / shares")],
                 f"Precedents imply {(lo * teb - nd) / sh:.2f} to {(hi * teb - nd) / sh:.2f} per share, with a median of {(med * teb - nd) / sh:.2f}.",
                 "Fairness opinions and sell-side pitches always show a precedents bar.",
                 "Compare the mid with the trading comps value to size the control premium.", H(f"Median {med:.1f}x", "info"),
                 ["Multiples cluster between 10x and 11.5x.", "Older deals may reflect a different rate environment."], [300, 125, 125, 125, 125])


PRO += [
    ("fra", "Price a forward rate agreement", "Fixed income", "Forward pricing", p_fra),
    ("repo", "Repo financing P&L", "Fixed income", "Funding and leverage", p_repo),
    ("breakeven", "Breakeven inflation", "Fixed income", "Fisher relation", p_breakeven),
    ("ev-bridge", "Equity value to enterprise value", "Banking", "Capital bridge", p_ev_bridge),
    ("exchange-ratio", "Exchange ratio and ownership", "Banking", "Stock consideration", p_exchange),
    ("precedents", "Precedent transactions", "Banking", "Control multiples", p_precedents),
]
