"""Trader problems for FX, commodities and equities.

FX and oil problems read stored snapshots of official data (Federal Reserve H.10, U.S. EIA). Each snapshot has a
JSON file with its source URL, fetch time and SHA-256, and loading fails if the hash differs. Equity execution
problems need intraday prints that no free official source publishes, so they are FICTIONAL and labelled so.
Every answer is computed here in Python.
"""

import csv
import hashlib
import json
import math
from datetime import date

from corpus.challenges.framework import COLS, Built, Health, Interpretation, SheetBuilder
from corpus.learning.lessons import Ctx

DATA = __import__("pathlib").Path(__file__).parent / "data"


def _snap(name: str) -> tuple[dict, list[list[str]]]:
    meta = json.loads((DATA / f"{name}.json").read_text())
    raw = (DATA / f"{name}.csv").read_bytes()
    if hashlib.sha256(raw).hexdigest() != meta["sha256"]:
        raise ValueError(f"snapshot {name} does not match its recorded hash")
    return meta, list(csv.reader(raw.decode().splitlines()))


def h10() -> tuple[dict, dict[str, dict[str, float]]]:
    """Rates by date. EUR and GBP are USD per unit; JPY is yen per USD, as the Fed publishes them."""
    meta, rows = _snap("fed_h10_202612")
    head = rows[5]
    cols = {"EURUSD": head.index("RXI$US_N.B.EU"), "GBPUSD": head.index("RXI$US_N.B.UK"), "USDJPY": head.index("RXI_N.B.JA"),
            "AUDUSD": head.index("RXI$US_N.B.AL"), "NZDUSD": head.index("RXI$US_N.B.NZ"), "USDCHF": head.index("RXI_N.B.SZ"),
            "USDCAD": head.index("RXI_N.B.CA")}
    out = {}
    for r in rows[6:]:
        try:
            out[r[0]] = {k: float(r[i]) for k, i in cols.items()}
        except ValueError:  # "ND" on holidays
            continue
    return meta, out


def eia(name: str) -> tuple[dict, list[str], dict[str, dict[str, float]]]:
    meta, rows = _snap(name)
    head = rows[0]
    return meta, head[1:], {r[0]: {h: float(v) for h, v in zip(head[1:], r[1:], strict=True)} for r in rows[1:]}


def _d(iso: str, fmt: str = "%-d %b %Y") -> str:
    return date.fromisoformat(iso).strftime(fmt)


def _src(meta: dict, what: str, day: str) -> dict:
    url = meta.get("url", "")
    return {"note": f"{meta['source']}: {what}, {_d(day)}", "url": url, "sha256": meta["sha256"]}


def _done(title, brief, b, bg_title, bg, refs, interp, widths, meta=None) -> Built:
    b.resolve()
    ctx = [("snapshot", f"{meta['source']} fetched {meta['fetched_at']}, sha256 {meta['sha256'][:12]}")] if meta else []
    return Built(title, brief, b.cells, b.targets, [{"title": bg_title, "text": bg}],
                 [{"name": n, "formula": f} for n, f in refs], lambda _v: interp, widths, ctx)


# ---------- FX (Federal Reserve H.10) ----------

FX_A, FX_B = "2026-12-01", "2026-12-18"


