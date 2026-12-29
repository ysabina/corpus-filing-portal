"""Market watch: what each career should follow, why, and how to digest it fast.

The playbook is editorial guidance. Event dates are never stored here: each item links the official
calendar instead. Live headlines come from career_news and are tagged by keyword in code.
"""

FOMC = {"name": "Federal Reserve FOMC calendar", "url": "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"}
BLS = {"name": "BLS release schedule (CPI, payrolls)", "url": "https://www.bls.gov/schedule/news_release/"}
UST = {"name": "Treasury auction schedule", "url": "https://www.treasurydirect.gov/auctions/upcoming/"}
BOJ = {"name": "Bank of Japan monetary policy meetings", "url": "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm"}
ECB = {"name": "ECB monetary policy meetings", "url": "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"}
EIA = {"name": "EIA Weekly Petroleum Status Report", "url": "https://www.eia.gov/petroleum/supply/weekly/"}
OPEC = {"name": "OPEC press releases", "url": "https://www.opec.org/opec_web/en/press_room/28.htm"}
SEC = {"name": "SEC EDGAR filings", "url": "https://www.sec.gov/edgar/search/"}


def _w(event, why, digest, metric, cal, tags):
    return {"event": event, "why": why, "digest": digest, "metric": metric, "calendar": cal, "tags": tags}


PLAYBOOK: dict[str, list[dict]] = {
    "rates-trader": [
        _w("FOMC decision and statement", "Resets the front end and the path of policy rates.",
           ["Compare the decision and dot plot with what futures priced.", "Read the statement diff, not the whole text.", "Mark 2s10s and 2-year yield moves within 10 minutes."],
           "Change in 2s10s (bp) and DV01 P&L on your book", FOMC, ["fed", "fomc", "powell", "rate cut", "rate hike"]),
        _w("CPI and payrolls", "The two prints that move Treasury yields most on the day.",
           ["Know consensus before the print.", "Surprise = actual less consensus, in standard deviations.", "Watch the 2-year: it reacts first."],
           "Yield change per unit of surprise", BLS, ["cpi", "inflation", "payroll", "jobs report", "unemployment"]),
        _w("Treasury auctions", "Weak demand cheapens the tenor and steepens the curve.",
           ["Check the tail against the when-issued yield.", "Bid-to-cover against recent auctions.", "Note the indirect bidder share."],
           "Auction tail (bp)", UST, ["auction", "treasury", "bond sale", "yields"]),
    ],
    "fx-trader": [
        _w("Central bank meetings (Fed, ECB, BoJ)", "Rate differentials drive forwards and carry.",
           ["Which side of the pair surprised?", "Change in the 2-year rate differential.", "Re-mark forwards and carry."], "Change in 2-year differential (bp)",
           FOMC, ["fed", "ecb", "boj", "bank of japan", "lagarde", "ueda"]),
        _w("Intervention and official comment", "Japan's Ministry of Finance can move USD/JPY several percent in minutes.",
           ["Note the level and who spoke.", "Check VaR against a 2 to 3% gap.", "Cut size before the window if VaR is near the limit."], "Stress loss on a 3% gap",
           BOJ, ["intervention", "yen", "ministry of finance", "japan"]),
        _w("U.S. data surprises", "Moves the dollar leg of every cross at once.",
           ["Mark the dollar index move.", "Split each cross into its legs.", "Hedge the leg that moved."], "Log split of cross moves", BLS, ["dollar", "cpi", "payroll"]),
    ],
    "commodities-trader": [
        _w("EIA weekly inventories", "Crude, gasoline and distillate stocks move cracks and time spreads.",
           ["Compare each draw or build with the five-year range.", "Gasoline and distillate move the crack; crude moves the curve.", "Re-mark the 3:2:1."], "Change in 3:2:1 crack ($/bbl)",
           EIA, ["inventor", "eia", "stockpile", "crude stocks", "refiner"]),
        _w("OPEC+ decisions", "Supply changes shift the whole curve and backwardation.",
           ["Size of cut or hike against expectations.", "Compliance history.", "Watch the 1-4 spread, not just the front."], "Change in 1-4 spread ($/bbl)",
           OPEC, ["opec", "saudi", "output", "production cut"]),
        _w("Refinery outages and shipping", "Regional dislocations move basis, such as Brent-WTI.",
           ["Which region and product?", "Duration of the outage.", "Mark basis on open cargoes."], "Change in Brent-WTI ($/bbl)", EIA, ["refinery", "outage", "tanker", "shipping", "red sea"]),
    ],
    "equity-trader": [
        _w("Earnings and guidance", "Biggest single-stock volume and gap risk.",
           ["Know the date and consensus for every name in the book.", "Gap size against implied move.", "Adjust participation: volume spikes on the day."], "Gap against the options-implied move",
           SEC, ["earnings", "guidance", "results", "revenue", "profit"]),
        _w("Index rebalances and flows", "Forced buying and selling at the close.",
           ["Size of the flow against average volume.", "Plan for the closing auction.", "TCA against the close, not VWAP."], "Flow as % of average daily volume",
           SEC, ["rebalance", "index", "inclusion", "s&p 500"]),
        _w("Macro prints and volatility", "Moves beta: hedges need re-sizing.", ["VIX level and change.", "Re-check portfolio beta.", "Resize futures hedge."],
           "Hedge contracts after the move", BLS, ["vix", "volatility", "selloff", "rally", "stocks"]),
    ],
}
SIDE_LENS = {
    "sell": "Sell side: what will clients call about today, and what inventory do I need to hedge before they do?",
    "buy": "Buy side: does this change my thesis or my risk budget, and do I need to trade?",
}


def tag(headlines: list[dict], cid: str) -> list[dict]:
    items = PLAYBOOK.get(cid, [])
    out = []
    for h in headlines:
        t = f"{h.get('title', '')} {h.get('summary', '')}".lower()
        hits = [i for i, w in enumerate(items) if any(k in t for k in w["tags"])]
        out.append({**h, "watch": hits})
    return out
