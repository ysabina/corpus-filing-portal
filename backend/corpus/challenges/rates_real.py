"""Real rates tasks built on the official U.S. Treasury par yield curve.

Inputs come only from a stored snapshot of Treasury's daily par yield curve CSV. The snapshot's URL,
fetch time and SHA-256 hash sit beside it in a JSON file, and loading fails if the hash does not match.
Every answer is computed here in Python.
"""

import csv
import hashlib
import json
from datetime import datetime
from pathlib import Path

from corpus.challenges.framework import Built, Health, Interpretation, SheetBuilder
from corpus.learning.lessons import Ctx

DATA = Path(__file__).parent / "data"
SNAP = "treasury_par_202612"
ENTRY, MARK = "12/15/2026", "12/24/2026"
FACE_10 = 10.0  # millions; the position size is the only invented input, and it is labelled so


def load(name: str = SNAP) -> tuple[dict, dict[str, dict[str, float]]]:
    meta = json.loads((DATA / f"{name}.json").read_text())
    raw = (DATA / f"{name}.csv").read_bytes()
    if hashlib.sha256(raw).hexdigest() != meta["sha256"]:
        raise ValueError(f"snapshot {name} does not match its recorded hash")
    rows = {r["Date"]: {k: float(v) for k, v in r.items() if k != "Date" and v} for r in csv.DictReader(raw.decode().splitlines())}
    return meta, rows


def par_mod_duration(y: float, years: int) -> float:
    """Modified duration of a semiannual par bond: (1 - (1 + y/2)^(-2T)) / y."""
    return (1 - (1 + y / 2) ** (-2 * years)) / y


def _long(d: str) -> str:
    return datetime.strptime(d, "%m/%d/%Y").strftime("%-d %b %Y")