def p_fx_cross(_: Ctx) -> Built:
    meta, r = h10()
    a, z = r[FX_A], r[FX_B]
    eurjpy = [a["EURUSD"] * a["USDJPY"], z["EURUSD"] * z["USDJPY"]]
    gbpjpy = [a["GBPUSD"] * a["USDJPY"], z["GBPUSD"] * z["USDJPY"]]
    eurgbp = [a["EURUSD"] / a["GBPUSD"], z["EURUSD"] / z["GBPUSD"]]
    ch = {k: z[k] / a[k] - 1 for k in ("EURUSD", "USDJPY", "GBPUSD")}
    ch_ej = eurjpy[1] / eurjpy[0] - 1
    b = SheetBuilder(3)
    b.header("Fed H.10 noon rates in New York (official)", [_d(FX_A), _d(FX_B)])
    b.given("eu", "EUR/USD (dollars per euro)", [a["EURUSD"], z["EURUSD"]], "num", sources=[_src(meta, "EUR/USD", FX_A), _src(meta, "EUR/USD", FX_B)])
    b.given("gu", "GBP/USD (dollars per pound)", [a["GBPUSD"], z["GBPUSD"]], "num", sources=[_src(meta, "GBP/USD", FX_A), _src(meta, "GBP/USD", FX_B)])
    b.given("uj", "USD/JPY (yen per dollar)", [a["USDJPY"], z["USDJPY"]], "num", sources=[_src(meta, "USD/JPY", FX_A), _src(meta, "USD/JPY", FX_B)])
    b.blank()
    b.header("Crosses implied by the dollar legs", [_d(FX_A), _d(FX_B)])
    b.target("ej", "EUR/JPY (yen per euro)", eurjpy, "num", "Go from euros to dollars, then dollars to yen", "={eu}*{uj}", abs_tol=0.005)
    b.target("gj", "GBP/JPY (yen per pound)", gbpjpy, "num", "Same route for sterling", "={gu}*{uj}", abs_tol=0.005)
    b.target("eg", "EUR/GBP (pounds per euro)", eurgbp, "num", "Both legs are quoted in dollars", "={eu}/{gu}", abs_tol=0.00005)
    b.blank()
    b.header("Who moved?", ["Value"])
    b.target("ceu", "EUR/USD change", ch["EURUSD"], "pct", "End over start, less one", "={eu:C}/{eu:B}-1")
    b.target("cuj", "USD/JPY change", ch["USDJPY"], "pct", "Same for USD/JPY", "={uj:C}/{uj:B}-1")
    b.target("cej", "EUR/JPY change", ch_ej, "pct", "Same for the cross", "={ej:C}/{ej:B}-1")
    b.target("chk", "EUR/JPY change rebuilt from the two legs", (1 + ch["EURUSD"]) * (1 + ch["USDJPY"]) - 1, "pct",
             "Percentage moves compound, they do not add", "=(1+{ceu})*(1+{cuj})-1")
    b.target("le", "Log move from the euro leg", math.log(1 + ch["EURUSD"]), "pct", "Log changes add, percentage changes do not", "=LN(1+{ceu})", abs_tol=1e-6)
    b.target("ly", "Log move from the yen leg", math.log(1 + ch["USDJPY"]), "pct", "Same for USD/JPY", "=LN(1+{cuj})", abs_tol=1e-6)
    b.target("off", "Share of the euro leg's move cancelled by the yen leg", -math.log(1 + ch["USDJPY"]) / math.log(1 + ch["EURUSD"]), "pct",
             "Compare the two log moves", "=-{ly}/{le}", bold=True, abs_tol=0.002)
    b.resolve()
    off = -math.log(1 + ch["USDJPY"]) / math.log(1 + ch["EURUSD"])
    driver = "euro" if abs(ch["EURUSD"]) > abs(ch["USDJPY"]) else "yen"
    interp = Interpretation(
        f"From {_d(FX_A)} to {_d(FX_B)} EUR/USD moved {ch['EURUSD']:+.2%} and USD/JPY {ch['USDJPY']:+.2%}, so EUR/JPY moved {ch_ej:+.2%}. "
        f"The {driver} leg drove the cross; the other leg " + (f"cancelled {off:.0%} of the euro move." if off > 0 else "added to it."),
        "FX desks quote crosses from the two dollar legs and explain a cross move by splitting it between them.",
        "Hedge the leg that is actually moving. A EUR/JPY position is mostly a yen view when USD/JPY drives the cross.",
        Health(f"EUR/JPY {ch_ej:+.2%}", "info"),
        ["The two legs compound, so their percentage changes do not simply add.", "Log returns add, which is why the split uses LN."])
    return _done("Real FX: rebuild the crosses and find who moved",
                 f"Official Federal Reserve H.10 rates for {_d(FX_A)} and {_d(FX_B)}. Build EUR/JPY, GBP/JPY and EUR/GBP from the dollar legs, "
                 "then split the EUR/JPY move between its two legs. Every rate is official.",
                 b, "Most currencies trade against the dollar", "Liquidity in FX is deepest against the U.S. dollar, so desks price a cross such as EUR/JPY "
                 "through the two dollar pairs. The Federal Reserve's H.10 release publishes noon buying rates in New York every business day; open any rate to see the source.",
                 [("Cross rate", "EUR/JPY = EUR/USD x USD/JPY"), ("Compounded change", "(1 + a)(1 + b) - 1"), ("Log split", "ln(1 + c) = ln(1 + a) + ln(1 + b)")],
                 interp, [340, 130, 130], meta)


