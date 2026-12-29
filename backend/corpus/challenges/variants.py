"""Variants: the same skill under different circumstances, so an objective can be mastered by repetition.

Real variants change the pair, window, ratio or hedge on the same official snapshots. Equity variants are
FICTIONAL scenarios with different market paths. Every answer is computed here in Python.
"""

import math
from functools import partial

from corpus.challenges import markets_real as mr
from corpus.challenges.framework import COLS, Built, Health, Interpretation, SheetBuilder

_d, _src, _done = mr._d, mr._src, mr._done
NAME = {"EUR": "euro", "GBP": "pound", "AUD": "Australian dollar", "NZD": "New Zealand dollar"}


# ---------- FX crosses against the yen ----------

def fx_cross(base: str, a_day: str, z_day: str, _ctx=None) -> Built:
    meta, r = mr.h10()
    k = f"{base}USD"
    a, z = r[a_day], r[z_day]
    cross = [a[k] * a["USDJPY"], z[k] * z["USDJPY"]]
    cb, cj = z[k] / a[k] - 1, z["USDJPY"] / a["USDJPY"] - 1
    cx = cross[1] / cross[0] - 1
    lb, lj = math.log(1 + cb), math.log(1 + cj)
    b = SheetBuilder(3)
    b.header("Fed H.10 noon rates in New York (official)", [_d(a_day), _d(z_day)])
    b.given("bu", f"{base}/USD (dollars per {NAME[base]})", [a[k], z[k]], "num", sources=[_src(meta, f"{base}/USD", a_day), _src(meta, f"{base}/USD", z_day)])
    b.given("uj", "USD/JPY (yen per dollar)", [a["USDJPY"], z["USDJPY"]], "num", sources=[_src(meta, "USD/JPY", a_day), _src(meta, "USD/JPY", z_day)])
    b.blank()
    b.header("Cross", [_d(a_day), _d(z_day)])
    b.target("x", f"{base}/JPY (yen per {NAME[base]})", cross, "num", f"From {NAME[base]}s to dollars to yen", "={bu}*{uj}", abs_tol=0.005)
    b.blank()
    b.header("Attribution", ["Value"])
    b.target("cb", f"{base}/USD change", cb, "pct", "End over start, less one", "={bu:C}/{bu:B}-1")
    b.target("cj", "USD/JPY change", cj, "pct", "Same", "={uj:C}/{uj:B}-1")
    b.target("cx", f"{base}/JPY change", cx, "pct", "Same for the cross", "={x:C}/{x:B}-1")
    b.target("lb", f"Log move from the {NAME[base]} leg", lb, "pct", "Log changes add", "=LN(1+{cb})", abs_tol=1e-6)
    b.target("lj", "Log move from the yen leg", lj, "pct", "Same", "=LN(1+{cj})", abs_tol=1e-6)
    b.target("sh", f"Share of the {base}/JPY log move from the {NAME[base]} leg", lb / (lb + lj), "pct", "Leg over total", "={lb}/({lb}+{lj})",
             bold=True, abs_tol=0.002)
    driver = NAME[base] if abs(lb) > abs(lj) else "yen"
    interp = Interpretation(
        f"{base}/JPY moved {cx:+.2%} from {_d(a_day)} to {_d(z_day)}: {base}/USD {cb:+.2%} and USD/JPY {cj:+.2%}. The {driver} leg did most of the work.",
        "Desks explain a cross move leg by leg before deciding which leg to hedge.", "Hedge the leg that moves; a cross is two dollar trades at once.",
        Health(f"{base}/JPY {cx:+.2%}", "info"), ["Shares above 100% mean the other leg moved the opposite way.", "Log moves add across legs."])
    return _done(f"Real FX: {base}/JPY from its dollar legs, {_d(a_day, '%b %Y')}",
                 f"Official Fed H.10 rates on {_d(a_day)} and {_d(z_day)}. Build {base}/JPY, then split its move between the {NAME[base]} and yen legs. Every rate is official.",
                 b, "Crosses are two dollar trades", "Every yen cross is priced through the dollar. Splitting the move in log terms tells you which central bank or flow drove it.",
                 [("Cross rate", "EUR/JPY = EUR/USD x USD/JPY"), ("Log split", "ln(1 + c) = ln(1 + a) + ln(1 + b)")], interp, [340, 130, 130], meta)


# ---------- FX value at risk on other pairs ----------