def p_ust_flattener(_: Ctx) -> Built:
    meta, rows = load()
    e, m = rows[ENTRY], rows[MARK]
    y2e, y10e, y2m, y10m = e["2 Yr"] / 100, e["10 Yr"] / 100, m["2 Yr"] / 100, m["10 Yr"] / 100
    sp_e, sp_m = (y10e - y2e) * 1e4, (y10m - y2m) * 1e4
    d2, d10 = (y2m - y2e) * 1e4, (y10m - y10e) * 1e4
    md10, md2 = par_mod_duration(y10e, 10), par_mod_duration(y2e, 2)
    dv10, dv2 = 100 * md10, 100 * md2  # USD per bp per 1m face at par
    hedge = FACE_10 * dv10 / dv2
    pnl_out = -FACE_10 * dv10 * d10
    pnl_hedged = pnl_out + hedge * dv2 * d2

    def src(col: str, day: str) -> dict:
        return {"note": f"{meta['source']}, {col} par yield on {_long(day)}", "url": meta["url"], "sha256": meta["sha256"]}

    b = SheetBuilder(3)
    b.header("U.S. Treasury par yields (official)", [_long(ENTRY), _long(MARK)])
    b.given("y2", "2-year par yield", [y2e, y2m], "pct", sources=[src("2 Yr", ENTRY), src("2 Yr", MARK)])
    b.given("y10", "10-year par yield", [y10e, y10m], "pct", sources=[src("10 Yr", ENTRY), src("10 Yr", MARK)])
    b.given("face", "Your long 10-year position, face (millions, set by the desk)", FACE_10, "num", source="Position size chosen for the exercise")
    b.blank()
    b.header("Curve", [_long(ENTRY), _long(MARK)])
    b.target("sp", "2s10s spread (bp)", [sp_e, sp_m], "num", "How far above the 2-year does the 10-year sit, in basis points?",
             "=({y10}-{y2})*10000", abs_tol=0.05)
    b.blank()
    b.header("Move from entry to mark", ["Value"])
    b.target("d2", "2-year change (bp)", d2, "num", "Later yield less earlier yield", "=({y2:C}-{y2:B})*10000", abs_tol=0.05)
    b.target("d10", "10-year change (bp)", d10, "num", "Same for the 10-year", "=({y10:C}-{y10:B})*10000", abs_tol=0.05)
    b.target("dsp", "Change in 2s10s (bp)", sp_m - sp_e, "num", "Did the curve steepen or flatten?", "={sp:C}-{sp:B}", abs_tol=0.05)
    b.blank()
    b.header("Risk at entry (bonds priced at par)", ["Value"])
    b.target("md10", "10-year modified duration", md10, "num", "A par bond's duration depends only on its yield and term. Coupons are semiannual",
             "=(1-(1+{y10:B}/2)^(-20))/{y10:B}", abs_tol=0.001)
    b.target("md2", "2-year modified duration", md2, "num", "Same for the 2-year", "=(1-(1+{y2:B}/2)^(-4))/{y2:B}", abs_tol=0.001)
    b.target("dv10", "10-year DV01 per 1m face (USD)", dv10, "num", "Dollar value of one basis point on 1m at par",
             "=1000000*{md10}*0.0001", abs_tol=0.5)
    b.target("dv2", "2-year DV01 per 1m face (USD)", dv2, "num", "Same for the 2-year", "=1000000*{md2}*0.0001", abs_tol=0.5)
    b.target("h", "2-year face to sell for a DV01-neutral hedge (millions)", hedge, "num", "Match dollar risk, not face",
             "={face}*{dv10}/{dv2}", bold=True, abs_tol=0.05)
    b.blank()
    b.header("Mark to market, first-order (USD)", ["Value"])
    b.target("po", "P&L, unhedged long 10-year", pnl_out, "num", "Long bonds lose when yields rise",
             "=-{face}*{dv10}*{d10}", abs_tol=50)
    b.target("ph", "P&L, hedged position (long 10-year, short 2-year)", pnl_hedged, "num", "Add the short 2-year leg",
             "={po}+{h}*{dv2}*{d2}", bold=True, abs_tol=50)
    b.resolve()

    curve = "steepened" if sp_m > sp_e else "flattened"
    interp = Interpretation(
        f"From {_long(ENTRY)} to {_long(MARK)} the 10-year rose {d10:.0f} bp and the 2-year {d2:.0f} bp, so 2s10s {curve} "
        f"from {sp_e:.0f} to {sp_m:.0f} bp. Unhedged, the long 10-year lost about {-pnl_out:,.0f} dollars; "
        f"DV01-hedged with {hedge:.1f}m of 2-years, the loss was about {-pnl_hedged:,.0f}.",
        "Rates desks hedge outright duration with a shorter bond and are left with curve risk, which is what the hedged P&L measures.",
        "A DV01-neutral long 10s, short 2s position is a flattener: it makes money only if the spread narrows.",
        Health(f"2s10s {sp_m - sp_e:+.0f} bp", "watch" if pnl_hedged < 0 else "good"),
        ["The hedge removed almost all of the level move.", "What remains is exposure to the spread, plus convexity the first-order mark ignores."])
    return Built(
        "Real curve: hedge a 10-year with 2-years",
        f"Official U.S. Treasury par yields, {_long(ENTRY)} to {_long(MARK)}. You bought 10m face of the 10-year at par on "
        f"{_long(ENTRY)}. Size a DV01-neutral 2-year hedge, then mark both versions of the trade on {_long(MARK)} and explain "
        "what risk the hedge left behind. The position size was chosen for the exercise; every yield is official.",
        b.cells, b.targets,
        [{"title": "Why hedge with the 2-year", "text": "A long 10-year loses when yields rise. Selling enough 2-years to match its DV01 cancels the parallel part of a move, "
          "so what is left is a bet on the 2s10s spread. Treasury publishes these par yields every business day; open any yield cell to see the source."}],
        [{"name": "Par bond modified duration", "formula": "D* = (1 - (1 + y/2)^(-2T)) / y"},
         {"name": "DV01 per 1m face", "formula": "DV01 = 1,000,000 x D* x 0.0001"},
         {"name": "DV01-neutral hedge", "formula": "N_2 = N_10 x DV01_10 / DV01_2"},
         {"name": "First-order P&L", "formula": "P&L = -N x DV01 x dy (bp)"}],
        lambda _v: interp, [360, 130, 130],
        [("snapshot", f"{meta['source']} fetched {meta['fetched_at']}, sha256 {meta['sha256'][:12]}")],
    )