def p_fx_var(_: Ctx) -> Built:
    meta, r = h10()
    days = sorted(r)[-21:]
    px = [r[d]["USDJPY"] for d in days]
    ret = [math.log(px[i] / px[i - 1]) for i in range(1, len(px))]
    n = len(ret)
    mean = sum(ret) / n
    sq = [(x - mean) ** 2 for x in ret]
    var = sum(sq) / (n - 1)
    vol = math.sqrt(var)
    ann = vol * math.sqrt(252)
    z, notional = 2.326, 100.0
    var_usd = z * vol * notional * 1e6
    worst = min(ret) * notional * 1e6
    labels = [_d(d, "%-d %b") for d in days]
    last = COLS[n]
    b = SheetBuilder(n + 2)
    b.header("Fed H.10 USD/JPY, yen per dollar (official)", labels)
    b.given("px", "USD/JPY", px, "num", sources=[_src(meta, "USD/JPY", d) for d in days])
    b.blank()
    b.header("Daily log returns", labels[1:])
    b.target("ret", "Log return", ret, "num", "Natural log of today over yesterday", "=LN({px:1}/{px})", abs_tol=1e-6)
    b.target("sq", "Squared deviation from the mean", sq, "num", "Square each return's distance from the average return",
             f"=({{ret}}-AVERAGE({{ret:B}}:{{ret:{last}}}))^2", abs_tol=1e-9)
    b.blank()
    b.header("Risk on a long 100m USD position against yen", ["Value"])
    b.given("z", "99% one-tailed z-score", z, "num", source="Standard normal table")
    b.given("n", "Notional (USD millions)", notional, "num", source="Position size chosen for the exercise")
    b.target("var", "Sample variance of daily returns", var, "num", "Divide by n - 1, not n", f"=SUM({{sq:B}}:{{sq:{last}}})/({n}-1)", abs_tol=1e-10)
    b.target("vol", "Daily volatility", vol, "pct", "Back to return units", "=SQRT({var})", abs_tol=1e-6)
    b.target("ann", "Annualised volatility", ann, "pct", "About 252 trading days a year; volatility scales with the square root of time",
             "={vol}*SQRT(252)", abs_tol=1e-5)
    b.target("v", "One-day 99% value at risk (USD)", var_usd, "num", "How far one bad day in a hundred can take the position",
             "={z}*{vol}*{n}*1000000", bold=True, abs_tol=500)
    b.target("w", "Worst actual one-day P&L in the window (USD)", worst, "num", "Smallest return times the position",
             f"=MIN({{ret:B}}:{{ret:{last}}})*{{n}}*1000000", abs_tol=500)
    b.target("x", "Worst day as a multiple of VaR", -worst / var_usd, "num", "Above 1 means the window already broke its own VaR",
             "=-{w}/{v}", bold=True, abs_tol=0.01)
    b.resolve()
    interp = Interpretation(
        f"Over the 20 business days to {_d(days[-1])}, USD/JPY's daily volatility was {vol:.2%} ({ann:.1%} annualised). One-day 99% VaR on "
        f"100m is about {var_usd:,.0f} dollars; the worst actual day was {worst:,.0f}, {-worst / var_usd:.2f} times VaR.",
        "Risk managers set FX limits in VaR terms and back-test them against the P&L that actually happened.",
        "Twenty days is a short window. A calm month gives a low VaR right before a jump, so desks also run stressed and longer windows.",
        Health(f"Worst day {-worst / var_usd:.2f}x VaR", "watch" if -worst > var_usd else "good"),
        ["Log returns make daily moves additive over time.", "Normal VaR understates fat tails, which FX has around interventions and central bank meetings."])
    return _done("Real FX: USD/JPY volatility and value at risk",
                 f"Official Federal Reserve H.10 USD/JPY rates for the 21 business days to {_d(days[-1])}. Measure realised volatility from daily log "
                 "returns, turn it into a one-day 99% VaR on a 100m position, and test it against the worst day that actually happened. "
                 "The position size was chosen for the exercise; every rate is official.",
                 b, "Volatility first, then limits", "A desk's VaR limit comes from how much its positions move on a normal day. Realised volatility from recent "
                 "daily returns is the simplest estimate, and comparing it with the worst actual day is the first back-test any risk manager runs.",
                 [("Log return", "r_t = ln(S_t / S_(t-1))"), ("Sample variance", "s^2 = Sum (r - mean)^2 / (n - 1)"),
                  ("Annualised volatility", "sigma_ann = sigma_daily x sqrt(252)"), ("Parametric VaR", "VaR = z x sigma x notional")],
                 interp, [330] + [74] * n, meta)


# ---------- Commodities (U.S. EIA) ----------

GAL = 42.0