def fx_var(pair: str, label: str, _ctx=None) -> Built:
    meta, r = mr.h10()
    days = sorted(r)[-21:]
    px = [r[d][pair] for d in days]
    ret = [math.log(px[i] / px[i - 1]) for i in range(1, len(px))]
    n = len(ret)
    mean = sum(ret) / n
    sq = [(x - mean) ** 2 for x in ret]
    vol = math.sqrt(sum(sq) / (n - 1))
    z, notional = 2.326, 100.0
    v = z * vol * notional * 1e6
    worst = min(ret) * notional * 1e6
    labels = [_d(d, "%-d %b") for d in days]
    last = COLS[n]
    b = SheetBuilder(n + 2)
    b.header(f"Fed H.10 {label} (official)", labels)
    b.given("px", label, px, "num", sources=[_src(meta, label, d) for d in days])
    b.blank()
    b.header("Daily log returns", labels[1:])
    b.target("ret", "Log return", ret, "num", "ln of today over yesterday", "=LN({px:1}/{px})", abs_tol=1e-6)
    b.target("sq", "Squared deviation from the mean", sq, "num", "Distance from the average, squared", f"=({{ret}}-AVERAGE({{ret:B}}:{{ret:{last}}}))^2", abs_tol=1e-9)
    b.blank()
    b.header(f"Risk on a long 100m position in {label[:3]}", ["Value"])
    b.given("z", "99% one-tailed z-score", z, "num", source="Standard normal table")
    b.given("n", "Notional (USD millions)", notional, "num", source="Position size chosen for the exercise")
    b.target("vol", "Daily volatility", vol, "pct", "Sample standard deviation, n - 1", f"=SQRT(SUM({{sq:B}}:{{sq:{last}}})/({n}-1))", abs_tol=1e-6)
    b.target("v", "One-day 99% VaR (USD)", v, "num", "z times volatility times notional", "={z}*{vol}*{n}*1000000", bold=True, abs_tol=500)
    b.target("w", "Worst actual day (USD)", worst, "num", "Smallest return times the position", f"=MIN({{ret:B}}:{{ret:{last}}})*{{n}}*1000000", abs_tol=500)
    b.target("x", "Worst day as a multiple of VaR", -worst / v, "num", "Above 1 breaks the model", "=-{w}/{v}", bold=True, abs_tol=0.01)
    interp = Interpretation(f"{label}: daily volatility {vol:.2%}, VaR {v:,.0f} on 100m, worst day {worst:,.0f} ({-worst / v:.2f}x VaR).",
                            "Risk sets limits per pair; each pair has its own volatility.", "Size each pair to the same VaR, not the same notional.",
                            Health(f"Worst day {-worst / v:.2f}x VaR", "watch" if -worst > v else "good"), ["Compare with USD/JPY: volatility differs by pair."])
    return _done(f"Real FX: {label} volatility and VaR", f"Official Fed H.10 {label} for the 21 business days to {_d(days[-1])}. Measure volatility, VaR on 100m, "
                 "and test it against the worst day. The position size was chosen for the exercise; every rate is official.",
                 b, "Same method, different pair", "The method does not change between pairs; the volatility does, and so does the size a limit allows.",
                 [("Log return", "r_t = ln(S_t / S_(t-1))"), ("Parametric VaR", "VaR = z x sigma x notional")], interp, [330] + [74] * n, meta)


# ---------- Oil: other crack ratios ----------