def bond_price(c: float, y: float, years: int) -> float:
    """Price per 100 of a semiannual bond with coupon c at yield y, on a coupon date."""
    n, r = 2 * years, y / 2
    return 100 * (c / 2) * (1 - (1 + r) ** -n) / r + 100 * (1 + r) ** -n


def _px(cpn: str, y: str, n: int) -> str:
    return f"=100*{cpn}/2*(1-(1+{y}/2)^(-{n}))/({y}/2)+100*(1+{y}/2)^(-{n})"


E2, M2 = "12/03/2026", "12/15/2026"


def p_ust_steepener(_: Ctx) -> Built:
    meta, rows = load()
    e, m = rows[E2], rows[M2]
    a, bq, c, d = e["10 Yr"] / 100, e["30 Yr"] / 100, m["10 Yr"] / 100, m["30 Yr"] / 100
    bp = 0.0001
    dv10 = (bond_price(a, a - bp, 10) - bond_price(a, a + bp, 10)) / 2 * 1e4  # USD per bp per 1m
    dv30 = (bond_price(bq, bq - bp, 30) - bond_price(bq, bq + bp, 30)) / 2 * 1e4
    hedge = FACE_10 * dv10 / dv30
    p10, p30 = bond_price(a, c, 10), bond_price(bq, d, 30)
    pl10 = FACE_10 * 1e4 * (p10 - 100)
    pl30 = -hedge * 1e4 * (p30 - 100)
    exact = pl10 + pl30
    d10, d30 = (c - a) * 1e4, (d - bq) * 1e4
    est = FACE_10 * dv10 * (d30 - d10)

    def src(col: str, day: str) -> dict:
        return {"note": f"{meta['source']}, {col} par yield on {_long(day)}", "url": meta["url"], "sha256": meta["sha256"]}

    b = SheetBuilder(3)
    b.header("U.S. Treasury par yields (official)", [_long(E2), _long(M2)])
    b.given("y10", "10-year par yield", [a, c], "pct", sources=[src("10 Yr", E2), src("10 Yr", M2)])
    b.given("y30", "30-year par yield", [bq, d], "pct", sources=[src("30 Yr", E2), src("30 Yr", M2)])
    b.given("face", "Long 10-year face (millions, set by the desk)", FACE_10, "num", source="Position size chosen for the exercise")
    b.given("bp", "One basis point", bp, "num")
    b.blank()
    b.header("Curve", [_long(E2), _long(M2)])
    b.target("sp", "10s30s spread (bp)", [(bq - a) * 1e4, (d - c) * 1e4], "num", "30-year less 10-year, in basis points",
             "=({y30}-{y10})*10000", abs_tol=0.05)
    b.blank()
    b.header(f"Size the steepener on {_long(E2)}: bump each bond 1 bp both ways", ["Value"])
    b.target("u10", "10-year price, yield down 1 bp", bond_price(a, a - bp, 10), "num", "Reprice the bond, coupon unchanged",
             _px("{y10:B}", "({y10:B}-{bp:B})", 20), abs_tol=0.0005)
    b.target("w10", "10-year price, yield up 1 bp", bond_price(a, a + bp, 10), "num", "Same, other way",
             _px("{y10:B}", "({y10:B}+{bp:B})", 20), abs_tol=0.0005)
    b.target("u30", "30-year price, yield down 1 bp", bond_price(bq, bq - bp, 30), "num", "The 30-year has 60 coupons",
             _px("{y30:B}", "({y30:B}-{bp:B})", 60), abs_tol=0.0005)
    b.target("w30", "30-year price, yield up 1 bp", bond_price(bq, bq + bp, 30), "num", "Same, other way",
             _px("{y30:B}", "({y30:B}+{bp:B})", 60), abs_tol=0.0005)
    b.target("dv10", "10-year DV01 per 1m face (USD)", dv10, "num", "Half the price gap, scaled from 100 face to 1m",
             "=({u10}-{w10})/2*10000", abs_tol=0.5)
    b.target("dv30", "30-year DV01 per 1m face (USD)", dv30, "num", "Same for the 30-year", "=({u30}-{w30})/2*10000", abs_tol=0.5)
    b.target("h", "30-year face to sell (millions)", hedge, "num", "Match the dollar risk of the 10-year leg",
             "={face}*{dv10}/{dv30}", bold=True, abs_tol=0.02)
    b.blank()
    b.header(f"Full revaluation on {_long(M2)} (ignore accrued interest and the 12 days of roll)", ["Value"])
    b.target("p10", "10-year price at the new yield", p10, "num", "Same bond, same coupon, new yield",
             _px("{y10:B}", "{y10:C}", 20), abs_tol=0.0005)
    b.target("p30", "30-year price at the new yield", p30, "num", "Same for the 30-year", _px("{y30:B}", "{y30:C}", 60), abs_tol=0.0005)
    b.target("pl10", "P&L, long 10-year leg (USD)", pl10, "num", "Price change per 100, on your face", "={face}*10000*({p10}-100)", abs_tol=50)
    b.target("pl30", "P&L, short 30-year leg (USD)", pl30, "num", "You are short, so a price rise costs you",
             "=-{h}*10000*({p30}-100)", abs_tol=50)
    b.target("ex", "Steepener P&L, full revaluation (USD)", exact, "num", "Both legs", "={pl10}+{pl30}", bold=True, abs_tol=50)
    b.blank()
    b.header("Was DV01 enough?", ["Value"])
    b.target("est", "Steepener P&L estimated from DV01 (USD)", est, "num", "A DV01-neutral steepener earns its DV01 times the steepening",
             "={face}*{dv10}*({sp:C}-{sp:B})", abs_tol=50)
    b.target("gap", "Full revaluation less the DV01 estimate (USD)", exact - est, "num", "What did the linear estimate miss?",
             "={ex}-{est}", bold=True, abs_tol=5)
    b.resolve()

    gap = exact - est
    interp = Interpretation(
        f"From {_long(E2)} to {_long(M2)} the 10-year fell {-d10:.0f} bp and the 30-year {-d30:.0f} bp, so 10s30s steepened "
        f"from {(bq - a) * 1e4:.0f} to {(d - c) * 1e4:.0f} bp. Long 10m 10-years against {hedge:.2f}m short 30-years made about "
        f"{exact:,.0f} dollars on full revaluation; DV01 alone said {est:,.0f}.",
        "Long-end curve trades are sized in DV01, but the 30-year's convexity is large enough that desks check them by full revaluation.",
        f"The gap of {gap:,.0f} dollars is convexity: the short 30-year gains price faster than DV01 says when yields fall, so a DV01-neutral steepener is short convexity.",
        Health(f"10s30s {((d - c) - (bq - a)) * 1e4:+.0f} bp", "good" if exact > 0 else "watch"),
        ["DV01-neutral is not convexity-neutral.", "In a big rally or sell-off the short long-bond leg drags the trade below the linear estimate."])
    return Built(
        "Real curve: a 10s30s steepener in a rally",
        f"Official U.S. Treasury par yields, {_long(E2)} to {_long(M2)}. On {_long(E2)} you expect the long end to lag a rally, so you buy "
        "10m face of the 10-year at par and sell 30-years against it, DV01-neutral. Measure DV01 by bumping each bond, mark the trade by full "
        "revaluation, and find out what a DV01-only estimate misses. The position size was chosen for the exercise; every yield is official.",
        b.cells, b.targets,
        [{"title": "Why a long-bond trade needs full revaluation", "text": "A 30-year par bond has about twice the duration of a 10-year (14.7 against 7.8 on 3 Dec 2026) and about four and a half times the convexity (327 against 73). "
          "Matching DV01 cancels a small parallel move, but in a 20 bp rally the short 30-year's price rises faster than its DV01 predicts. "
          "Bumping the yield and repricing measures risk without a duration formula, which is how most risk systems do it."}],
        [{"name": "Bond price, semiannual", "formula": "P = 100 (c/2) (1 - (1 + y/2)^(-n)) / (y/2) + 100 (1 + y/2)^(-n)"},
         {"name": "Bumped DV01 per 1m", "formula": "DV01 = (P(y - 1bp) - P(y + 1bp)) / 2 x 10,000"},
         {"name": "DV01-neutral hedge", "formula": "N_30 = N_10 x DV01_10 / DV01_30"}],
        lambda _v: interp, [400, 130, 130],
        [("snapshot", f"{meta['source']} fetched {meta['fetched_at']}, sha256 {meta['sha256'][:12]}")],
    )