def p_crack(_: Ctx) -> Built:
    meta, _cols, r = eia("eia_spot_202612")
    days = sorted(r)
    w = [r[d]["wti"] for d in days]
    g = [r[d]["gasoline_nyh"] for d in days]
    u = [r[d]["ulsd_nyh"] for d in days]
    gb, ub = [x * GAL for x in g], [x * GAL for x in u]
    crack = [(2 * a + c) / 3 - wt for a, c, wt in zip(gb, ub, w, strict=True)]
    n = len(days)
    last = COLS[n]
    vol = 300_000.0
    hedge = (crack[0] - crack[-1]) * vol
    labels = [_d(d, "%-d %b") for d in days]
    b = SheetBuilder(n + 1)
    b.header("EIA daily spot prices (official)", labels)
    b.given("w", "WTI Cushing ($/bbl)", w, "num", sources=[_src(meta, "WTI Cushing spot", d) for d in days])
    b.given("g", "NY Harbor conventional gasoline ($/gal)", g, "num", sources=[_src(meta, "NY Harbor gasoline spot", d) for d in days])
    b.given("u", "NY Harbor ULSD ($/gal)", u, "num", sources=[_src(meta, "NY Harbor ULSD spot", d) for d in days])
    b.blank()
    b.header("Refining margin, per barrel of crude", labels)
    b.target("gb", "Gasoline ($/bbl)", gb, "num", "A barrel holds 42 gallons", "={g}*42", abs_tol=0.005)
    b.target("ub", "ULSD ($/bbl)", ub, "num", "Same conversion", "={u}*42", abs_tol=0.005)
    b.target("cr", "3:2:1 crack spread ($/bbl)", crack, "num", "Three barrels of crude make two of gasoline and one of diesel",
             "=(2*{gb}+{ub})/3-{w}", bold=True, abs_tol=0.005)
    b.blank()
    b.header("The refiner's hedge", ["Value"])
    b.given("vol", "Crude the refiner runs this month (barrels)", vol, "num", source="Refinery size chosen for the exercise")
    b.target("avg", "Average crack over the month ($/bbl)", sum(crack) / n, "num", "Mean of the daily cracks", f"=AVERAGE({{cr:B}}:{{cr:{last}}})", abs_tol=0.005)
    b.target("hi", "Highest crack ($/bbl)", max(crack), "num", "Largest daily value", f"=MAX({{cr:B}}:{{cr:{last}}})", abs_tol=0.005)
    b.target("lo", "Lowest crack ($/bbl)", min(crack), "num", "Smallest daily value", f"=MIN({{cr:B}}:{{cr:{last}}})", abs_tol=0.005)
    b.target("hp", f"Gain from selling the crack on {labels[0]} and buying it back on {labels[-1]} (USD)", hedge, "num",
             "A short crack makes money when the margin narrows", f"=({{cr:B}}-{{cr:{last}}})*{{vol}}", bold=True, abs_tol=50)
    b.resolve()
    interp = Interpretation(
        f"The NY Harbor 3:2:1 crack against WTI went from {crack[0]:.2f} to {crack[-1]:.2f} dollars a barrel between {_d(days[0])} and {_d(days[-1])}, "
        f"ranging {min(crack):.2f} to {max(crack):.2f}. A refiner that sold the crack on {_d(days[0])} for 300,000 barrels gained {hedge:,.0f} dollars "
        "on the hedge, offsetting the margin it lost on physical product.",
        "Refiners and their banks hedge margins with the 3:2:1 crack; oil desks trade it as a single spread.",
        "When the crack is high, a refiner sells it to lock in margin; a trader who thinks margins will fall does the same.",
        Health(f"Crack {crack[-1] - crack[0]:+.2f} $/bbl", "info"),
        ["Spot prices stand in for futures here, so this is the cash-market margin.", "Diesel drives most of the move: watch the ULSD row."])
    return _done("Real oil: the 3:2:1 crack spread and a refiner's hedge",
                 f"Official EIA spot prices, every business day from {_d(days[0])} to {_d(days[-1])}. Convert products to dollars a barrel, build the "
                 "NY Harbor 3:2:1 crack against WTI each day, and value a refiner's hedge. Spot prices stand in for futures, and the refinery size "
                 "was chosen for the exercise; every price is official.",
                 b, "The crack spread is a refinery's gross margin", "A typical U.S. refinery turns three barrels of crude into about two of gasoline and one "
                 "of distillate. Products are quoted per gallon and crude per barrel, so products are multiplied by 42 first. This follows the method EIA and CME "
                 "Group publish for the 3:2:1 crack.",
                 [("Barrel conversion", "$/bbl = $/gal x 42"), ("3:2:1 crack", "(2 x gasoline + 1 x diesel) / 3 - crude"),
                  ("Short crack P&L", "(crack_entry - crack_exit) x barrels")],
                 interp, [340] + [72] * n, meta)


def p_oil_curve(_: Ctx) -> Built:
    meta, _cols, r = eia("eia_futures_202403")
    a, z = "2024-03-01", "2024-04-05"
    ca, cz = [r[a][f"cl{i}"] for i in range(1, 5)], [r[z][f"cl{i}"] for i in range(1, 5)]
    store, fin = 0.40, 0.053
    def roll(c):  # annualised, one month between contracts
        return (c[0] / c[1] - 1) * 12
    carry = [store + c[0] * fin / 12 for c in (ca, cz)]
    edge = [c[1] - c[0] - k for c, k in zip((ca, cz), carry, strict=True)]
    b = SheetBuilder(3)
    b.header("NYMEX WTI futures settlements via EIA (official, $/bbl)", [_d(a), _d(z)])
    for i in range(1, 5):
        b.given(f"c{i}", f"Contract {i} (month {i} out)", [ca[i - 1], cz[i - 1]], "num",
                sources=[_src(meta, f"WTI futures contract {i}", a), _src(meta, f"WTI futures contract {i}", z)])
    b.blank()
    b.header("Curve shape", [_d(a), _d(z)])
    b.target("s12", "Front spread, contract 1 less contract 2", [ca[0] - ca[1], cz[0] - cz[1]], "num", "Positive means backwardation", "={c1}-{c2}", abs_tol=0.005)
    b.target("s14", "Contract 1 less contract 4", [ca[0] - ca[3], cz[0] - cz[3]], "num", "Same, three months out", "={c1}-{c4}", abs_tol=0.005)
    b.target("ry", "Annualised roll yield, front to second", [roll(ca), roll(cz)], "pct", "What a long investor earns rolling from 1 into 2, per year",
             "=({c1}/{c2}-1)*12")
    b.blank()
    b.header("Would storing oil for a month pay? (cash and carry)", [_d(a), _d(z)])
    b.given("st", "Storage cost ($/bbl per month)", [store, store], "num", source="Assumption chosen for the exercise")
    b.given("fi", "Financing rate (annual)", [fin, fin], "pct", source="Assumption chosen for the exercise")
    b.target("k", "Cost to carry one barrel for a month ($/bbl)", carry, "num", "Storage plus a month of interest on the barrel", "={st}+{c1}*{fi}/12", abs_tol=0.005)
    b.target("e", "Contract 2 less contract 1, less carry ($/bbl)", edge, "num", "Positive means buy now, store, and sell forward", "={c2}-{c1}-{k}",
             bold=True, abs_tol=0.005)
    b.resolve()
    interp = Interpretation(
        f"WTI was backwardated on both dates: contract 1 sat {ca[0] - ca[1]:.2f} and then {cz[0] - cz[1]:.2f} dollars above contract 2, so a long investor "
        f"earned roll yield of about {roll(cz):.1%} a year by early April 2024. Cash and carry lost {-edge[1]:.2f} dollars a barrel, so nobody stores oil to sell forward.",
        "Commodity desks read the curve's shape for physical tightness, and index investors care because their returns include roll yield.",
        "Backwardation signals a tight prompt market and pays long holders to roll; deep contango pays storage and costs index investors.",
        Health("Backwardation" if cz[0] > cz[1] else "Contango", "info"),
        ["EIA stopped publishing these futures series after 5 Apr 2024, so this curve is the latest official one.", "Storage and financing are assumptions; change them and recheck the trade."])
    return _done("Real oil: read the WTI futures curve",
                 f"Official NYMEX WTI futures settlements for contracts 1 to 4, as republished by EIA, on {_d(a)} and {_d(z)}. Measure the curve's shape and roll "
                 "yield, then test whether storing oil and selling it forward pays. EIA stopped publishing this series after 5 Apr 2024, so this is the latest official "
                 "curve. Storage and financing costs were chosen for the exercise.",
                 b, "Backwardation and contango", "When prompt oil is scarce, the nearest contract trades above later ones (backwardation). When oil is plentiful, later "
                 "contracts trade above prompt by about the cost of storing and financing a barrel (contango). The gap between the two is the trade.",
                 [("Roll yield, annualised", "(F_1 / F_2 - 1) x 12"), ("Cost of carry", "storage + F_1 x r / 12"), ("Cash-and-carry edge", "F_2 - F_1 - carry")],
                 interp, [360, 130, 130], meta)