def crack(g: int, dsl: int, _ctx=None) -> Built:
    meta, _c, r = mr.eia("eia_spot_202612")
    days = sorted(r)
    c = g + dsl
    w = [r[d]["wti"] for d in days]
    gb = [r[d]["gasoline_nyh"] * 42 for d in days]
    ub = [r[d]["ulsd_nyh"] * 42 for d in days]
    k = [(g * a + dsl * u) / c - x for a, u, x in zip(gb, ub, w, strict=True)]
    n = len(days)
    last = COLS[n]
    labels = [_d(d, "%-d %b") for d in days]
    b = SheetBuilder(n + 1)
    b.header("EIA daily spot prices (official)", labels)
    b.given("w", "WTI Cushing ($/bbl)", w, "num", sources=[_src(meta, "WTI spot", d) for d in days])
    b.given("g", "NY Harbor gasoline ($/gal)", [r[d]["gasoline_nyh"] for d in days], "num", sources=[_src(meta, "NY Harbor gasoline spot", d) for d in days])
    b.given("u", "NY Harbor ULSD ($/gal)", [r[d]["ulsd_nyh"] for d in days], "num", sources=[_src(meta, "NY Harbor ULSD spot", d) for d in days])
    b.blank()
    b.header(f"{c}:{g}:{dsl} crack", labels)
    b.target("k", f"{c}:{g}:{dsl} crack ($/bbl)", k, "num", f"{c} barrels of crude make {g} of gasoline and {dsl} of diesel; convert gallons by 42",
             f"=({g}*{{g}}*42+{dsl}*{{u}}*42)/{c}-{{w}}", bold=True, abs_tol=0.005)
    b.blank()
    b.header("Summary", ["Value"])
    b.target("avg", "Average crack ($/bbl)", sum(k) / n, "num", "Mean", f"=AVERAGE({{k:B}}:{{k:{last}}})", abs_tol=0.005)
    b.target("ch", "Change over the month ($/bbl)", k[-1] - k[0], "num", "Last less first", f"={{k:{last}}}-{{k:B}}", bold=True, abs_tol=0.005)
    interp = Interpretation(f"The {c}:{g}:{dsl} crack went from {k[0]:.2f} to {k[-1]:.2f} dollars a barrel, averaging {sum(k) / n:.2f}.",
                            "Refiners pick the ratio that matches their product yield; diesel-heavy refiners use 2:1:1.",
                            "More diesel in the ratio means more exposure to the diesel crack, which fell hardest in December.",
                            Health(f"{k[-1] - k[0]:+.2f} $/bbl", "info"), ["Compare with the 3:2:1: the weights change the result."])
    return _done(f"Real oil: the {c}:{g}:{dsl} crack spread", f"Official EIA spot prices, {_d(days[0])} to {_d(days[-1])}. Build the {c}:{g}:{dsl} crack each day "
                 "and compare it with the 3:2:1. Every price is official.", b, "Ratios follow refinery yields",
                 "CME lists 3:2:1, 5:3:2 and 2:1:1 cracks. The ratio should match what the refinery actually makes.",
                 [("Barrel conversion", "$/bbl = $/gal x 42")], interp, [320] + [72] * n, meta)


# ---------- Oil: other cross hedges ----------

def basis(cargo: str, hedge: str, cargo_label: str, hedge_label: str, per_gal: bool, _ctx=None) -> Built:
    meta, _c, r = mr.eia("eia_spot_202612")
    a, z = min(r), max(r)
    conv = 42 if per_gal else 1
    cp = [r[a][cargo] * conv, r[z][cargo] * conv]
    hp = [r[a][hedge], r[z][hedge]]
    cg, hg = (cp[1] - cp[0]) * 1e6, -(hp[1] - hp[0]) * 1e6
    b = SheetBuilder(3)
    b.header("EIA daily spot prices (official)", [_d(a), _d(z)])
    b.given("c", f"{cargo_label} ({'$/gal' if per_gal else '$/bbl'})", [r[a][cargo], r[z][cargo]], "num", sources=[_src(meta, cargo_label, a), _src(meta, cargo_label, z)])
    b.given("h", f"{hedge_label} ($/bbl)", hp, "num", sources=[_src(meta, hedge_label, a), _src(meta, hedge_label, z)])
    b.blank()
    b.header("A million-barrel cargo, hedged", ["Value"])
    if per_gal:
        b.target("cb", f"{cargo_label} on entry ($/bbl)", cp[0], "num", "42 gallons a barrel", "={c:B}*42", abs_tol=0.005)
        b.target("ce", f"{cargo_label} on exit ($/bbl)", cp[1], "num", "Same", "={c:C}*42", abs_tol=0.005)
        cf = "=({ce}-{cb})*1000000"
    else:
        cf = "=({c:C}-{c:B})*1000000"
    b.target("cg", "Cargo P&L (USD)", cg, "num", "Price change on a million barrels", cf, abs_tol=50)
    b.target("hg", f"Hedge P&L, short {hedge_label} (USD)", hg, "num", "You sold the hedge", "=-({h:C}-{h:B})*1000000", abs_tol=50)
    b.target("nt", "Hedged P&L (USD)", cg + hg, "num", "Both", "={cg}+{hg}", bold=True, abs_tol=50)
    eff = -hg / cg if cg else 0.0
    b.target("ef", "Hedge gain as a share of the cargo P&L", eff, "pct", "Minus hedge over cargo", "=-{hg}/{cg}", abs_tol=0.002)
    interp = Interpretation(f"The {cargo_label} cargo made {cg:,.0f} and the {hedge_label} hedge {hg:,.0f}; hedged result {cg + hg:,.0f}.",
                            "Traders choose a hedge for liquidity, then live with the basis between it and the cargo.",
                            "Check the basis before you hedge. A cross hedge can add risk when the two prices diverge.",
                            Health(f"Hedged {cg + hg:,.0f}", "good" if abs(cg + hg) < abs(cg) else "bad"),
                            ["If the hedge P&L has the same sign as the cargo P&L, the hedge made things worse."])
    return _done(f"Real oil: a {cargo_label} cargo hedged with {hedge_label}", f"Official EIA spot prices on {_d(a)} and {_d(z)}. Mark a million-barrel "
                 f"{cargo_label} cargo and a short {hedge_label} hedge, then judge the hedge. Cargo size chosen for the exercise; every price is official.",
                 b, "Basis risk again", "Spot prices stand in for futures. The hedged P&L is the change in the gap between cargo and hedge prices.",
                 [("Cargo P&L", "(P_exit - P_entry) x barrels"), ("Short hedge P&L", "-(F_exit - F_entry) x barrels")], interp, [330, 130, 130], meta)