E3 = "12/03/2026"
STOP = -40_000.0
FACE_2 = 50.0  # millions; chosen for the exercise


def p_ust_2s5s(_: Ctx) -> Built:
    meta, rows = load()
    days = sorted((d for d in rows if d[6:] + d[:5] >= E3[6:] + E3[:5]), key=lambda d: d[6:] + d[:5])
    y2 = [rows[d]["2 Yr"] / 100 for d in days]
    y5 = [rows[d]["5 Yr"] / 100 for d in days]
    sp = [(b5 - b2) * 1e4 for b2, b5 in zip(y2, y5, strict=True)]
    dv2, dv5 = 100 * par_mod_duration(y2[0], 2), 100 * par_mod_duration(y5[0], 5)
    hedge = FACE_2 * dv2 / dv5
    pos = FACE_2 * dv2
    pnl = [pos * (x - sp[0]) for x in sp]
    flag, on = [], 0
    for v in pnl:
        on = 1 if (on or v <= STOP) else 0
        flag.append(on)
    exitrow = [flag[0] * pnl[0]] + [(flag[i] - flag[i - 1]) * pnl[i] for i in range(1, len(days))]
    exit_pnl = sum(exitrow)
    open_days = len(days) - sum(flag)
    n = len(days)
    last = "BCDEFGHIJKLMNOPQRSTUVWXYZ"[n - 1]

    def src(col: str, day: str) -> dict:
        return {"note": f"{meta['source']}, {col} par yield on {_long(day)}", "url": meta["url"], "sha256": meta["sha256"]}

    short = [datetime.strptime(d, "%m/%d/%Y").strftime("%-d %b") for d in days]
    b = SheetBuilder(n + 1)
    b.header("U.S. Treasury par yields (official)", short)
    b.given("y2", "2-year par yield", y2, "pct", sources=[src("2 Yr", d) for d in days])
    b.given("y5", "5-year par yield", y5, "pct", sources=[src("5 Yr", d) for d in days])
    b.blank()
    b.header("Desk inputs (chosen for the exercise)", ["Value"])
    b.given("face", "Long 2-year face (millions)", FACE_2, "num", source="Position size chosen for the exercise")
    b.given("stop", "Stop-loss on the trade (USD)", STOP, "num", source="Risk limit chosen for the exercise")
    b.blank()
    b.header(f"Size the steepener on {_long(E3)}", ["Value"])
    b.target("dv2", "2-year DV01 per 1m face (USD)", dv2, "num", "Par bond: duration from yield and term, semiannual coupons",
             "=100*(1-(1+{y2:B}/2)^(-4))/{y2:B}", abs_tol=0.5)
    b.target("dv5", "5-year DV01 per 1m face (USD)", dv5, "num", "Same for the 5-year", "=100*(1-(1+{y5:B}/2)^(-10))/{y5:B}", abs_tol=0.5)
    b.target("h", "5-year face to sell (millions)", hedge, "num", "Equal dollar risk on both legs", "={face}*{dv2}/{dv5}", abs_tol=0.05)
    b.target("pos", "Trade DV01: dollars per bp of steepening", pos, "num", "What one basis point of 2s5s is worth to you",
             "={face}*{dv2}", bold=True, abs_tol=1)
    b.blank()
    b.header("Daily risk report", short)
    b.target("sp", "2s5s spread (bp)", sp, "num", "5-year less 2-year", "=({y5}-{y2})*10000", abs_tol=0.05)
    b.target("pnl", "Trade P&L since entry (USD)", pnl, "num", "Trade DV01 times the steepening since entry",
             "={pos:B}*({sp}-{sp:B})", abs_tol=20)
    b.target("flag", "Stopped out? (1 once the stop is hit, and it stays 1)", [float(f) for f in flag], "num",
             "Once you are out you stay out", ["=IF({pnl}<={stop:B},1,0)"] + ["=IF(OR({flag:-1}=1,{pnl}<={stop:B}),1,0)"] * (n - 1), abs_tol=0.01)
    b.target("ex", "P&L booked on the stop-out day (USD)", exitrow, "num", "Non-zero only on the day the flag turns on",
             ["={flag}*{pnl}"] + ["=({flag}-{flag:-1})*{pnl}"] * (n - 1), abs_tol=20)
    b.blank()
    b.header("Review", ["Value"])
    b.target("dd", "Worst mark during the period (USD)", min(pnl), "num", "The lowest daily P&L", f"=MIN({{pnl:B}}:{{pnl:{last}}})", abs_tol=20)
    b.target("days", "Business days from entry to stop-out", float(open_days), "num", "Count the days you were still in",
             f"={n}-SUM({{flag:B}}:{{flag:{last}}})", abs_tol=0.01)
    b.target("xp", "Realised P&L with the stop (USD)", exit_pnl, "num", "What you booked when you got out",
             f"=SUM({{ex:B}}:{{ex:{last}}})", bold=True, abs_tol=20)
    b.target("slip", "Loss beyond the stop level (USD)", exit_pnl - STOP, "num", "Did you get out at your limit?", "={xp}-{stop}", abs_tol=20)
    b.target("hold", f"P&L if held to {_long(days[-1])} (USD)", pnl[-1], "num", "The last mark", f"={{pnl:{last}}}", bold=True, abs_tol=20)
    b.resolve()

    big = max(abs(sp[i] - sp[i - 1]) for i in range(1, n))
    stop_day = days[flag.index(1)] if 1 in flag else None
    interp = Interpretation(
        f"2s5s was {sp[0]:.0f} bp on {_long(E3)}, fell to {min(sp):.0f} bp and ended at {sp[-1]:.0f} bp. At {pos:,.0f} dollars per bp, "
        + (f"the trade gapped through its {-STOP:,.0f}-dollar stop on {_long(stop_day)}, booking {exit_pnl:,.0f}, {-(exit_pnl - STOP):,.0f} worse than the limit. " if stop_day else "the stop was never hit. ")
        + f"Held to the end it would have lost {-pnl[-1]:,.0f}.",
        "Desks run curve trades against a stop and review every exit: was the limit sized for the trade's daily range, and did the thesis change?",
        "A stop caps a loss only if prices move in small steps. Size the stop against the spread's typical daily move, or size the trade smaller.",
        Health("Stopped out" if stop_day else "Held", "watch"),
        ["Holding beat the stop here, but only in hindsight.", f"The largest one-day move in 2s5s was {big:.0f} bp, worth {big * pos:,.0f} dollars at this size, against a stop only {-STOP / pos:.1f} bp away."])
    return Built(
        "Real curve: run a 2s5s steepener against a stop",
        f"Official U.S. Treasury par yields, every business day from {_long(E3)} to {_long(days[-1])}. On {_long(E3)} you buy 50m face of the "
        "2-year and sell 5-years against it, DV01-neutral, betting 2s5s steepens. The desk sets a 40,000-dollar stop. Build the daily risk report, "
        "find when and where the stop fired, and compare that with holding. Position size and stop were chosen for the exercise; every yield is official.",
        b.cells, b.targets,
        [{"title": "Stops are checked once a day", "text": "Most curve trades are marked on closing levels. If the spread jumps past the stop between two marks, "
          "the loss booked is bigger than the limit. This task uses daily closing par yields and a first-order mark, so it shows that gap clearly."}],
        [{"name": "Par bond DV01 per 1m", "formula": "DV01 = 100 x (1 - (1 + y/2)^(-2T)) / y"},
         {"name": "DV01-neutral hedge", "formula": "N_5 = N_2 x DV01_2 / DV01_5"},
         {"name": "Curve trade P&L", "formula": "P&L_t = N_2 x DV01_2 x (spread_t - spread_0)"}],
        lambda _v: interp, [360] + [72] * n,
        [("snapshot", f"{meta['source']} fetched {meta['fetched_at']}, sha256 {meta['sha256'][:12]}")],
    )


REAL_RATES = [
    ("ust-flattener-dec26", "Real curve: hedge a 10-year with 2-years", "Fixed income", "Real curve hedge", p_ust_flattener),
    ("ust-10s30s-dec26", "Real curve: a 10s30s steepener in a rally", "Fixed income", "Full revaluation", p_ust_steepener),
    ("ust-2s5s-dec26", "Real curve: run a 2s5s steepener against a stop", "Fixed income", "Trade management", p_ust_2s5s),
]