def p_basis(_: Ctx) -> Built:
    meta, _cols, r = eia("eia_spot_202612")
    a, z = min(r), max(r)
    bbl = 1.0  # millions
    br, wt = [r[a]["brent"], r[z]["brent"]], [r[a]["wti"], r[z]["wti"]]
    cargo = (br[1] - br[0]) * bbl * 1e6
    hedge = -(wt[1] - wt[0]) * bbl * 1e6
    b = SheetBuilder(3)
    b.header("EIA daily spot prices (official, $/bbl)", [_d(a), _d(z)])
    b.given("br", "Brent", br, "num", sources=[_src(meta, "Brent spot", a), _src(meta, "Brent spot", z)])
    b.given("wt", "WTI Cushing", wt, "num", sources=[_src(meta, "WTI spot", a), _src(meta, "WTI spot", z)])
    b.given("q", "Cargo size (million barrels)", bbl, "num", source="Cargo size chosen for the exercise")
    b.blank()
    b.header("Basis", [_d(a), _d(z)])
    b.target("bs", "Brent less WTI ($/bbl)", [br[0] - wt[0], br[1] - wt[1]], "num", "The spread between the two benchmarks", "={br}-{wt}", abs_tol=0.005)
    b.blank()
    b.header("A Brent-priced cargo hedged with WTI", ["Value"])
    b.target("cg", "Cargo P&L (USD)", cargo, "num", "You own the oil: price change on a million barrels", "=({br:C}-{br:B})*{q}*1000000", abs_tol=50)
    b.target("hg", "Hedge P&L, short WTI (USD)", hedge, "num", "You sold WTI against it", "=-({wt:C}-{wt:B})*{q}*1000000", abs_tol=50)
    b.target("nt", "Hedged P&L (USD)", cargo + hedge, "num", "Both", "={cg}+{hg}", bold=True, abs_tol=50)
    b.target("ck", "Basis change times the cargo (USD)", (br[1] - wt[1] - br[0] + wt[0]) * bbl * 1e6, "num",
             "A cross hedge leaves you holding the basis", "=({bs:C}-{bs:B})*{q}*1000000", abs_tol=50)
    b.target("ef", "Share of the cargo loss the hedge covered", hedge / -cargo if cargo else 0.0, "pct",
             "Hedge gain over cargo loss", "=-{hg}/{cg}", bold=True, abs_tol=0.002)
    b.resolve()
    interp = Interpretation(
        f"Between {_d(a)} and {_d(z)} Brent fell {br[0] - br[1]:.2f} dollars while WTI fell only {wt[0] - wt[1]:.2f}. The cargo lost {-cargo:,.0f} dollars and the WTI "
        f"hedge made {hedge:,.0f}, covering {hedge / -cargo:.0%} of it.",
        "Physical traders hedge cargoes while they are at sea; the hedge only works if the futures they use track the price the cargo is sold at.",
        "Hedge a Brent-priced cargo with Brent. A WTI hedge turns price risk into Brent-WTI basis risk, which here was most of the risk.",
        Health(f"Hedge covered {hedge / -cargo:.0%}", "bad" if hedge / -cargo < 0.5 else "good"),
        ["The hedged P&L equals the change in basis times the cargo.", f"The Brent-WTI spread went from {br[0] - wt[0]:.2f} to {br[1] - wt[1]:.2f} in three weeks."])
    return _done("Real oil: a cargo hedged with the wrong benchmark",
                 f"Official EIA spot prices on {_d(a)} and {_d(z)}. You own a million-barrel cargo priced off Brent and hedged it by selling WTI. Mark both, then find "
                 "how much of the loss the hedge actually covered and why. The cargo size was chosen for the exercise; every price is official.",
                 b, "Basis risk", "A cross hedge uses a related contract because it is cheaper or more liquid. It removes the shared part of the price move and leaves "
                 "the difference between the two prices, the basis. Spot prices stand in for futures here.",
                 [("Cargo P&L", "(P_exit - P_entry) x barrels"), ("Short hedge P&L", "-(F_exit - F_entry) x barrels"),
                  ("Hedged P&L", "change in basis x barrels")],
                 interp, [330, 130, 130], meta)