# ---------- Oil: other curve dates ----------

def curve(a: str, z: str, _ctx=None) -> Built:
    meta, _c, r = mr.eia("eia_futures_202403")
    ca, cz = [r[a][f"cl{i}"] for i in range(1, 5)], [r[z][f"cl{i}"] for i in range(1, 5)]
    b = SheetBuilder(3)
    b.header("NYMEX WTI futures via EIA (official, $/bbl)", [_d(a), _d(z)])
    for i in range(1, 5):
        b.given(f"c{i}", f"Contract {i}", [ca[i - 1], cz[i - 1]], "num", sources=[_src(meta, f"WTI contract {i}", a), _src(meta, f"WTI contract {i}", z)])
    b.blank()
    b.header("Shape", [_d(a), _d(z)])
    b.target("s", "Contract 1 less contract 4", [ca[0] - ca[3], cz[0] - cz[3]], "num", "Positive is backwardation", "={c1}-{c4}", abs_tol=0.005)
    b.target("ry", "Annualised roll yield, 1 into 2", [(ca[0] / ca[1] - 1) * 12, (cz[0] / cz[1] - 1) * 12], "pct", "Monthly gap, times 12", "=({c1}/{c2}-1)*12")
    b.blank()
    b.header("Move", ["Value"])
    b.target("m1", "Change in contract 1 ($/bbl)", cz[0] - ca[0], "num", "Later less earlier", "={c1:C}-{c1:B}", abs_tol=0.005)
    b.target("ds", "Change in the 1-4 spread ($/bbl)", (cz[0] - cz[3]) - (ca[0] - ca[3]), "num", "Did backwardation deepen?", "={s:C}-{s:B}", bold=True, abs_tol=0.005)
    deeper = (cz[0] - cz[3]) > (ca[0] - ca[3])
    interp = Interpretation(f"Contract 1 moved {cz[0] - ca[0]:+.2f}; the 1-4 spread went from {ca[0] - ca[3]:.2f} to {cz[0] - cz[3]:.2f}.",
                            "Commodity desks read whether the prompt market is tightening.", "A deepening backwardation alongside rising prices signals prompt tightness.",
                            Health("Backwardation deepened" if deeper else "Backwardation eased", "info"), ["EIA stopped this series after 5 Apr 2024."])
    return _done(f"Real oil: the WTI curve, {_d(a, '%-d %b')} to {_d(z, '%-d %b %Y')}", f"Official NYMEX WTI settlements via EIA on {_d(a)} and {_d(z)}. Read the shape and "
                 "how it changed. EIA stopped this series after 5 Apr 2024.", b, "Shape and level move together", "Watch both the price and the spread between contracts.",
                 [("Roll yield, annualised", "(F_1 / F_2 - 1) x 12")], interp, [330, 130, 130], meta)


# ---------- Equities (FICTIONAL variants) ----------

