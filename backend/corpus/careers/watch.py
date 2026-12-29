"""Market watch: what each career should follow, why, and how to digest it fast.

The playbook is editorial guidance. Event dates are never stored here: each item links the official
calendar instead. Live headlines come from career_news and are tagged by keyword in code.
"""

import re

FOMC = {"name": "Federal Reserve FOMC calendar", "url": "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"}
BLS = {"name": "BLS release schedule (CPI, payrolls)", "url": "https://www.bls.gov/schedule/news_release/"}
UST = {"name": "Treasury auction schedule", "url": "https://www.treasurydirect.gov/auctions/upcoming/"}
BOJ = {"name": "Bank of Japan monetary policy meetings", "url": "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm"}
ECB = {"name": "ECB monetary policy meetings", "url": "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"}
EIA = {"name": "EIA Weekly Petroleum Status Report", "url": "https://www.eia.gov/petroleum/supply/weekly/"}
OPEC = {"name": "OPEC press releases", "url": "https://www.opec.org/opec_web/en/press_room/28.htm"}
SEC = {"name": "SEC EDGAR filings", "url": "https://www.sec.gov/edgar/search/"}
HY = {"name": "FRED: ICE BofA US high yield spread", "url": "https://fred.stlouisfed.org/series/BAMLH0A0HYM2"}
IG = {"name": "FRED: ICE BofA US corporate (investment grade) spread", "url": "https://fred.stlouisfed.org/series/BAMLC0A0CM"}
BEA = {"name": "BEA release schedule (GDP, PCE)", "url": "https://www.bea.gov/news/schedule"}
SLOOS = {"name": "Fed Senior Loan Officer Survey", "url": "https://www.federalreserve.gov/data/sloos.htm"}
CURVE = {"name": "Treasury daily yield curve", "url": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve"}
COURTS = {"name": "U.S. Courts: bankruptcy", "url": "https://www.uscourts.gov/services-forms/bankruptcy"}
POWER = {"name": "EIA Electric Power Monthly", "url": "https://www.eia.gov/electricity/monthly/"}
VIX = {"name": "Cboe VIX", "url": "https://www.cboe.com/tradable_products/vix/"}
STRESS = {"name": "Fed stress tests", "url": "https://www.federalreserve.gov/supervisionreg/stress-tests-capital-planning.htm"}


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
           "Auction tail (bp)", UST, ["auction", "bid-to-cover", "bond sale", "treasury yields", "10-year yield"]),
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