# ---------- Equities (FICTIONAL: no free official intraday data) ----------

FIC = "Fictional scenario"


def p_tca(_: Ctx) -> Built:
    arrival, side_q = 50.00, 400_000
    mkt_v = [520_000, 380_000, 300_000, 260_000, 280_000, 340_000, 450_000, 700_000]
    mkt_p = [50.06, 50.12, 50.18, 50.15, 50.22, 50.30, 50.26, 50.35]
    fill_q = [60_000, 45_000, 40_000, 35_000, 40_000, 50_000, 55_000, 75_000]
    fill_p = [50.09, 50.15, 50.20, 50.17, 50.25, 50.33, 50.28, 50.38]
    n = len(mkt_v)
    notional = [q * p for q, p in zip(fill_q, fill_p, strict=True)]
    avg = sum(notional) / sum(fill_q)
    vwap = sum(v * p for v, p in zip(mkt_v, mkt_p, strict=True)) / sum(mkt_v)
    part = [q / v for q, v in zip(fill_q, mkt_v, strict=True)]
    filled = sum(fill_q)
    close = 50.40
    is_exec = (avg - arrival) / arrival * 1e4
    opp = (side_q - filled) * (close - arrival)
    is_total = ((avg - arrival) * filled + opp) / (arrival * side_q) * 1e4
    last = COLS[n]
    lab = ["09:30", "10:15", "11:00", "11:45", "12:30", "13:15", "14:00", "14:45"]
    b = SheetBuilder(n + 1)
    b.header("FICTIONAL. Buy order: 400,000 shares, arrival price 50.00", lab)
    b.given("mv", "Market volume in the interval", [float(x) for x in mkt_v], "num", source=FIC)
    b.given("mp", "Market VWAP in the interval", mkt_p, "num", source=FIC)
    b.given("fq", "Your fills (shares)", [float(x) for x in fill_q], "num", source=FIC)
    b.given("fp", "Your average fill price", fill_p, "num", source=FIC)
    b.blank()
    b.header("Blotter", lab)
    b.target("nt", "Notional filled (USD)", notional, "num", "Shares times price", "={fq}*{fp}", abs_tol=1)
    b.target("mn", "Market notional (USD)", [v * p for v, p in zip(mkt_v, mkt_p, strict=True)], "num", "Same for the market", "={mv}*{mp}", abs_tol=1)
    b.target("pr", "Participation rate", part, "pct", "Your share of the volume", "={fq}/{mv}")
    b.blank()
    b.header("Transaction cost analysis", ["Value"])
    b.given("ar", "Arrival price", arrival, "num", source=FIC)
    b.given("oq", "Order size (shares)", float(side_q), "num", source=FIC)
    b.given("cl", "Closing price", close, "num", source=FIC)
    b.target("ap", "Your average price", avg, "num", "Total notional over total shares", f"=SUM({{nt:B}}:{{nt:{last}}})/SUM({{fq:B}}:{{fq:{last}}})", abs_tol=0.0005)
    b.target("vw", "Market VWAP over the order", vwap, "num", "Same for the market", f"=SUM({{mn:B}}:{{mn:{last}}})/SUM({{mv:B}}:{{mv:{last}}})", abs_tol=0.0005)
    b.target("sv", "Slippage against VWAP (bp, positive is worse)", (avg - vwap) / vwap * 1e4, "num", "A buyer wants to pay less than VWAP",
             "=({ap}-{vw})/{vw}*10000", abs_tol=0.05)
    b.target("op", "Overall participation rate", filled / sum(mkt_v), "pct", "All your shares over all market shares",
             f"=SUM({{fq:B}}:{{fq:{last}}})/SUM({{mv:B}}:{{mv:{last}}})")
    b.target("ie", "Shortfall on filled shares against arrival (bp)", is_exec, "num", "How far the price ran while you bought", "=({ap}-{ar})/{ar}*10000", abs_tol=0.05)
    b.target("oc", "Opportunity cost of unfilled shares (USD)", opp, "num", "Shares you never bought, valued at the close",
             f"=({{oq}}-SUM({{fq:B}}:{{fq:{last}}}))*({{cl}}-{{ar}})", abs_tol=1)
    b.target("is", "Implementation shortfall, whole order (bp)", is_total, "num", "Execution cost plus opportunity cost, over the order's paper value",
             f"=(({{ap}}-{{ar}})*SUM({{fq:B}}:{{fq:{last}}})+{{oc}})/({{ar}}*{{oq}})*10000", bold=True, abs_tol=0.05)
    b.resolve()
    interp = Interpretation(
        f"You paid {avg:.4f}, {(avg - vwap) / vwap * 1e4:.1f} bp worse than VWAP, at {filled / sum(mkt_v):.1%} participation. Against the 50.00 arrival price "
        f"the whole order cost {is_total:.1f} bp, including the shares you never bought.",
        "Execution traders and their clients review every large order this way; this is transaction cost analysis (TCA).",
        "Beating VWAP is not enough when the price runs away: on a rising stock, trading faster early would have cut shortfall.",
        Health(f"Shortfall {is_total:.0f} bp", "watch"),
        ["VWAP measures how you traded against the day; arrival price measures what the decision cost.", "Unfilled shares are a cost too."])
    return _done("Execution: VWAP slippage and implementation shortfall",
                 "FICTIONAL. A client asked you to buy 400,000 shares. Build the blotter, measure your price against the market's VWAP and the arrival price, "
                 "and count what the unfilled shares cost.",
                 b, "Two benchmarks, two questions", "VWAP asks whether you traded well against the day's volume. Implementation shortfall asks what the whole decision "
                 "cost against the price when the order arrived, including any shares left unbought. Equity desks report both.",
                 [("VWAP", "Sum (price x volume) / Sum volume"), ("Slippage", "(average price - benchmark) / benchmark"),
                  ("Implementation shortfall", "((P_avg - P_arr) x filled + (P_close - P_arr) x unfilled) / (P_arr x order)")],
                 interp, [340] + [80] * n)