def tca(side: str, arrival: float, mkt_p: list[float], fills: list[int], fill_off: float, order: int, close: float, _ctx=None) -> Built:
    mv = [520_000, 380_000, 300_000, 260_000, 280_000, 340_000, 450_000, 700_000]
    fp = [p + fill_off if side == "buy" else p - fill_off for p in mkt_p]
    n = len(mv)
    last = COLS[n]
    sgn = 1 if side == "buy" else -1
    avg = sum(q * p for q, p in zip(fills, fp, strict=True)) / sum(fills)
    vwap = sum(v * p for v, p in zip(mv, mkt_p, strict=True)) / sum(mv)
    filled = sum(fills)
    opp = sgn * (order - filled) * (close - arrival)
    ist = (sgn * (avg - arrival) * filled + opp) / (arrival * order) * 1e4
    lab = ["09:30", "10:15", "11:00", "11:45", "12:30", "13:15", "14:00", "14:45"]
    b = SheetBuilder(n + 1)
    b.header(f"FICTIONAL. {side.title()} order: {order:,} shares, arrival {arrival:.2f}", lab)
    b.given("mv", "Market volume", [float(x) for x in mv], "num", source=mr.FIC)
    b.given("mp", "Market VWAP in the interval", mkt_p, "num", source=mr.FIC)
    b.given("fq", "Your fills", [float(x) for x in fills], "num", source=mr.FIC)
    b.given("fp", "Your fill price", fp, "num", source=mr.FIC)
    b.blank()
    b.header("Blotter", lab)
    b.target("nt", "Notional filled (USD)", [q * p for q, p in zip(fills, fp, strict=True)], "num", "Shares times price", "={fq}*{fp}", abs_tol=1)
    b.target("mn", "Market notional (USD)", [v * p for v, p in zip(mv, mkt_p, strict=True)], "num", "Same for the market", "={mv}*{mp}", abs_tol=1)
    b.blank()
    b.header("TCA", ["Value"])
    b.given("ar", "Arrival price", arrival, "num", source=mr.FIC)
    b.given("oq", "Order size", float(order), "num", source=mr.FIC)
    b.given("cl", "Close", close, "num", source=mr.FIC)
    b.given("sg", "Side sign (+1 buy, -1 sell)", float(sgn), "num", source=mr.FIC)
    b.target("ap", "Average price", avg, "num", "Notional over shares", f"=SUM({{nt:B}}:{{nt:{last}}})/SUM({{fq:B}}:{{fq:{last}}})", abs_tol=0.0005)
    b.target("vw", "Market VWAP", vwap, "num", "Same for the market", f"=SUM({{mn:B}}:{{mn:{last}}})/SUM({{mv:B}}:{{mv:{last}}})", abs_tol=0.0005)
    b.target("sv", "Slippage against VWAP (bp, positive is worse)", sgn * (avg - vwap) / vwap * 1e4, "num", "Sign it by side", "={sg}*({ap}-{vw})/{vw}*10000", abs_tol=0.05)
    b.target("is", "Implementation shortfall (bp)", ist, "num", "Execution plus opportunity cost, signed by side",
             f"=({{sg}}*({{ap}}-{{ar}})*SUM({{fq:B}}:{{fq:{last}}})+{{sg}}*({{oq}}-SUM({{fq:B}}:{{fq:{last}}}))*({{cl}}-{{ar}}))/({{ar}}*{{oq}})*10000", bold=True, abs_tol=0.05)
    interp = Interpretation(f"{side.title()}: {sgn * (avg - vwap) / vwap * 1e4:.1f} bp against VWAP, {ist:.1f} bp shortfall.", "Execution desks report TCA by side.",
                            "Sells in a falling market cost money the same way buys in a rising one do.", Health(f"Shortfall {ist:.0f} bp", "watch"), ["Sign every cost by side."])
    return _done(f"Execution: TCA on a {side} order ({'falling' if mkt_p[-1] < mkt_p[0] else 'rising'} market)",
                 f"FICTIONAL. Work out VWAP slippage and implementation shortfall on a {order:,}-share {side} order.", b, "Costs are signed by side",
                 "For a sell, a price below the benchmark is the cost. Multiply by the side sign so positive always means worse.",
                 [("VWAP", "Sum (price x volume) / Sum volume"), ("Implementation shortfall", "((P_avg - P_arr) x filled + (P_close - P_arr) x unfilled) / (P_arr x order)")],
                 interp, [330] + [80] * n)


