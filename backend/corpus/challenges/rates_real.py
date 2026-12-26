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


REAL_RATES = [
    ("ust-flattener-dec26", "Real curve: hedge a 10-year with 2-years", "Fixed income", "Real curve hedge", p_ust_flattener),
]