def p_beta_hedge(_: Ctx) -> Built:
    port, beta, fut, mult = 120.0, 1.15, 5800.0, 50.0
    n_c = port * 1e6 * beta / (fut * mult)
    r_idx, r_port = -0.030, -0.041
    pnl_port = port * 1e6 * r_port
    fut_exit = fut * (1 + r_idx)
    pnl_hedge = round(n_c) * (fut - fut_exit) * mult
    alpha = r_port - beta * r_idx
    b = SheetBuilder(2)
    b.header("FICTIONAL. Portfolio and index future", ["Value"])
    b.given("pv", "Portfolio value (USD millions)", port, "num", source=FIC)
    b.given("be", "Portfolio beta to the index", beta, "num", source=FIC)
    b.given("fp", "Index future price (points)", fut, "num", source=FIC)
    b.given("mu", "Contract multiplier (USD per point)", mult, "num", source=FIC)
    b.given("ri", "Index return over the week", r_idx, "pct", source=FIC)
    b.given("rp", "Portfolio return over the week", r_port, "pct", source=FIC)
    b.blank()
    b.header("Hedge", ["Value"])
    b.target("cv", "Value of one contract (USD)", fut * mult, "num", "Price times multiplier", "={fp}*{mu}", abs_tol=1)
    b.target("nc", "Contracts to sell for zero beta", n_c, "num", "Beta-weighted portfolio over one contract", "={pv}*1000000*{be}/{cv}", abs_tol=0.05)
    b.target("nr", "Contracts sold (whole contracts)", float(round(n_c)), "num", "You can only trade whole contracts", "=ROUND({nc},0)", abs_tol=0.01)
    b.blank()
    b.header("A week later", ["Value"])
    b.target("pp", "Portfolio P&L (USD)", pnl_port, "num", "Return on the portfolio", "={pv}*1000000*{rp}", abs_tol=1)
    b.target("hp", "Futures P&L (USD)", pnl_hedge, "num", "You are short, so a falling index pays you", "={nr}*{fp}*-{ri}*{mu}", abs_tol=1)
    b.target("tp", "Hedged P&L (USD)", pnl_port + pnl_hedge, "num", "Both", "={pp}+{hp}", bold=True, abs_tol=1)
    b.target("al", "Return not explained by the market (alpha)", alpha, "pct", "Portfolio return less beta times the index", "={rp}-{be}*{ri}", bold=True)
    b.resolve()
    interp = Interpretation(
        f"Selling {round(n_c)} contracts took the market out: the portfolio lost {-pnl_port:,.0f} dollars, the hedge made {pnl_hedge:,.0f}, and the "
        f"remaining {pnl_port + pnl_hedge:,.0f} is stock picking ({alpha:+.2%}).",
        "Equity desks and portfolio managers use index futures to remove market risk and keep stock-specific risk.",
        "A beta hedge isolates alpha. Here the stocks underperformed even after the market move, which is the manager's problem, not the market's.",
        Health(f"Alpha {alpha:+.2%}", "bad" if alpha < 0 else "good"),
        ["Rounding to whole contracts leaves a little beta.", "Beta is estimated from history and drifts."])
    return _done("Hedge a stock portfolio with index futures",
                 "FICTIONAL. Remove market risk from a 120m portfolio with index futures, then split a bad week into market and stock-specific parts.",
                 b, "Beta-weighted hedging", "A portfolio with beta 1.15 moves about 1.15 times the index. Selling futures worth beta times the portfolio removes that, "
                 "leaving the return that comes from which stocks you own.",
                 [("Contracts", "N = V x beta / (F x multiplier)"), ("Alpha", "r_p - beta x r_index")],
                 interp, [340, 120])