def beta_hedge(port: float, beta: float, fut: float, mult: float, r_idx: float, r_port: float, _ctx=None) -> Built:
    n_c = port * 1e6 * beta / (fut * mult)
    nr = float(round(n_c))
    pp, hp = port * 1e6 * r_port, nr * fut * -r_idx * mult
    alpha = r_port - beta * r_idx
    b = SheetBuilder(2)
    b.header("FICTIONAL. Portfolio and index future", ["Value"])
    for k, label, v, f in [("pv", "Portfolio (USD millions)", port, "num"), ("be", "Beta", beta, "num"), ("fp", "Future price", fut, "num"),
                           ("mu", "Multiplier (USD per point)", mult, "num"), ("ri", "Index return", r_idx, "pct"), ("rp", "Portfolio return", r_port, "pct")]:
        b.given(k, label, v, f, source=mr.FIC)
    b.blank()
    b.header("Hedge and attribution", ["Value"])
    b.target("nc", "Contracts for zero beta", n_c, "num", "Beta-weighted value over one contract", "={pv}*1000000*{be}/({fp}*{mu})", abs_tol=0.05)
    b.target("nr", "Whole contracts sold", nr, "num", "Round", "=ROUND({nc},0)", abs_tol=0.01)
    b.target("pp", "Portfolio P&L (USD)", pp, "num", "Return on value", "={pv}*1000000*{rp}", abs_tol=1)
    b.target("hp", "Futures P&L (USD)", hp, "num", "Short futures gain when the index falls", "={nr}*{fp}*-{ri}*{mu}", abs_tol=1)
    b.target("al", "Alpha", alpha, "pct", "Return less beta times the index", "={rp}-{be}*{ri}", bold=True)
    interp = Interpretation(f"{nr:.0f} contracts; hedged P&L {pp + hp:,.0f}; alpha {alpha:+.2%}.", "PMs hedge beta to see stock-picking alone.",
                            "Positive alpha with a falling market is a win for the manager.", Health(f"Alpha {alpha:+.2%}", "good" if alpha > 0 else "bad"), ["Beta drifts."])
    return _done(f"Beta hedge: {port:.0f}m at beta {beta:.2f}", "FICTIONAL. Size the futures hedge, then split the week into market and stock picking.",
                 b, "Beta-weighted hedging", "Sell futures worth beta times the portfolio.", [("Contracts", "N = V x beta / (F x multiplier)"), ("Alpha", "r_p - beta x r_index")],
                 interp, [320, 120])


def pairs(a: list[float], bq: list[float], name: str, _ctx=None) -> Built:
    n = len(a)
    ratio = [x / y for x, y in zip(a, bq, strict=True)]
    mean = sum(ratio) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in ratio) / (n - 1))
    zs = (ratio[-1] - mean) / sd
    last = COLS[n]
    lab = [f"Day {i + 1}" for i in range(n)]
    b = SheetBuilder(n + 1)
    b.header(f"FICTIONAL. {name}", lab)
    b.given("a", "Stock A", a, "num", source=mr.FIC)
    b.given("b", "Stock B", bq, "num", source=mr.FIC)
    b.blank()
    b.header("Spread", lab)
    b.target("r", "Ratio A / B", ratio, "num", "Divide", "={a}/{b}", abs_tol=0.0005)
    b.target("dv", "Squared deviation", [(x - mean) ** 2 for x in ratio], "num", "From the mean ratio", f"=({{r}}-AVERAGE({{r:B}}:{{r:{last}}}))^2", abs_tol=1e-7)
    b.blank()
    b.header("Signal", ["Value"])
    b.target("sd", "Standard deviation", sd, "num", "n - 1", f"=SQRT(SUM({{dv:B}}:{{dv:{last}}})/({n}-1))", abs_tol=0.0005)
    b.target("z", "Z-score today", zs, "num", "Distance from the mean in standard deviations", f"=({{r:{last}}}-AVERAGE({{r:B}}:{{r:{last}}}))/{{sd}}", bold=True, abs_tol=0.01)
    act = "sell A, buy B" if zs > 2 else "buy A, sell B" if zs < -2 else "do nothing"
    interp = Interpretation(f"z = {zs:.2f}: the 2.0 rule says {act}.", "Stat-arb desks trade only past a threshold.", "Inside the band, no trade is the trade.",
                            Health(f"z = {zs:.2f}", "watch" if abs(zs) > 2 else "info"), ["Check the pair has not broken for a reason."])
    return _done(f"Pairs trading: {name}", "FICTIONAL. Measure the stretch and decide whether the rule trades.", b, "Mean reversion",
                 "A stretched ratio is a reason to look, not a reason to trade.", [("Z-score", "z = (R_today - mean) / sd")], interp, [300] + [70] * n)