# Non-trading careers: the events that change a model, a credit view or a deal.
_EARN = ["earnings", "guidance", "results", "revenue", "profit", "outlook"]
_DEAL = ["acquire", "acquisition", "merger", "deal", "buyout", "takeover", "bid"]
_RATE = ["fed", "fomc", "rate cut", "rate hike", "yields", "treasury"]
PLAYBOOK.update({
    "credit-analyst": [
        _w("Earnings and 10-Q leverage", "Leverage and coverage drive the rating and the spread.",
           ["Recompute net debt / EBITDA from the filing.", "Interest cover = EBITDA / interest.", "Compare with covenant levels."], "Change in net debt / EBITDA (x)", SEC, _EARN + ["debt", "downgrade", "upgrade"]),
        _w("Credit spreads", "The market's price of default risk for the whole asset class.",
           ["Read the IG and HY spread level.", "Change in the week, in bp.", "Is your name moving with or against the index?"], "Change in spread (bp)", IG, ["spread", "bond", "credit", "default"]),
        _w("Lending standards", "Tighter bank lending raises refinancing risk.", ["Net share of banks tightening.", "Which loan type?", "Flag issuers with maturities inside 18 months."], "Net % of banks tightening", SLOOS, ["lending", "loan", "bank"]),
    ],
    "ib-analyst": [
        _w("Announced deals", "Precedent transactions set the multiples your comps are judged on.", ["Price, premium and EV / EBITDA paid.", "Cash or stock.", "Add it to the precedents table."], "Premium to undisturbed price (%)", SEC, _DEAL),
        _w("Earnings in your coverage", "Changes the numbers in every comps sheet.", ["Update LTM revenue and EBITDA.", "Note guidance changes.", "Re-run the trading multiples."], "Change in EV / EBITDA (x)", SEC, _EARN),
        _w("Financing conditions", "Rates and spreads decide what a buyer can pay.", ["Read HY spreads.", "Check the 10-year yield.", "Re-test the LBO floor."], "Change in HY spread (bp)", HY, _RATE + ["spread", "financing"]),
    ],
    "equity-research": [
        _w("Earnings and guidance", "The core input to every estimate and rating.", ["Beat or miss on revenue, margin and EPS.", "What changed in guidance and why.", "Update the model before the call ends."], "Change in next-year EPS estimate (%)", SEC, _EARN),
        _w("Macro data", "Demand-sensitive sectors re-rate on GDP and consumption.", ["Real GDP and PCE versus consensus.", "Which segments are exposed?", "Adjust volume assumptions."], "Change in segment volume growth (pp)", BEA, ["gdp", "consumer", "spending", "retail"]),
        _w("Rates and the discount rate", "Long-duration equities move with real yields.", ["10-year yield change.", "Re-run the DCF at the new rate.", "Check the target price sensitivity."], "Change in DCF value per share (%)", CURVE, _RATE),
    ],
    "private-equity": [
        _w("Leveraged finance markets", "Debt capacity sets the entry price.", ["HY spread level and change.", "Leverage multiples in new deals.", "Re-size debt in the LBO."], "Change in supportable debt / EBITDA (x)", HY, ["leveraged", "loan", "high yield", "spread", "private credit"]),
        _w("Portfolio company results", "EBITDA growth and cash conversion decide the exit.", ["EBITDA against plan.", "Cash conversion = FCF / EBITDA.", "Covenant headroom."], "Covenant headroom (%)", SEC, _EARN),
        _w("Exit window", "IPO and strategic buyer appetite set exit multiples.", ["Recent sponsor exits and multiples.", "Public comps' trading level.", "Hold or sell?"], "Exit EV / EBITDA (x)", SEC, _DEAL + ["ipo", "listing"]),
    ],
    "corp-dev-fpa": [
        _w("Own and peer earnings", "Peers' results reset the budget's assumptions.", ["Peer growth and margin against your plan.", "Price and volume split.", "Flag variances above 5%."], "Variance to budget (%)", SEC, _EARN),
        _w("Inflation and costs", "Input costs drive margin forecasts.", ["CPI and PPI against plan.", "Which cost lines are exposed?", "Re-forecast gross margin."], "Change in gross margin forecast (pp)", BLS, ["cpi", "inflation", "costs", "prices", "wages"]),
        _w("Competitor deals", "M&A in the sector changes the strategic plan.", ["Who bought what and why.", "Price paid as EV / EBITDA.", "Threat or target?"], "EV / EBITDA paid (x)", SEC, _DEAL),
    ],
    "project-finance": [
        _w("Power prices and demand", "Revenue in merchant projects follows power prices.", ["Wholesale price trend by region.", "Generation mix shifts.", "Re-run the revenue case."], "Change in DSCR (x)", POWER, ["power", "electricity", "grid", "renewable", "solar", "wind"]),
        _w("Long rates", "Project debt is long dated and priced off swaps.", ["10 and 30-year yield change.", "All-in cost of debt.", "Debt sizing at the target DSCR."], "Change in debt capacity (%)", CURVE, _RATE),
        _w("Policy and tax credits", "Credits and tariffs change project economics.", ["What changed and from when.", "Which projects qualify.", "Re-run equity IRR."], "Change in equity IRR (pp)", SEC, ["tax credit", "policy", "tariff", "subsidy", "energy"]),
    ],
    "valuation-advisory": [
        _w("Discount rate inputs", "Risk-free rate and spreads move every fair value.", ["Treasury yield on the valuation date.", "Credit spread for the rating.", "Re-compute WACC."], "Change in WACC (pp)", CURVE, _RATE),
        _w("Comparable companies", "Market multiples feed the market approach.", ["Update peer EV / EBITDA.", "Apply size and control adjustments.", "Reconcile with the DCF."], "Change in peer median multiple (x)", SEC, _EARN),
        _w("Transactions", "Precedents support control premiums.", ["Deal multiple and premium.", "Similarity to the subject.", "Weight in the conclusion."], "Control premium (%)", SEC, _DEAL),
    ],
    "lev-fin": [
        _w("High yield spreads", "Sets the coupon on new bonds and loans.", ["Spread level and weekly change.", "New-issue concessions.", "Re-price the pipeline."], "Change in HY spread (bp)", HY, ["high yield", "junk", "spread", "bond", "loan"]),
        _w("Issuer earnings", "Leverage and cover at the issuer decide terms.", ["Net debt / EBITDA.", "Interest cover.", "Covenant capacity."], "Net debt / EBITDA (x)", SEC, _EARN + ["refinanc"]),
        _w("Policy rates", "Floating-rate loan coupons move with SOFR.", ["Fed decision against futures.", "New all-in coupon.", "Interest cover at the new rate."], "Change in interest cover (x)", FOMC, _RATE),
    ],
    "restructuring": [
        _w("Bankruptcy filings and distress", "Filings and distressed exchanges create mandates.", ["Who filed and which chapter.", "Size of debt and the fulcrum security.", "Recovery estimates by class."], "Recovery by class (%)", COURTS, ["bankruptcy", "chapter 11", "default", "restructur", "creditors"]),
        _w("Liquidity in weak issuers", "Cash runway tells you who is next.", ["Cash plus revolver availability.", "Monthly burn.", "Maturities inside 24 months."], "Months of runway", SEC, _EARN + ["liquidity", "going concern", "covenant"]),
        _w("HY spreads", "Wider spreads close refinancing windows.", ["Spread level.", "CCC spreads versus BB.", "Who cannot refinance?"], "Change in HY spread (bp)", HY, ["spread", "distress", "junk"]),
    ],
    "market-risk": [
        _w("Volatility", "VaR and limits move with realised and implied volatility.", ["VIX level and change.", "Re-run VaR on the new window.", "Check limit usage."], "Change in VaR (%)", VIX, ["volatility", "vix", "selloff", "rout", "slump"]),
        _w("Rates moves", "DV01 and curve risk across the book.", ["Parallel and twist moves.", "Stress the book.", "Report the top three risks."], "Stress loss on a 25bp move", CURVE, _RATE),
        _w("Stress tests and regulation", "Scenarios set capital and limits.", ["Severity of the scenarios.", "Which books are most exposed.", "Capital impact."], "Stressed loss as % of capital", STRESS, ["stress test", "capital", "regulator", "basel"]),
    ],
    "asset-management": [
        _w("Earnings in holdings", "Changes in fundamentals drive position sizing.", ["Beat or miss and guidance.", "Does the thesis still hold?", "Resize against target weight."], "Change in expected return (pp)", SEC, _EARN),
        _w("Rates and valuation", "Real yields move equity multiples and bond prices.", ["10-year yield change.", "Duration of the bond sleeve.", "Equity P/E sensitivity."], "Portfolio return from rates (%)", CURVE, _RATE),
        _w("Macro and allocation", "Growth and inflation set the asset mix.", ["GDP and inflation surprises.", "Equity / bond correlation.", "Rebalance to policy weights."], "Drift from policy weights (pp)", BEA, ["gdp", "inflation", "recession", "growth"]),
    ],
})


def tag(headlines: list[dict], cid: str) -> list[dict]:
    items = PLAYBOOK.get(cid, [])
    out = []
    for h in headlines:
        title = h.get("title", "").lower()
        t = f"{title} {h.get('summary', '')}".lower()
        # a tag matches at a word start; a title hit counts double, so headlines about the event rank first
        score = {i: sum((2 if _hit(k, title) else 1) for k in w["tags"] if _hit(k, t)) for i, w in enumerate(items)}
        hits = sorted((i for i, n in score.items() if n), key=lambda i: -score[i])
        out.append({**h, "watch": hits, "relevance": max(score.values(), default=0)})
    return sorted(out, key=lambda h: -h["relevance"])


_STEMS = {"inventor", "restructur", "refinanc"}  # deliberately cut short: match any ending


def _hit(tag: str, text: str) -> bool:
    end = "" if tag in _STEMS else r"(?:s|es)?\b"  # whole word, plural allowed: "fed" never matches "fedex"
    return re.search(r"\b" + re.escape(tag) + end, text) is not None