def p_pairs(_: Ctx) -> Built:
    a = [41.20, 41.55, 41.10, 40.80, 41.35, 41.90, 42.10, 41.75, 42.40, 42.95, 43.30, 43.85]
    bq = [20.40, 20.62, 20.35, 20.25, 20.50, 20.70, 20.78, 20.66, 20.80, 20.85, 20.90, 20.95]
    n = len(a)
    ratio = [x / y for x, y in zip(a, bq, strict=True)]
    mean = sum(ratio) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in ratio) / (n - 1))
    zs = (ratio[-1] - mean) / sd
    last = COLS[n]
    lab = [f"Day {i + 1}" for i in range(n)]
    sh_a = 10_000.0
    sh_b = sh_a * ratio[-1]
    b = SheetBuilder(n + 1)
    b.header("FICTIONAL. Two stocks in the same industry, daily closes", lab)
    b.given("a", "Stock A", a, "num", source=FIC)
    b.given("b", "Stock B", bq, "num", source=FIC)
    b.blank()
    b.header("Spread", lab)
    b.target("r", "Price ratio A / B", ratio, "num", "How many B shares one A share buys", "={a}/{b}", abs_tol=0.0005)
    b.target("dv", "Squared deviation from the mean ratio", [(x - mean) ** 2 for x in ratio], "num", "Distance from the average, squared",
             f"=({{r}}-AVERAGE({{r:B}}:{{r:{last}}}))^2", abs_tol=1e-7)
    b.blank()
    b.header("Signal", ["Value"])
    b.target("m", "Mean ratio", mean, "num", "Average", f"=AVERAGE({{r:B}}:{{r:{last}}})", abs_tol=0.0005)
    b.target("sd", "Standard deviation of the ratio", sd, "num", "Sample standard deviation, n - 1", f"=SQRT(SUM({{dv:B}}:{{dv:{last}}})/({n}-1))", abs_tol=0.0005)
    b.target("z", "Z-score today", zs, "num", "How many standard deviations from normal", f"=({{r:{last}}}-{{m}})/{{sd}}", bold=True, abs_tol=0.01)
    b.given("sa", "Shares of A to sell if you trade", sh_a, "num", source=FIC)
    b.target("sb", "Shares of B to buy for equal dollars", sh_b, "num", "Match the dollar value of the A leg", f"={{sa}}*{{a:{last}}}/{{b:{last}}}", abs_tol=1)
    b.resolve()
    interp = Interpretation(
        f"The ratio is {ratio[-1]:.3f} against a {n}-day mean of {mean:.3f}, a z-score of {zs:.2f}. A rule that trades at 2 says sell A and buy B.",
        "Statistical arbitrage desks rank pairs by z-score, then check that the relationship is stable before trading.",
        "A high z-score is a reason to look, not to trade. A takeover, an earnings surprise or a new product can break the pair for good.",
        Health(f"z = {zs:.2f}", "watch" if abs(zs) > 2 else "info"),
        ["Twelve days is too short for a real signal; desks test the pair over years.", "Set a stop at a wider z-score in case the pair keeps diverging."])
    return _done("Pairs trading: is the spread stretched?",
                 "FICTIONAL. Two stocks in the same industry usually move together. Measure how far their price ratio has stretched, and size the trade if you take it.",
                 b, "Mean reversion between related stocks", "If two companies share the same drivers, the ratio of their prices tends to drift back to its average. "
                 "The z-score says how unusual today is in standard deviations.",
                 [("Ratio", "R_t = A_t / B_t"), ("Z-score", "z = (R_today - mean) / sd"), ("Dollar-neutral hedge", "shares_B = shares_A x A / B")],
                 interp, [320] + [72] * n)


MARKETS = [
    ("fx-cross-dec26", "Real FX: rebuild the crosses and find who moved", "FX", "Cross rates", p_fx_cross),
    ("fx-var-dec26", "Real FX: USD/JPY volatility and value at risk", "FX", "Volatility and VaR", p_fx_var),
    ("oil-crack-dec26", "Real oil: the 3:2:1 crack spread and a refiner's hedge", "Commodities", "Spread margin", p_crack),
    ("oil-curve-2024", "Real oil: read the WTI futures curve", "Commodities", "Term structure", p_oil_curve),
    ("oil-basis-dec26", "Real oil: a cargo hedged with the wrong benchmark", "Commodities", "Basis risk", p_basis),
]
EQUITY = [
    ("eq-tca", "Execution: VWAP slippage and implementation shortfall", "Equities", "Transaction cost analysis", p_tca),
    ("eq-beta-hedge", "Hedge a stock portfolio with index futures", "Equities", "Beta hedge", p_beta_hedge),
    ("eq-pairs", "Pairs trading: is the spread stretched?", "Equities", "Mean reversion", p_pairs),
]