V = [
    ("fx-cross-gbp-q4", "Real FX: GBP/JPY from its dollar legs", "FX", "Cross rates", partial(fx_cross, "GBP", "2026-10-26", "2026-12-18")),
    ("fx-cross-aud-nov", "Real FX: AUD/JPY from its dollar legs", "FX", "Cross rates", partial(fx_cross, "AUD", "2026-11-02", "2026-12-01")),
    ("fx-cross-nzd-dec", "Real FX: NZD/JPY from its dollar legs", "FX", "Cross rates", partial(fx_cross, "NZD", "2026-12-01", "2026-12-18")),
    ("fx-var-eur", "Real FX: EUR/USD volatility and VaR", "FX", "Volatility and VaR", partial(fx_var, "EURUSD", "EUR/USD")),
    ("fx-var-gbp", "Real FX: GBP/USD volatility and VaR", "FX", "Volatility and VaR", partial(fx_var, "GBPUSD", "GBP/USD")),
    ("fx-var-aud", "Real FX: AUD/USD volatility and VaR", "FX", "Volatility and VaR", partial(fx_var, "AUDUSD", "AUD/USD")),
    ("oil-crack-211", "Real oil: the 2:1:1 crack spread", "Commodities", "Spread margin", partial(crack, 1, 1)),
    ("oil-crack-532", "Real oil: the 5:3:2 crack spread", "Commodities", "Spread margin", partial(crack, 3, 2)),
    ("oil-basis-wti", "Real oil: a WTI cargo hedged with Brent", "Commodities", "Basis risk", partial(basis, "wti", "brent", "WTI", "Brent", False)),
    ("oil-basis-gas", "Real oil: a gasoline cargo hedged with WTI", "Commodities", "Basis risk", partial(basis, "gasoline_nyh", "wti", "NY Harbor gasoline", "WTI", True)),
    ("oil-curve-mar", "Real oil: the WTI curve in early March 2024", "Commodities", "Term structure", partial(curve, "2024-03-01", "2024-03-15")),
    ("oil-curve-apr", "Real oil: the WTI curve into April 2024", "Commodities", "Term structure", partial(curve, "2024-03-15", "2024-04-05")),
]
VE = [
    ("eq-tca-sell", "Execution: TCA on a sell order", "Equities", "Transaction cost analysis",
     partial(tca, "sell", 80.0, [79.92, 79.85, 79.80, 79.70, 79.74, 79.62, 79.55, 79.50], [70_000, 50_000, 45_000, 40_000, 40_000, 45_000, 60_000, 80_000], 0.03, 500_000, 79.40)),
    ("eq-tca-quiet", "Execution: TCA in a flat market", "Equities", "Transaction cost analysis",
     partial(tca, "buy", 25.0, [25.02, 24.99, 25.01, 25.00, 25.03, 24.98, 25.01, 25.02], [20_000, 15_000, 12_000, 10_000, 12_000, 14_000, 18_000, 24_000], 0.01, 125_000, 25.01)),
    ("eq-beta-up", "Hedge a portfolio in a rising week", "Equities", "Beta hedge", partial(beta_hedge, 80.0, 0.85, 5800.0, 50.0, 0.024, 0.031)),
    ("eq-beta-high", "Hedge a high-beta portfolio", "Equities", "Beta hedge", partial(beta_hedge, 45.0, 1.60, 21000.0, 20.0, -0.018, -0.026)),
    ("eq-pairs-low", "Pairs trading: a pair below its mean", "Equities", "Mean reversion",
     partial(pairs, [30.10, 30.35, 30.05, 29.80, 29.60, 29.40, 29.15, 29.00, 28.70, 28.45, 28.30, 28.10],
             [15.00, 15.08, 15.02, 14.98, 15.01, 15.04, 15.03, 15.06, 15.02, 15.05, 15.07, 15.10], "two refiners")),
    ("eq-pairs-band", "Pairs trading: inside the band", "Equities", "Mean reversion",
     partial(pairs, [50.0, 50.4, 50.1, 49.8, 50.3, 50.6, 50.2, 49.9, 50.4, 50.7, 50.3, 50.5],
             [25.0, 25.1, 25.05, 24.95, 25.1, 25.2, 25.1, 25.0, 25.15, 25.25, 25.1, 25.2], "two banks")),
]
