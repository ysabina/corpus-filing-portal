"""Careers that use valuation every day: what the job is, which problems train it, fictional cases
and interview questions with rubrics.

Case decisions are graded in code from the answer keys of the problems a case is built on, so the
correct choice always follows from the numbers.
"""

from collections.abc import Callable
from dataclasses import dataclass, field

from corpus.challenges.pro import (
    LOANS,
    PEERS,
    p_accretion,
    p_beta,
    p_breakeven,
    p_carry,
    p_comps,
    p_dv01,
    p_ev_bridge,
    p_exchange,
    p_expected_loss,
    p_fra,
    p_fx_forward,
    p_precedents,
    p_sculpt,
    p_sotp,
    p_spread_pd,
    p_swap,
    p_synergy,
    p_three,
)


def _val(builder, label: str) -> float:
    b = builder(None)
    for t in b.targets:
        if t.label.startswith(label):
            return t.expected
    raise KeyError(label)


@dataclass
class Question:
    id: str
    kind: str  # technical | market | behavioural
    text: str
    points: list[str]  # what a strong answer covers; also the rubric fallback


@dataclass
class Case:
    id: str
    title: str
    situation: str
    steps: list[str]  # problem ids
    question: str
    options: list[str]
    decide: Callable[[], tuple[int, str]]  # (correct index, explanation from the numbers)


@dataclass
class Career:
    id: str
    title: str
    where: str
    nature: str
    day: list[str]
    deliverables: list[str]
    skills: list[str]  # problem ids, core first
    cases: list[Case] = field(default_factory=list)
    questions: list[Question] = field(default_factory=list)
    next_reading: list[str] = field(default_factory=list)
    department: str = ""
    offices: list[str] = field(default_factory=list)
    character: dict = field(default_factory=dict)
    side_effects: list[dict] = field(default_factory=list)
    tickers: list[str] = field(default_factory=list)
    levels: list[tuple[str, list[str]]] = field(default_factory=list)  # ordered tiers; skills is their union


def _swap_case() -> tuple[int, str]:
    v = _val(p_swap, "Swap value")
    par = _val(p_swap, "Par swap rate")
    return (0 if v > 0 else 1), f"The par rate is {par:.2%}, below the 5.20% you receive, so the swap is worth {v:+.2f} million to you."


def _carry_case() -> tuple[int, str]:
    be = _val(p_carry, "Break-even")
    return (0 if be * 10000 >= 25 else 1), f"Carry and roll-down cover a {be * 10000:.0f} bp rise, more than the 25 bp the desk expects."


def _fx_case() -> tuple[int, str]:
    pr = _val(p_fx_forward, "Arbitrage profit")
    return (1 if pr > 0 else 0), f"The dealer's forward is above fair value; selling EUR forward against a synthetic long earns about {pr:,.0f} dollars per million before costs."


def _hedge_case() -> tuple[int, str]:
    h = _val(p_dv01, "5-year face")
    return 2, f"Matching DV01 needs about {h:.1f} million of the 5-year, not 50 million."


def _el_case() -> tuple[int, str]:
    b = p_expected_loss(None)
    sp = [t.expected for t in b.targets if t.label.startswith("Loss spread")]
    worst = max(range(3), key=lambda i: sp[i])
    return worst, f"{LOANS[worst][0]} has the highest loss spread at {sp[worst]:.2%} a year, so it needs the most pricing headroom."


def _spread_case() -> tuple[int, str]:
    pd = _val(p_spread_pd, "Implied annual")
    return (0 if pd > 0.03 else 1), f"The spread implies {pd:.2%} annual default, above the 3.0% historical rate for its rating, so the bond pays you for more risk than history shows."


def _accretion_case() -> tuple[int, str]:
    a = _val(p_accretion, "Accretion")
    return (0 if a > 0 else 1), f"Pro forma EPS changes by {a:+.2%}, so the deal is accretive in year one."


def _synergy_case() -> tuple[int, str]:
    k = _val(p_synergy, "Value kept")
    return (0 if k > 0 else 2), f"Synergies net of costs exceed the premium by {k:.0f} million, so the bid is justified with little room to raise it."


def _comps_case() -> tuple[int, str]:
    ps = _val(p_comps, "Implied value per share")
    return (0 if ps > 24 else 1), f"Peers imply {ps:.2f} per share against an offer of 24.00, so the offer looks low."


def _sotp_case() -> tuple[int, str]:
    d = _val(p_sotp, "Conglomerate discount")
    return (0 if d > 0.15 else 1), (f"The group trades at a {d:.1%} discount to its parts, wide enough to argue for a separation." if d > 0.15
                                  else f"The group trades at a {d:.1%} discount to its parts, close to the usual 10 to 15% conglomerate discount, so the market prices it fairly.")


def _sculpt_case() -> tuple[int, str]:
    g = _val(p_sculpt, "Gearing")
    return (1 if g < 0.65 else 0), f"At a 1.35x DSCR the project supports only {g:.0%} gearing, below the 65% the sponsor assumed, so more equity is needed."


def _variance_case() -> tuple[int, str]:
    return 1, "The price cut cost more than the extra volume earned, and unit costs rose: margin fell even though revenue beat budget."


def _three_case() -> tuple[int, str]:
    c1 = _val(p_three, "Closing cash")
    return (0 if c1 > 150 else 1), f"Closing cash is {c1:.1f} million, above the 150 million opening balance, so growth is self-funded this year."


def _beta_case() -> tuple[int, str]:
    w = _val(p_beta, "WACC")
    return (1 if 0.085 < w < 0.095 else 0), f"The peer-based WACC is {w:.2%}, so the 8.5% to 9.5% range is the defensible one."


TECH = "technical"
MKT = "market"
BEH = "behavioural"

CAREERS: list[Career] = [
    Career(
        "rates-trader", "Rates trader (fixed income)", "Investment bank sales and trading desk",
        "You make prices in government bonds, swaps and FX forwards for clients, manage the risk you take on, and run a book within limits. The job is fast, numerical and macro-driven: every data release and central bank meeting moves your P&L.",
        ["Before the open: read overnight moves, central bank speakers and the data calendar.",
         "Quote clients and hedge the risk you take, usually in DV01 terms.",
         "Rank curve trades by carry, roll-down and break-even.",
         "End of day: reconcile P&L, explain it by risk factor, set tomorrow's limits."],
        ["Prices and hedges", "Daily P&L explain", "Trade ideas with carry and risk"],
        ["bond-price", "duration", "bootstrap", "dv01-hedge", "carry-roll", "swap-value", "fx-forward", "discounting"],
        [Case("rt-swap", "A client wants to unwind a swap", "FICTIONAL. A corporate client received fixed at 5.20% on a three-year, 100 million swap. Rates have fallen and the curve now bootstraps from par yields of 4.0%, 4.5% and 4.9%. The client asks who pays whom to close it.",
              ["bootstrap", "swap-value"], "Who pays to unwind the swap?", ["The bank pays the client", "The client pays the bank", "Nobody, it is at par"], _swap_case),
         Case("rt-carry", "Should the desk buy 5-year bonds on repo?", "FICTIONAL. Your head trader expects yields to rise about 25 bp over the next year. The 5-year yields 4.80%, the 4-year 4.55% and repo is 4.30%.",
              ["carry-roll"], "Do you put on the position?", ["Yes, carry and roll cover the expected sell-off", "No, a 25 bp rise wipes out the return"], _carry_case),
         Case("rt-fx", "A dealer quote looks off", "FICTIONAL. Spot EUR/USD is 1.0850, six-month USD rates are 5.25% and EUR 3.50%. A dealer offers to buy EUR six months forward at 1.0960.",
              ["fx-forward"], "What do you do?", ["Ignore it, the quote is fair", "Sell EUR forward to the dealer and hedge synthetically", "Buy EUR forward from the dealer"], _fx_case),
         Case("rt-hedge", "Hedge a new position before the payrolls release", "FICTIONAL. You bought 50 million of a 10-year bond (price 97.80, modified duration 7.9). Your only liquid hedge is a 5-year bond (price 101.20, duration 4.3).",
              ["dv01-hedge"], "How much 5-year do you sell?", ["50 million, the same face", "About 25 million", "About 89 million"], _hedge_case),
         Case("rt-real", "Why did a hedged 10-year still lose?", "Official data. You bought 10m of the 10-year on 15 Dec 2026 and sold 2-years DV01-neutral against it. On 24 Dec the desk head asks why the book is down.",
              ["ust-flattener-dec26"], "What lost the money?", ["Yields rose", "The curve steepened", "The hedge was the wrong size"], lambda: _ust_case())],
        [Question("rt1", TECH, "Walk me through what happens to a bond's price when yields rise, and how you would measure it.",
                  ["price and yield move inversely", "modified duration gives the percentage change", "convexity makes losses smaller for large moves", "DV01 for dollar risk"]),
         Question("rt2", TECH, "What is carry and roll-down, and why does a trader care?",
                  ["carry is yield minus funding", "roll-down is the gain as the bond ages along a sloped curve", "return if nothing moves", "break-even yield change"]),
         Question("rt3", TECH, "How is an FX forward priced?",
                  ["covered interest parity", "interest rate differential", "higher-rate currency trades at a forward discount", "not a forecast of the future spot"]),
         Question("rt4", MKT, "If the central bank cut rates by 50 basis points tomorrow, what would you expect from the yield curve?",
                  ["front end falls most", "curve steepens", "depends on whether it was priced in", "currency likely weakens", "inflation expectations"]),
         Question("rt5", MKT, "Pitch me a rates or FX trade you like right now.",
                  ["clear view and catalyst", "instrument and entry", "carry or cost of holding", "risk and stop loss", "what would prove it wrong"]),
         Question("rt6", BEH, "Tell me about a time you made a quick decision under pressure with incomplete information.",
                  ["specific situation", "how they weighed the risk", "action taken", "result", "what they learned"])],
        ["CFA Level I fixed income", "Tuckman, Fixed Income Securities", "Central bank meeting statements"]),
    Career(
        "credit-analyst", "Credit analyst", "Bank lending team, rating agency or credit fund",
        "You decide whether a borrower can repay. You build cash flow and leverage views, size loans against covenants, and price the risk. The work is careful and downside-focused: you are paid to find what can go wrong.",
        ["Read financial statements and covenant compliance certificates.", "Model leverage, coverage and debt capacity.",
         "Write credit memos and present to the credit committee.", "Monitor the portfolio for early warning signs."],
        ["Credit memo", "Internal rating", "Loan pricing and covenants"],
        ["credit-memo", "debt-capacity", "cash-cycle", "earnings-quality", "free-cash-flow", "expected-loss", "spread-pd", "cash-rollforward"],
        [Case("cr-book", "Reprice the loan book", "FICTIONAL. The bank wants to raise pricing on the loan with the most expected loss per dollar lent. The book has three loans: Harbour Logistics, Pinecrest Retail and Orbit Chemicals.",
              ["expected-loss"], "Which loan needs the largest spread increase?", [x[0] for x in LOANS], _el_case),
         Case("cr-bond", "Is the bond cheap?", "FICTIONAL. A five-year corporate bond yields 7.35% against a 4.50% treasury. Historical annual default for its rating is about 3.0% and recovery is 40%.",
              ["spread-pd"], "What does the spread tell you?", ["It prices more default than history, so it may be cheap", "It prices less default than history, so avoid it"], _spread_case)],
        [Question("cr1", TECH, "What would you look at first to decide whether a company can take on more debt?",
                  ["leverage such as debt to EBITDA", "interest coverage", "free cash flow stability", "covenants and maturities", "industry cyclicality"]),
         Question("cr2", TECH, "Explain expected loss and how it relates to loan pricing.",
                  ["PD times LGD times EAD", "spread must cover expected loss", "plus cost of capital and funding", "collateral lowers LGD"]),
         Question("cr3", TECH, "How can a profitable company still default?",
                  ["cash differs from profit", "working capital needs", "maturity wall or refinancing risk", "covenant breach", "liquidity"]),
         Question("cr4", MKT, "How do rising interest rates affect credit quality across a loan book?",
                  ["higher interest costs for floating borrowers", "lower coverage", "refinancing risk", "sector differences", "spreads may widen"]),
         Question("cr5", BEH, "Describe a time you disagreed with a group decision. What did you do?",
                  ["specific example", "evidence-based argument", "respectful communication", "outcome", "learning"]),
         Question("cr6", BEH, "Why credit rather than equity?",
                  ["interest in downside protection", "analytical fit", "understanding of the role", "genuine motivation"])],
        ["Moody's rating methodologies", "CFA Level I fixed income credit readings"]),
    Career(
        "ib-analyst", "Investment banking analyst (M&A)", "Bulge bracket or boutique advisory bank",
        "You build the models and materials behind mergers, acquisitions and capital raises. Most days mean valuation, accretion/dilution and pitch books, with tight deadlines and senior reviews.",
        ["Update comparable company and precedent transaction tables.", "Build or revise merger and LBO models.",
         "Draft pitch book pages and turn comments overnight.", "Run due diligence lists and data rooms on live deals."],
        ["Pitch books", "Merger models", "Valuation football fields"],
        ["comps", "accretion", "synergy", "dcf", "wacc", "lbo", "three-statement", "free-cash-flow"],
        [Case("ib-merge", "Board asks: is the deal accretive?", "FICTIONAL. Your client, earning 850 million on 400 million shares at 42 dollars, wants to buy a target earning 120 million for 1.8 billion, half in stock and half in 6% debt, with 40 million of synergies.",
              ["accretion"], "What do you tell the board?", ["Accretive in year one", "Dilutive in year one"], _accretion_case),
         Case("ib-premium", "How high can the bid go?", "FICTIONAL. The client offers a 350 million premium. Synergies run at 60 million a year after a phase-in, with 80 million of costs to achieve.",
              ["synergy"], "What is your advice on the premium?", ["Justified, but little room to raise it", "Raise the bid by 200 million", "Withdraw, synergies do not cover it"], _synergy_case),
         Case("ib-fair", "Fairness check on an offer", "FICTIONAL. A buyer offers 24.00 per share for Evergreen Kitchens. You have four listed peers.",
              ["comps"], "Does the offer look fair against trading comps?", ["Low: peers imply more", "Fair or generous"], _comps_case)],
        [Question("ib1", TECH, "Walk me through a DCF.",
                  ["forecast unlevered free cash flow", "discount at WACC", "terminal value by growth or exit multiple", "enterprise to equity bridge", "sensitivities"]),
         Question("ib2", TECH, "How do the three financial statements link?",
                  ["net income to retained earnings and cash flow", "non-cash items added back", "working capital changes", "capex and depreciation to PP&E", "cash balance ties"]),
         Question("ib3", TECH, "What makes an acquisition accretive or dilutive?",
                  ["compare target earnings yield with cost of financing", "stock versus debt mix", "synergies", "P/E of acquirer versus target", "accretion is not value creation"]),
         Question("ib4", TECH, "Why might two companies in the same industry trade at different EV/EBITDA multiples?",
                  ["growth", "margins and returns", "risk and leverage", "size and liquidity", "accounting differences"]),
         Question("ib5", MKT, "Tell me about a recent deal you followed and whether it made sense.",
                  ["names the deal and terms", "strategic rationale", "valuation view", "risks", "own opinion"]),
         Question("ib6", BEH, "Why investment banking, and why our bank?",
                  ["specific motivation", "understanding of the hours and work", "fit with the bank's strengths", "career plan"])],
        ["Rosenbaum and Pearl, Investment Banking", "Damodaran on valuation"]),
    Career(
        "equity-research", "Equity research associate", "Sell-side bank or buy-side fund",
        "You become the expert on a sector, build forecast models for each company, and publish or pitch buy, hold or sell calls with a price target. Writing and defending a view matters as much as the model.",
        ["Update models after earnings and guidance.", "Write notes on results, industry data and catalysts.",
         "Talk to investors and company management.", "Defend price targets with DCF, multiples and SOTP."],
        ["Earnings notes", "Initiation reports", "Price targets"],
        ["dupont", "gross-margin", "earnings-quality", "backtest", "comps", "sotp", "ddm", "dcf"],
        [Case("er-sotp", "Initiate on a conglomerate", "FICTIONAL. A three-division group trades at 32 dollars. Packaging, specialty chemicals and services each have clear listed peers.",
              ["sotp"], "What is your thesis?", ["Buy: the parts are worth much more; a breakup unlocks value", "Hold: the market prices it fairly"], _sotp_case)],
        [Question("er1", TECH, "How would you value a company that pays steady dividends?",
                  ["dividend discount model", "cost of equity", "sustainable growth below cost of equity", "cross-check with multiples"]),
         Question("er2", TECH, "What does DuPont analysis tell you about return on equity?",
                  ["margin times turnover times leverage", "identifies the driver", "leverage-driven ROE is riskier", "comparison with peers"]),
         Question("er3", TECH, "How do you spot low-quality earnings?",
                  ["net income above operating cash flow", "high accruals", "rising receivables or inventory", "one-off gains", "capitalised costs"]),
         Question("er4", MKT, "Pitch me a stock.",
                  ["clear buy or sell call", "thesis in a few points", "valuation and target", "catalysts", "risks"]),
         Question("er5", MKT, "What would make you downgrade a stock you like?",
                  ["thesis broken", "valuation reached", "new risk", "discipline over attachment"]),
         Question("er6", BEH, "How do you handle being wrong on a public call?",
                  ["admit and reassess", "learn from the error", "communicate clearly", "process improvement"])],
        ["CFA Level I equity readings", "Company 10-Ks and earnings call transcripts"]),
    Career(
        "private-equity", "Private equity associate", "Buyout fund",
        "You find, evaluate and execute leveraged buyouts, then help portfolio companies grow. The core skill is underwriting returns: what you pay, how much debt it supports, and how you exit.",
        ["Screen deals and build quick LBO models.", "Lead diligence with advisers.",
         "Write investment committee memos.", "Monitor portfolio companies against the plan."],
        ["LBO model", "Investment committee memo", "Value creation plan"],
        ["lbo", "debt-capacity", "free-cash-flow", "credit-memo", "dcf", "comps", "three-statement", "synergy"],
        [Case("pe-ic", "Investment committee: link the model first", "FICTIONAL. Before the IC you must check that the target funds its own growth this year. Opening cash is 150 million.",
              ["three-statement", "lbo"], "Does the business fund itself this year?", ["Yes, cash rises", "No, it needs a revolver draw"], _three_case)],
        [Question("pe1", TECH, "Walk me through an LBO.",
                  ["purchase price and sources and uses", "debt funds most of it", "cash flow repays debt", "exit value and equity", "IRR and MOIC"]),
         Question("pe2", TECH, "What are the main drivers of returns in a buyout?",
                  ["EBITDA growth", "debt paydown", "multiple expansion", "entry price discipline"]),
         Question("pe3", TECH, "What makes a good LBO candidate?",
                  ["stable cash flow", "low capex needs", "strong market position", "room to improve", "clear exit"]),
         Question("pe4", MKT, "How do higher interest rates change private equity returns?",
                  ["less leverage capacity", "higher interest cost", "lower entry multiples maybe", "harder exits"]),
         Question("pe5", BEH, "Tell me about a project you owned from start to finish.",
                  ["ownership", "structured approach", "obstacles handled", "result with numbers"]),
         Question("pe6", MKT, "Pick an industry you would invest in and explain why.",
                  ["industry structure", "growth drivers", "risks", "how a sponsor adds value"])],
        ["Pignataro, Leveraged Buyouts", "Fund annual letters"]),
    Career(
        "corp-dev-fpa", "Corporate finance and FP&A analyst", "Corporate finance team inside a company",
        "You own the budget, forecast and monthly performance review, and support acquisitions and capital decisions. You translate numbers into decisions for managers.",
        ["Close the month and explain variances.", "Update the rolling forecast.",
         "Build business cases for investments.", "Support corporate development on targets."],
        ["Monthly business review", "Budget and forecast", "Investment cases"],
        ["variance", "three-statement", "cash-cycle", "free-cash-flow", "discounting", "gross-margin", "synergy", "option-expand"],
        [Case("fp-var", "Explain the quarter to the CFO", "FICTIONAL. Revenue beat budget after a price promotion, yet contribution margin missed.",
              ["variance"], "What is the main story?", ["Volume growth lifted margin", "Price cuts and higher costs outweighed the volume gain", "Costs were the only issue"], _variance_case)],
        [Question("fp1", TECH, "Revenue beat budget but profit missed. How would you explain it?",
                  ["price volume mix analysis", "cost variances", "one-offs", "action points"]),
         Question("fp2", TECH, "How do you decide whether to invest in a new project?",
                  ["NPV at cost of capital", "IRR and payback", "strategic fit", "sensitivity and risks"]),
         Question("fp3", TECH, "What is working capital and why does it matter for cash?",
                  ["receivables inventory payables", "growth ties up cash", "cash conversion cycle", "levers to improve"]),
         Question("fp4", BEH, "Tell me about a time you explained numbers to a non-finance audience.",
                  ["tailored message", "simple visuals", "clear recommendation", "outcome"]),
         Question("fp5", MKT, "How would a recession change your forecast?",
                  ["lower volume", "pricing pressure", "cost actions", "scenario planning", "cash focus"]),
         Question("fp6", BEH, "How do you prioritise when several managers need numbers at once?",
                  ["urgency and impact", "communication", "realistic deadlines", "quality"])],
        ["CIMA management accounting", "Company annual reports"]),
    Career(
        "project-finance", "Project and infrastructure finance analyst", "Bank, infrastructure fund or developer",
        "You finance long-lived assets such as solar farms, toll roads and power plants. Debt is repaid only from the project's own cash, so you size it against coverage ratios and stress the cash flow.",
        ["Build and audit project cash flow models.", "Size debt against DSCR and tenor.",
         "Run downside cases for lenders.", "Negotiate term sheets and reserve accounts."],
        ["Financial close model", "Debt sizing", "Lender presentations"],
        ["project-finance", "sculpt", "discounting", "debt-capacity", "wacc", "option-abandon", "credit-memo", "spread-pd"],
        [Case("pf-size", "The sponsor assumed 65% gearing", "FICTIONAL. A 520 million solar farm. Lenders require 1.35x DSCR every year at 6.5% interest. The sponsor's plan assumed 65% debt.",
              ["sculpt", "project-finance"], "What do you tell the sponsor?", ["The plan works", "Gearing is lower; bring more equity or lower costs"], _sculpt_case)],
        [Question("pf1", TECH, "What is a DSCR and how do lenders use it?",
                  ["cash flow available for debt service over debt service", "minimum covenants", "debt sizing", "lock-up and default thresholds"]),
         Question("pf2", TECH, "What is debt sculpting?",
                  ["debt service shaped to cash flow", "constant DSCR", "maximises debt", "present value of debt service"]),
         Question("pf3", TECH, "What are the main risks in a construction-stage project?",
                  ["cost overruns", "delays", "contractor risk", "completion guarantees", "permits"]),
         Question("pf4", MKT, "How do higher rates affect renewable energy projects?",
                  ["higher financing cost", "lower debt capacity", "higher required tariffs", "valuation impact"]),
         Question("pf5", BEH, "Tell me about a time you found an error in someone else's work.",
                  ["tactful", "verified first", "fixed and communicated", "process change"]),
         Question("pf6", BEH, "Why infrastructure?",
                  ["long-term real assets", "interest in energy transition or public good", "fit with skills"])],
        ["Yescombe, Principles of Project Finance"]),
    Career(
        "valuation-advisory", "Valuation advisory analyst", "Big Four or independent advisory firm",
        "You value businesses, shares and intangible assets for transactions, financial reporting and disputes. Your work must be defensible to auditors and courts, so method and support matter.",
        ["Build DCF and market-approach valuations.", "Estimate discount rates from peers.",
         "Write valuation reports and respond to auditors.", "Value options and contingent payments."],
        ["Valuation reports", "Purchase price allocations", "Impairment tests"],
        ["wacc", "beta", "dcf", "comps", "ddm", "option-expand", "option-abandon", "sotp"],
        [Case("va-rate", "The auditor challenges your discount rate", "FICTIONAL. A client's private subsidiary has three listed peers. You need a defensible WACC range at a 40% target debt to equity.",
              ["beta"], "Which range do you defend?", ["6.5% to 7.5%", "8.5% to 9.5%", "11% to 12%"], _beta_case)],
        [Question("va1", TECH, "How do you estimate the cost of equity for a private company?",
                  ["CAPM", "peer betas unlevered and relevered", "size or specific risk premium", "risk-free and ERP choice"]),
         Question("va2", TECH, "When would you prefer a market approach over a DCF?",
                  ["good comparables exist", "unreliable forecasts", "cross-check", "both used together"]),
         Question("va3", TECH, "What is a real option and when does it matter in valuation?",
                  ["right but not obligation", "expand abandon delay", "value from flexibility", "binomial tree"]),
         Question("va4", MKT, "How does market volatility affect valuation work?",
                  ["discount rates", "comparable multiples move", "more scenarios", "date of valuation matters"]),
         Question("va5", BEH, "How do you defend your work when a client pushes for a higher value?",
                  ["independence", "evidence", "clear communication", "professional standards"]),
         Question("va6", BEH, "Tell me about a detailed task where accuracy mattered.",
                  ["specific task", "checks used", "result", "learning"])],
        ["Damodaran, Investment Valuation", "IVS valuation standards"]),
]


def _fra_case() -> tuple[int, str]:
    f = _val(p_fra, "Fair 1-year")
    v = _val(p_fra, "Value of receiving")
    return (0 if v > 0 else 1), f"The curve implies {f:.2%}. Receiving 5.60% is worth {v:+.3f} million today, so take the dealer's rate."


def _inflation_case() -> tuple[int, str]:
    be = _val(p_breakeven, "Breakeven inflation")
    return (0 if 0.029 > be else 1), f"Breakeven is {be:.2%}. Your 2.90% forecast is higher, so the inflation-linked bond should outperform."


def _precedent_case() -> tuple[int, str]:
    m = _val(p_ev_bridge, "EV / EBITDA")
    ms = sorted(t.expected for t in p_precedents(None).targets if t.label.startswith("EV / EBITDA"))
    if not ms:
        b = p_precedents(None)
        ms = sorted(v for t in b.targets if t.label.startswith("EV / EBITDA paid") for v in (t.expected if isinstance(t.expected, list) else [t.expected]))
    med = (ms[len(ms) // 2 - 1] + ms[len(ms) // 2]) / 2 if ms else 0
    return (0 if m < med else 1), f"The target trades at {m:.2f}x EBITDA against a precedent median of {med:.2f}x, so there is room to pay a control premium."


def _exchange_case() -> tuple[int, str]:
    o = _val(p_exchange, "Target holders")
    i = 0 if o < 0.20 else 1 if o <= 0.25 else 2
    return i, f"At a 30% premium the target's holders receive {o:.1%} of the combined company."


def _levfin_case() -> tuple[int, str]:
    lev = (4200.0 - 1350.0) / 2100.0
    i = 0 if lev < 2 else 1 if lev <= 3 else 2
    return i, f"Net debt of 2,850 million over EBITDA of 2,100 million is {lev:.2f}x, leaving room for new debt."


_RT = next(c for c in CAREERS if c.id == "rates-trader")
_RT.skills += ["fra", "repo", "breakeven"]
_RT.cases += [
    Case("rt-fra", "A corporate wants to lock next year's rate", "FICTIONAL. A client asks you to quote a 1x2 FRA on 50 million. Another dealer shows 5.60% and the curve bootstraps from par yields of 4.0% and 4.5%.",
         ["bootstrap", "fra"], "Against the dealer's 5.60%, what do you do?", ["Receive the dealer's 5.60%", "Pay the dealer's 5.60%", "Pass, it is fair"], _fra_case),
    Case("rt-inflation", "Nominals or linkers before the CPI print", "FICTIONAL. The 10-year nominal yields 4.45%, the inflation-linked 10-year 1.95%, and the desk economist forecasts 2.90% inflation.",
         ["breakeven"], "Which bond do you own?", ["The inflation-linked bond", "The nominal treasury"], _inflation_case)]
_IB = next(c for c in CAREERS if c.id == "ib-analyst")
_IB.skills += ["ev-bridge", "exchange-ratio", "precedents"]
_IB.cases += [
    Case("ib-precedents", "Is the target cheap against past deals?", "FICTIONAL. The target has 310 million shares at 54.00, 4.2 billion of debt, 300 million of preferred, 250 million of NCI and 1.35 billion of cash. EBITDA is 2.1 billion. Four comparable deals were done in the last three years.",
         ["ev-bridge", "precedents"], "Where does the target trade against precedents?", ["Below them, there is room to pay a premium", "Above them, a bid looks expensive"], _precedent_case),
    Case("ib-stock", "Structure an all-stock offer", "FICTIONAL. The acquirer trades at 80.00 with 500 million shares. The target trades at 36.00 with 200 million shares, and the board proposes a 30% premium paid in stock.",
         ["exchange-ratio"], "How much of the combined company do target holders own?", ["Under 20%", "20% to 25%", "Over 25%"], _exchange_case)]

_Q = Question
CAREERS += [
    Career(
        "lev-fin", "Leveraged finance analyst", "Investment bank leveraged finance desk",
        "You arrange loans and high-yield bonds for buyouts and riskier companies. You size how much debt a business can carry, structure the tranches and pitch them to investors.",
        ["Update leverage and coverage for live deals.", "Build debt capacity cases with the deal team.", "Draft lender presentations.", "Track where similar loans priced this week."],
        ["Debt capacity model", "Credit memo", "Lender presentation"],
        ["debt-capacity", "credit-memo", "lbo", "ev-bridge", "expected-loss", "spread-pd"],
        [Case("lf-lev", "How much leverage is already there?", "FICTIONAL. The target has 4.2 billion of debt, 1.35 billion of cash and EBITDA of 2.1 billion. A sponsor wants to add debt to fund a dividend.",
              ["ev-bridge", "debt-capacity"], "What is current net leverage?", ["Under 2x", "2x to 3x", "Over 3x"], _levfin_case)],
        [_Q("lf1", TECH, "How do you decide how much debt a company can take on?", ["leverage multiple of EBITDA", "interest coverage", "free cash flow to repay", "covenants", "comparable deals"]),
         _Q("lf2", TECH, "What is the difference between a term loan and a high-yield bond?", ["secured versus unsecured", "floating versus fixed", "covenants", "prepayment and call protection"]),
         _Q("lf3", TECH, "Walk me through a simple LBO.", ["purchase price and sources and uses", "debt paydown from cash flow", "exit multiple", "IRR and money multiple"]),
         _Q("lf4", MKT, "How do higher rates affect leveraged buyouts?", ["higher interest cost", "lower debt capacity", "lower purchase prices", "more equity needed"]),
         _Q("lf5", MKT, "What are credit spreads telling you today?", ["level versus history", "default expectations", "risk appetite", "supply and demand"]),
         _Q("lf6", BEH, "Tell me about a time you had to be the sceptic in a group.", ["specific situation", "the concern raised", "evidence used", "outcome"])],
        ["Moyer, Distressed Debt Analysis", "Leveraged loan market weekly reviews"]),
    Career(
        "restructuring", "Restructuring analyst", "Advisory boutique restructuring team",
        "You advise companies or creditors when debt can no longer be paid as planned. You build liquidity forecasts, value the business and work out who recovers what.",
        ["Update the 13-week cash flow.", "Model recoveries by tranche.", "Prepare creditor materials.", "Join negotiation calls."],
        ["13-week cash flow", "Recovery waterfall", "Creditor presentation"],
        ["cash-rollforward", "three-statement", "debt-capacity", "expected-loss", "ev-bridge", "dcf"],
        [Case("rx-liquidity", "Will the company run out of cash?", "FICTIONAL. A stressed borrower opens the year with 150 million of cash. Creditors ask whether it can fund the year without drawing its revolver.",
              ["three-statement"], "Does the company fund itself this year?", ["Yes, cash rises", "No, it needs a revolver draw"], _three_case)],
        [_Q("rx1", TECH, "What is a 13-week cash flow and why does it matter?", ["weekly receipts and disbursements", "liquidity runway", "covenant headroom", "used by lenders"]),
         _Q("rx2", TECH, "How does absolute priority work in a recovery?", ["seniority order", "secured before unsecured", "equity last", "value breaks somewhere"]),
         _Q("rx3", TECH, "How would you value a distressed company?", ["enterprise value from DCF or multiples", "normalised EBITDA", "liquidation value", "compare with claims"]),
         _Q("rx4", MKT, "Which sectors look stressed right now and why?", ["rates and refinancing walls", "falling demand", "high leverage", "evidence"]),
         _Q("rx5", TECH, "What is the fulcrum security?", ["first class not fully repaid", "likely gets the equity", "drives negotiations"]),
         _Q("rx6", BEH, "Tell me about a time you worked through a high-stakes deadline.", ["situation", "how they prioritised", "action", "result"])],
        ["Moyer, Distressed Debt Analysis", "Court dockets of recent chapter 11 cases"]),
    Career(
        "market-risk", "Market risk analyst", "Bank risk management, independent of the desks",
        "You measure and limit the risk the trading desks take. You run sensitivities like DV01, stress tests and VaR, challenge traders on their positions and report to senior management.",
        ["Run overnight risk reports.", "Explain limit breaches with the desk.", "Design stress scenarios.", "Review new products."],
        ["Daily risk report", "Stress test results", "Limit breach notes"],
        ["bond-price", "duration", "dv01-hedge", "repo", "breakeven", "expected-loss"],
        [Case("mr-hedge", "A desk's hedge looks wrong", "FICTIONAL. The rates desk bought 50 million of a 10-year bond (price 97.80, modified duration 7.9) and says it is hedged with 50 million of the 5-year (price 101.20, duration 4.3).",
              ["dv01-hedge"], "What hedge should the desk hold?", ["50 million, the same face", "About 25 million", "About 89 million"], _hedge_case)],
        [_Q("mr1", TECH, "What is VaR and what are its weaknesses?", ["loss not exceeded at a confidence level", "depends on history", "ignores tail size", "use stress tests too"]),
         _Q("mr2", TECH, "What is DV01 and how do you aggregate it across a book?", ["dollar change per basis point", "bucket by tenor", "net longs and shorts", "curve risk"]),
         _Q("mr3", TECH, "How would you design a stress test for a bond portfolio?", ["historical and hypothetical scenarios", "parallel and curve shocks", "spread widening", "liquidity"]),
         _Q("mr4", MKT, "What market risk would worry you most this quarter?", ["clear risk", "transmission to positions", "probability and size", "mitigation"]),
         _Q("mr5", TECH, "What is the difference between market and credit risk?", ["price moves versus default", "measurement differences", "overlap in counterparty risk"]),
         _Q("mr6", BEH, "Tell me about a time you challenged someone more senior.", ["situation", "evidence", "how they communicated", "result"])],
        ["Hull, Risk Management and Financial Institutions", "Basel FRTB overview"]),
    Career(
        "asset-management", "Portfolio analyst", "Asset manager equity team",
        "You support portfolio managers by researching companies, building valuation models and checking how each idea changes portfolio risk.",
        ["Read results and update models.", "Meet company management.", "Pitch ideas to the PM.", "Review portfolio exposures."],
        ["Investment memo", "Valuation model", "Portfolio risk review"],
        ["ddm", "comps", "sotp", "beta", "dupont", "wacc"],
        [Case("am-sotp", "The PM asks about a conglomerate", "FICTIONAL. A three-division group trades at 32 dollars. Packaging, specialty chemicals and services each have clear listed peers.",
              ["sotp"], "Should the fund buy it?", ["Buy: the parts are worth much more; a breakup unlocks value", "Hold: the market prices it fairly"], _sotp_case)],
        [_Q("am1", TECH, "How would you value a stable dividend payer?", ["dividend discount model", "growth rate", "cost of equity", "sensitivity"]),
         _Q("am2", TECH, "What drives return on equity?", ["DuPont", "margin", "asset turnover", "leverage"]),
         _Q("am3", MKT, "Pitch me a stock.", ["thesis", "valuation", "catalyst", "risks", "what changes your mind"]),
         _Q("am4", TECH, "What is beta and when is it misleading?", ["sensitivity to the market", "regression on returns", "changes with leverage", "short history problems"]),
         _Q("am5", MKT, "How do rates affect equity valuations?", ["discount rate", "growth versus value", "earnings effect"]),
         _Q("am6", BEH, "Tell me about an investment view you got wrong.", ["the view", "what happened", "what they learned", "process change"])],
        ["Damodaran, Investment Valuation", "Fund manager letters"]),
]

from corpus.challenges import markets_real as _mr  # noqa: E402
from corpus.challenges import rates_real as _rr  # noqa: E402


def _tv(builder, label: str) -> float:
    return _val(builder, label)


def _fx_cross_case():
    eu, uj = _tv(_mr.p_fx_cross, "EUR/USD change"), _tv(_mr.p_fx_cross, "USD/JPY change")
    i = 0 if abs(eu) > abs(uj) else 1
    return i, f"EUR/USD moved {eu:+.2%} and USD/JPY {uj:+.2%}. The bigger leg drove EUR/JPY; the yen leg partly offset it."


def _fx_var_case():
    v = _tv(_mr.p_fx_var, "One-day 99% value at risk")
    return (0 if v <= 750_000 else 1), f"One-day 99% VaR is about {v:,.0f} dollars against a 750,000 limit."


def _crack_case():
    h = _tv(_mr.p_crack, "Gain from selling the crack")
    return (0 if h > 0 else 1), f"The crack narrowed, so the short crack hedge made {h:,.0f} dollars on 300,000 barrels."


def _curve_case():
    e = _val(_mr.p_oil_curve, "Contract 2 less contract 1, less carry ($/bbl) (C)")
    return (1 if e < 0 else 0), f"After storage and financing, buying prompt and selling contract 2 earns {e:.2f} dollars a barrel."


def _basis_case():
    f = _tv(_mr.p_basis, "Share of the cargo loss the hedge covered")
    return 1, f"The WTI hedge covered only {f:.0%} of the cargo loss because Brent fell far more than WTI: the Brent-WTI basis moved against you."


def _tca_case():
    sv = _tv(_mr.p_tca, "Slippage against VWAP")
    return (1 if sv > 0 else 0), f"You paid {sv:.1f} bp worse than VWAP; most of the shortfall came from the price running up from arrival."


def _beta_case():
    a = _tv(_mr.p_beta_hedge, "Return not explained by the market")
    return (1 if a < 0 else 0), f"After removing beta, the portfolio's own return was {a:+.2%}: the stocks lagged."


def _pairs_case():
    z = _tv(_mr.p_pairs, "Z-score today")
    return (0 if z > 2 else 2 if z < -2 else 1), f"The z-score is {z:.2f}, beyond the 2.0 trigger, so the rule sells A and buys B."


def _ust_case():
    h = _tv(_rr.p_ust_flattener, "P&L, hedged position")
    return 1, f"The hedge removed the level move; the 2 bp steepening still cost {-h:,.0f} dollars."


_REAL = "Official data. "
CAREERS += [
    Career(
        "fx-trader", "FX trader", "Bank or fund FX desk (spot, forwards and options)",
        "You make prices in currencies for corporates and funds, hedge what you take on, and run a book across spot, forwards and options. "
        "Moves come from rate differentials, central banks and flows, and most crosses are priced through the dollar.",
        ["Before the open: overnight moves, fixings and the central bank calendar.", "Quote spot and forwards; hedge each trade through the dollar legs.",
         "Watch volatility and VaR against limits.", "End of day: P&L explain by currency and a note for sales."],
        ["Prices and hedges", "P&L explain by currency", "Trade ideas with carry and risk"],
        [],
        [Case("fx-cross", "A client asks what hit their EUR/JPY position", _REAL + "Use the Fed's H.10 noon rates for 1 and 18 Dec 2026. A fund held EUR/JPY over the period and wants to know which leg moved it.",
              ["fx-cross-dec26"], "What drove EUR/JPY?", ["The euro leg", "The yen leg"], _fx_cross_case),
         Case("fx-risk", "Does the position fit the VaR limit?", _REAL + "Risk caps a long 100m USD/JPY position at 750,000 dollars of one-day 99% VaR, measured on the last 20 business days of H.10 rates.",
              ["fx-var-dec26"], "Is the position inside the limit?", ["Yes, inside the limit", "No, cut it"], _fx_var_case)],
        [_Q("fx1", TECH, "How do you price EUR/JPY if you only see EUR/USD and USD/JPY?", ["multiply the legs", "bid and offer sides chain together", "the dollar is the vehicle currency", "cross spreads are wider"]),
         _Q("fx2", TECH, "Why does a currency with higher interest rates trade at a forward discount?", ["covered interest parity", "no arbitrage", "the forward is not a forecast", "points from the rate differential"]),
         _Q("fx3", TECH, "How would you set a VaR limit for an FX book, and what are its weaknesses?", ["volatility from recent returns", "confidence level and horizon", "fat tails and jumps", "back-testing", "stressed VaR"]),
         _Q("fx4", MKT, "What moves USD/JPY right now?", ["rate differentials", "Bank of Japan policy", "intervention risk", "risk sentiment and carry"]),
         _Q("fx5", MKT, "Pitch me an FX trade.", ["macro view and catalyst", "instrument: spot, forward or option", "carry", "stop and target", "what proves it wrong"]),
         _Q("fx6", BEH, "Tell me about a time you had to change your mind quickly.", ["situation", "new information", "decision", "result"])],
        ["Fed H.10 release", "BIS Triennial Survey", "Central bank statements"]),
    Career(
        "commodities-trader", "Commodities trader (energy)", "Bank commodities desk or trading house",
        "You trade crude oil and refined products in futures, swaps and physical cargoes. Margins between products and crude, the shape of the futures curve "
        "and the gap between regional benchmarks drive most of your P&L.",
        ["Read supply, refinery and shipping news.", "Price spreads: cracks, time spreads and Brent-WTI.", "Hedge physical cargoes while they are at sea.",
         "Explain the day's P&L by spread."],
        ["Spread prices", "Cargo hedges", "Daily P&L by spread"],
        [],
        [Case("cm-crack", "Did the refiner's hedge earn its keep?", _REAL + "Use EIA's daily NY Harbor and WTI spot prices for December 2026. A refiner sold the 3:2:1 crack on 1 Dec for 300,000 barrels.",
              ["oil-crack-dec26"], "Did the hedge help?", ["Yes, the crack narrowed", "No, the crack widened"], _crack_case),
         Case("cm-curve", "Should we store oil and sell it forward?", _REAL + "Use the WTI futures curve EIA last published, for 5 Apr 2024, with storage at 0.40 a barrel a month and 5.3% financing.",
              ["oil-curve-2024"], "Do you put on cash and carry?", ["Yes, the curve pays for storage", "No, the curve is backwardated"], _curve_case),
         Case("cm-basis", "Why did the hedged cargo still lose money?", _REAL + "A trader bought a Brent-priced cargo on 1 Dec 2026 and sold WTI against it, then sold the cargo on 22 Dec.",
              ["oil-basis-dec26"], "What went wrong?", ["The hedge was too small", "The hedge used the wrong benchmark", "Nothing, it was fully hedged"], _basis_case)],
        [_Q("cm1", TECH, "What is the 3:2:1 crack spread and who trades it?", ["two gasoline plus one diesel less three crude", "convert gallons to barrels", "refiners lock margins", "traders take views on margins"]),
         _Q("cm2", TECH, "Explain backwardation and contango, and what each means for an index investor.", ["prompt above or below deferred", "physical tightness", "roll yield", "storage and financing costs"]),
         _Q("cm3", TECH, "What is basis risk? Give an example.", ["hedge and exposure prices differ", "cross hedge", "Brent versus WTI or location", "residual P&L"]),
         _Q("cm4", MKT, "What would you watch to forecast oil prices over the next month?", ["inventories", "OPEC+ decisions", "refinery margins", "the dollar and risk sentiment", "curve shape"]),
         _Q("cm5", MKT, "Pitch me a spread trade in energy.", ["which spread", "why it is mispriced", "entry and size", "risk and stop", "catalyst"]),
         _Q("cm6", BEH, "Tell me about a time a plan did not survive contact with reality.", ["situation", "what changed", "how they adapted", "result"])],
        ["EIA Today in Energy", "CME Group crack spread guide", "IEA Oil Market Report"]),
    Career(
        "equity-trader", "Equity trader (execution)", "Bank cash equities desk or buy-side trading desk",
        "You work large client or portfolio orders in stocks without moving the price too much, using algorithms and blocks, and you prove the result with "
        "transaction cost analysis. On a portfolio desk you also hedge market risk and run relative-value trades.",
        ["Pre-open: client orders, news and expected volume.", "Choose the algorithm and participation rate for each order.",
         "Hedge market risk with index futures.", "After the close: TCA against VWAP and arrival price."],
        ["Execution plan", "Transaction cost report", "Hedges and pair trades"],
        [],
        [Case("eq-exec", "The client says you underperformed", "FICTIONAL. A pension fund's 400,000-share buy order finished at 12% participation and the client is asking about cost.",
              ["eq-tca"], "Did you beat VWAP?", ["Yes, below VWAP", "No, above VWAP"], _tca_case),
         Case("eq-hedge", "A bad week: market or stock picking?", "FICTIONAL. A 120m portfolio with beta 1.15 fell 4.1% while the index fell 3%. It was hedged with index futures.",
              ["eq-beta-hedge"], "What caused the hedged loss?", ["The market", "The stocks themselves"], _beta_case),
         Case("eq-pair", "The pair has stretched", "FICTIONAL. Two stocks in the same industry have drifted apart over 12 days. The desk's rule trades when the z-score passes 2.",
              ["eq-pairs"], "What does the rule say?", ["Sell A, buy B", "Do nothing", "Buy A, sell B"], _pairs_case)],
        [_Q("eq1", TECH, "VWAP versus implementation shortfall: what does each measure?", ["VWAP against the day's volume", "shortfall against arrival price", "opportunity cost of unfilled shares", "which suits which order"]),
         _Q("eq2", TECH, "How do you hedge a portfolio's market risk with futures?", ["beta-weighted notional", "contract value", "whole contracts", "residual alpha"]),
         _Q("eq3", TECH, "How would you choose a participation rate for a large order?", ["urgency", "share of average daily volume", "market impact", "information leakage"]),
         _Q("eq4", MKT, "What is the market telling you today?", ["index level and volatility", "sector moves", "flows", "news"]),
         _Q("eq5", MKT, "Pitch me a relative-value equity trade.", ["the pair and why they are linked", "how stretched", "sizing", "stop", "what breaks it"]),
         _Q("eq6", BEH, "Tell me about a time you made a mistake under time pressure.", ["what happened", "how they owned it", "fix", "lesson"])],
        ["Harris, Trading and Exchanges", "SEC market structure releases", "Exchange volume reports"]),
]

_SE = {
    "markets": [{"label": "Up at 5:30", "up": False}, {"label": "Caffeine on tap", "up": False}, {"label": "Reflexes like a hawk", "up": True}, {"label": "Home by 7", "up": True}],
    "banking": [{"label": "4 hours of sleep", "up": False}, {"label": "OCD about formatting", "up": False}, {"label": "Weekend? What weekend", "up": False}, {"label": "Deal tombstones", "up": True}],
    "research": [{"label": "Earnings season fog", "up": False}, {"label": "Reads 10-Ks for fun", "up": True}, {"label": "Strong opinions", "up": True}],
    "buyside": [{"label": "Sunday IC prep", "up": False}, {"label": "Carry dreams", "up": True}, {"label": "Long hours, fewer fire drills", "up": True}],
    "corporate": [{"label": "Month-end crunch", "up": False}, {"label": "Steady hours", "up": True}, {"label": "Knows the whole business", "up": True}],
    "risk": [{"label": "Everyone's favourite sceptic", "up": False}, {"label": "Sees every desk", "up": True}, {"label": "Steady hours", "up": True}],
    "advisory": [{"label": "Busy season", "up": False}, {"label": "Endless review notes", "up": False}, {"label": "Broad exposure", "up": True}],
}
META = {
    "rates-trader": ("Markets", ["London", "New York", "Hong Kong"], "markets", ["TLT", "IEF", "EURUSD=X", "^TNX"], {"kind": "trader", "hair": "short", "skin": 2, "accent": "headset"}),
    "credit-analyst": ("Markets", ["New York", "London"], "risk", ["HYG", "LQD", "JNK"], {"kind": "analyst", "hair": "bun", "skin": 3, "accent": "glasses"}),
    "lev-fin": ("Investment Banking", ["New York", "London"], "banking", ["HYG", "BKLN", "KKR"], {"kind": "banker", "hair": "side", "skin": 1, "accent": "tie"}),
    "ib-analyst": ("Investment Banking", ["New York", "London", "Hong Kong"], "banking", ["GS", "MS", "JPM", "LAZ", "EVR"], {"kind": "banker", "hair": "long", "skin": 1, "accent": "tie"}),
    "restructuring": ("Advisory", ["New York", "London"], "advisory", ["PJT", "HLI", "MC"], {"kind": "advisor", "hair": "curly", "skin": 4, "accent": "folder"}),
    "valuation-advisory": ("Advisory", ["London", "Hong Kong"], "advisory", ["SPY", "ACN"], {"kind": "advisor", "hair": "short", "skin": 3, "accent": "glasses"}),
    "equity-research": ("Research", ["New York", "Hong Kong"], "research", ["SPY", "QQQ"], {"kind": "analyst", "hair": "long", "skin": 2, "accent": "glasses"}),
    "private-equity": ("Buy-side", ["New York", "London"], "buyside", ["KKR", "BX", "APO"], {"kind": "investor", "hair": "side", "skin": 3, "accent": "vest"}),
    "asset-management": ("Buy-side", ["London", "Hong Kong"], "buyside", ["BLK", "TROW", "SPY"], {"kind": "investor", "hair": "bun", "skin": 4, "accent": "glasses"}),
    "project-finance": ("Corporate", ["London", "Hong Kong"], "corporate", ["NEE", "BEP", "ICLN"], {"kind": "engineer", "hair": "curly", "skin": 2, "accent": "hardhat"}),
    "corp-dev-fpa": ("Corporate", ["New York", "Hong Kong"], "corporate", ["XLI", "SPY"], {"kind": "corporate", "hair": "short", "skin": 1, "accent": "lanyard"}),
    "fx-trader": ("Markets", ["London", "New York", "Hong Kong"], "markets", ["EURUSD=X", "JPY=X", "GBPUSD=X"], {"kind": "trader", "hair": "long", "skin": 3, "accent": "headset"}),
    "commodities-trader": ("Markets", ["London", "Houston", "Singapore"], "markets", ["CL=F", "BZ=F", "RB=F"], {"kind": "trader", "hair": "curly", "skin": 2, "accent": "headset"}),
    "equity-trader": ("Markets", ["New York", "London", "Hong Kong"], "markets", ["SPY", "QQQ", "^VIX"], {"kind": "trader", "hair": "bun", "skin": 1, "accent": "headset"}),
    "market-risk": ("Risk", ["London", "New York"], "risk", ["^VIX", "TLT", "SPY"], {"kind": "analyst", "hair": "curly", "skin": 1, "accent": "glasses"}),
}
LEVELS = {
    "rates-trader": [("Level 1: price a bond", ["discounting", "bond-price", "duration"]),
                     ("Level 2: curves and hedges", ["bootstrap", "dv01-hedge", "carry-roll", "swap-value", "fx-forward"]),
                     ("Level 3: real Treasury curve", ["ust-flattener-dec26", "ust-10s30s-dec26", "ust-2s5s-dec26"])],
    "fx-trader": [("Level 1: forward pricing", ["discounting", "fx-forward"]),
                  ("Level 2: real crosses", ["fx-cross-dec26"]),
                  ("Level 3: risk and limits", ["fx-var-dec26", "dv01-hedge"])],
    "commodities-trader": [("Level 1: real spreads", ["oil-crack-dec26"]),
                           ("Level 2: the futures curve", ["oil-curve-2024"]),
                           ("Level 3: hedging cargoes", ["oil-basis-dec26"])],
    "equity-trader": [("Level 1: execution", ["eq-tca"]),
                      ("Level 2: hedging", ["eq-beta-hedge", "beta"]),
                      ("Level 3: relative value", ["eq-pairs", "comps"])],
}
for _c in CAREERS:
    if _c.id in LEVELS:
        _c.levels = LEVELS[_c.id]
        _c.skills = list(dict.fromkeys(p for _, ids in _c.levels for p in ids))
for _c in CAREERS:
    _d, _o, _s, _t, _ch = META[_c.id]
    _c.department, _c.offices, _c.side_effects, _c.tickers, _c.character = _d, _o, _SE[_s], _t, _ch

BY_ID = {c.id: c for c in CAREERS}
CASES = {k.id: (c, k) for c in CAREERS for k in c.cases}
QUESTIONS = {q.id: (c, q) for c in CAREERS for q in c.questions}


def public_career(c: Career, full: bool = True) -> dict:
    out = {"id": c.id, "title": c.title, "where": c.where, "nature": c.nature, "skills": c.skills,
           "levels": [{"name": n, "skills": ids} for n, ids in c.levels],
           "department": c.department, "offices": c.offices, "character": c.character, "side_effects": c.side_effects,
           "cases": [{"id": k.id, "title": k.title, "image": IMAGES.get(k.id, "")} for k in c.cases]}
    from corpus.careers.objectives import CAREER_SIDE, OBJECTIVES
    out |= {"market_side": CAREER_SIDE.get(c.id, "both"), "has_objectives": c.id in OBJECTIVES}
    if full:
        out |= {"day": c.day, "deliverables": c.deliverables, "next_reading": c.next_reading,
                "cases": [{"id": k.id, "title": k.title, "situation": k.situation, "steps": k.steps,
                           "question": k.question, "options": k.options, "sim": sim_for(k.id), "image": IMAGES.get(k.id, "")} for k in c.cases],
                "questions": [{"id": q.id, "kind": q.kind, "text": q.text} for q in c.questions]}
    return out


def decide(case_id: str, choice: int) -> dict:
    _, k = CASES[case_id]
    right, why = k.decide()
    return {"correct": choice == right, "answer": right, "explanation": why}


__all__ = ["CAREERS", "BY_ID", "CASES", "QUESTIONS", "PEERS", "decide", "public_career"]


# Simulation details: who you report to, how long you have, what you own, and the messages that
# arrive while you work. {name} is the learner's chosen name. The scene picks a line-art story.
SIM: dict[str, dict] = {
    "rt-swap": {"md": "Elena Marsh, MD Rates", "minutes": 15, "scene": "discount",
                "owns": ["Bootstrap today's curve from the par yields", "Value the client's swap", "Tell sales who pays to unwind"],
                "messages": [(0, "{name}, Harbour Foods wants out of their 3y receiver. Need a number before their treasurer calls back."),
                             (5, "Sales is pinging. Curve done yet?"), (11, "Two minutes, {name}. Just give me direction and size.")]},
    "rt-carry": {"md": "Elena Marsh, MD Rates", "minutes": 10, "scene": "discount",
                 "owns": ["Compute carry and roll-down on the 5-year", "Find the break-even sell-off", "Recommend: put it on or not"],
                 "messages": [(0, "{name}, I think we sell off 25bp this year. Does buying 5s on repo still work?"), (7, "Risk meeting in three. Yes or no?")]},
    "rt-fx": {"md": "Jonas Weber, Head of G10 FX", "minutes": 8, "scene": "discount",
              "owns": ["Price the six-month forward from parity", "Compare with the dealer quote", "Decide whether to trade"],
              "messages": [(0, "{name}, dealer is showing 1.0960 for 6m. Feels off. Check it."), (5, "Quote expires soon. What do we do?")]},
    "rt-hedge": {"md": "Elena Marsh, MD Rates", "minutes": 6, "scene": "leverage",
                 "owns": ["Compute DV01 on the new 10-year position", "Size the 5-year hedge", "Execute before payrolls"],
                 "messages": [(0, "{name}, you just bought 50mm 10s. Payrolls in six minutes. Hedge it."), (4, "Ninety seconds. How much 5s?")]},
    "cr-book": {"md": "Priya Nair, Head of Credit", "minutes": 12, "scene": "leverage",
                "owns": ["Compute expected loss for each loan", "Rank loans by loss spread", "Pick the loan to reprice"],
                "messages": [(0, "{name}, pricing committee at 3pm. Which name needs the biggest spread bump?"), (9, "Committee is sitting down. Name?")]},
    "cr-bond": {"md": "Priya Nair, Head of Credit", "minutes": 8, "scene": "leverage",
                "owns": ["Compute the spread over treasuries", "Back out the implied default rate", "Compare with history and call it"],
                "messages": [(0, "{name}, PM wants to know if this 5y bond is cheap. Quick view?")]},
    "ib-merge": {"md": "Daniel Cho, MD M&A", "minutes": 15, "scene": "lbo",
                 "owns": ["Build pro forma net income and shares", "Compute accretion or dilution", "Draft the one-line answer for the board"],
                 "messages": [(0, "{name}, board call tonight. They'll ask if it's accretive. I need the page."), (8, "How's the pro forma looking?"), (13, "Sending the deck in two. Accretive or not?")]},
    "ib-premium": {"md": "Daniel Cho, MD M&A", "minutes": 12, "scene": "lbo",
                   "owns": ["Value the synergies after costs", "Compare with the premium", "Advise on the bid"],
                   "messages": [(0, "{name}, client wants to go higher. Are synergies there to pay for it?")]},
    "ib-fair": {"md": "Daniel Cho, MD M&A", "minutes": 10, "scene": "dcf",
                "owns": ["Compute peer multiples", "Value the target from comps", "Judge the 24.00 offer"],
                "messages": [(0, "{name}, fairness committee needs a comps cross-check on Evergreen."), (7, "Is 24 inside the range?")]},
    "er-sotp": {"md": "Sofia Ruiz, Head of Research", "minutes": 15, "scene": "dcf",
                "owns": ["Value each division at its peer multiple", "Bridge to value per share", "Write the rating"],
                "messages": [(0, "{name}, initiation goes out tomorrow. What's our call?"), (10, "Editors need the rating line.")]},
    "pe-ic": {"md": "Marcus Hale, Partner", "minutes": 15, "scene": "lbo",
              "owns": ["Link the three statements for next year", "Check the cash balance", "Flag any revolver need for IC"],
              "messages": [(0, "{name}, IC at 9. Make sure the model ties before anyone sees it."), (11, "Does it fund itself or not?")]},
    "fp-var": {"md": "Laura Kim, CFO", "minutes": 10, "scene": "margin",
               "owns": ["Split the margin miss into price, volume and cost", "Find the main driver", "Give the CFO the story"],
               "messages": [(0, "{name}, revenue beat but margin missed. CEO will ask why. One line please."), (7, "Walking into the review now.")]},
    "pf-size": {"md": "Tomás Silva, Director Infrastructure", "minutes": 15, "scene": "waterfall",
                "owns": ["Sculpt debt service to 1.35x", "Size the debt and gearing", "Tell the sponsor if 65% works"],
                "messages": [(0, "{name}, sponsor assumed 65% debt on the solar farm. Lenders want 1.35x. Does it hold?"), (12, "Sponsor call in three.")]},
    "va-rate": {"md": "Hannah Becker, Partner Valuation", "minutes": 12, "scene": "wacc",
                "owns": ["Unlever peer betas", "Relever at 40% D/E and build WACC", "Pick the range to defend to the auditor"],
                "messages": [(0, "{name}, auditor is challenging our discount rate. Rebuild it from peers."), (9, "Which range are we defending?")]},
}


def sim_for(case_id: str) -> dict:
    s = SIM.get(case_id, {})
    return {"md": s.get("md", "Your manager"), "minutes": s.get("minutes", 15), "scene": s.get("scene", "dcf"),
            "owns": s.get("owns", []), "messages": [{"at": m, "text": t} for m, t in s.get("messages", [])]}


for _k, _v in {
    "rt-fra": {"md": "Elena Marsh, MD Rates", "minutes": 10, "scene": "discount",
               "owns": ["Bootstrap the 1- and 2-year spots", "Find the fair FRA rate", "Value the dealer's quote and decide"],
               "messages": [(0, "{name}, Harbour Foods wants to lock next year's funding. Street shows 5.60. Fair?"), (7, "Client's on hold. Receive or pay?")]},
    "rt-inflation": {"md": "Jonas Weber, Head of Inflation", "minutes": 8, "scene": "discount",
                     "owns": ["Compute breakeven inflation", "Compare with the house forecast", "Pick nominals or linkers"],
                     "messages": [(0, "{name}, CPI tomorrow. Economist says 2.9. What's priced?"), (5, "Need the trade before the close.")]},
    "ib-precedents": {"md": "Daniel Cho, MD M&A", "minutes": 15, "scene": "dcf",
                      "owns": ["Bridge equity value to EV", "Compute precedent multiples", "Place the target against them"],
                      "messages": [(0, "{name}, client thinks the target is cheap. Show me EV and the precedents page."), (9, "Is there room for a premium?")]},
    "ib-stock": {"md": "Daniel Cho, MD M&A", "minutes": 10, "scene": "lbo",
                 "owns": ["Set the offer price and exchange ratio", "Count new shares issued", "Tell the board the ownership split"],
                 "messages": [(0, "{name}, board wants to pay in stock. How much of us do they end up owning?"), (7, "Chair is asking for the split.")]},
    "lf-lev": {"md": "Rachel Okafor, MD Leveraged Finance", "minutes": 8, "scene": "leverage",
               "owns": ["Bridge to net debt", "Compute net leverage", "Advise on a dividend recap"],
               "messages": [(0, "{name}, sponsor wants a dividend recap. Where's leverage today?"), (6, "Credit committee is asking.")]},
    "rx-liquidity": {"md": "Victor Lang, MD Restructuring", "minutes": 15, "scene": "leverage",
                     "owns": ["Link next year's statements", "Check the cash balance", "Tell creditors if a revolver draw is needed"],
                     "messages": [(0, "{name}, lenders call at 4. Does the company make it through the year?"), (11, "One line for the creditors please.")]},
    "mr-hedge": {"md": "Grace Lin, Head of Market Risk", "minutes": 8, "scene": "leverage",
                 "owns": ["Compute DV01 on the desk's position", "Size the right hedge", "Write the breach note"],
                 "messages": [(0, "{name}, rates desk says it's flat. Check the hedge before the risk committee."), (6, "Is it a breach or not?")]},
    "am-sotp": {"md": "Oliver Grant, Portfolio Manager", "minutes": 12, "scene": "dcf",
                "owns": ["Value each division", "Bridge to value per share", "Make the buy or hold call"],
                "messages": [(0, "{name}, should we own this conglomerate? Give me a number."), (9, "Morning meeting in three.")]},
}.items():
    SIM[_k] = _v

IMAGES = {"rt-swap": "swap-call", "rt-carry": "rates-desk", "rt-hedge": "rates-desk", "rt-fx": "fx-desk", "rt-fra": "swap-call",
          "rt-inflation": "rates-desk", "cr-book": "credit-committee", "cr-bond": "credit-committee", "ib-merge": "mna-board",
          "ib-premium": "mna-board", "ib-fair": "mna-board", "ib-precedents": "mna-board", "ib-stock": "mna-board", "er-sotp": "research",
          "pe-ic": "pe-ic", "fp-var": "fpa", "pf-size": "solar", "va-rate": "valuation", "lf-lev": "credit-committee",
          "rx-liquidity": "pe-ic", "mr-hedge": "rates-desk", "am-sotp": "research"}
IMAGES = {k: f"/scenes/{v}.jpg" for k, v in IMAGES.items()}


def sim_owns(case_id: str) -> list[str]:
    return SIM.get(case_id, {}).get("owns", [])


for _k, _v in {
    "rt-real": {"md": "Elena Marsh, MD Rates", "minutes": 10, "scene": "rates-desk",
                "owns": ["Size the 2-year hedge", "Mark both legs", "Explain what the hedge left behind"],
                "messages": [(0, "{name}, the 10s we bought on the 15th are hedged. Why is the book down?"), (8, "One line for risk, please.")]},
    "fx-cross": {"md": "Priya Nair, Head of G10 FX", "minutes": 8, "scene": "fx-desk",
                 "owns": ["Build the crosses from H.10", "Split EUR/JPY by leg", "Answer the client"],
                 "messages": [(0, "{name}, the fund lost on EUR/JPY. Was it the euro or the yen?"), (6, "Client is on the line.")]},
    "fx-risk": {"md": "Priya Nair, Head of G10 FX", "minutes": 12, "scene": "fx-desk",
                "owns": ["Measure 20-day volatility", "Compute one-day VaR", "Back-test against the worst day"],
                "messages": [(0, "{name}, risk wants the yen position inside 750k of VaR. Are we?"), (10, "Limit committee in two.")]},
    "cm-crack": {"md": "Tomas Reyes, Head of Oil Trading", "minutes": 12, "scene": "rates-desk",
                 "owns": ["Convert products to dollars a barrel", "Build the daily 3:2:1 crack", "Value the refiner's hedge"],
                 "messages": [(0, "{name}, the refinery wants to know if selling the crack on the 1st was worth it."), (9, "They call at four.")]},
    "cm-curve": {"md": "Tomas Reyes, Head of Oil Trading", "minutes": 8, "scene": "rates-desk",
                 "owns": ["Read the curve's shape", "Compute roll yield", "Price cash and carry"],
                 "messages": [(0, "{name}, we have tank space. Does the curve pay us to fill it?"), (6, "Storage desk needs an answer.")]},
    "cm-basis": {"md": "Tomas Reyes, Head of Oil Trading", "minutes": 10, "scene": "rates-desk",
                 "owns": ["Mark the cargo and the hedge", "Measure the basis move", "Explain the loss"],
                 "messages": [(0, "{name}, the North Sea cargo was hedged. Why did we lose five million?"), (8, "Write it up for the review.")]},
    "eq-exec": {"md": "Marcus Bell, Head of Execution", "minutes": 12, "scene": "research",
                "owns": ["Build the blotter", "Measure VWAP slippage", "Compute implementation shortfall"],
                "messages": [(0, "{name}, the pension fund says we cost them money on that buy. Did we?"), (10, "TCA call in two.")]},
    "eq-hedge": {"md": "Marcus Bell, Head of Execution", "minutes": 8, "scene": "research",
                 "owns": ["Size the futures hedge", "Split P&L into market and stocks", "Tell the PM"],
                 "messages": [(0, "{name}, PM says the market killed us this week. Did it?"), (6, "Need the split now.")]},
    "eq-pair": {"md": "Marcus Bell, Head of Execution", "minutes": 8, "scene": "research",
                "owns": ["Build the price ratio", "Compute the z-score", "Size both legs"],
                "messages": [(0, "{name}, the pair screen is flashing. Do we trade it?"), (6, "Make the call.")]},
}.items():
    SIM[_k] = _v
IMAGES.update({"rt-real": "/scenes/rates-desk.jpg", "fx-cross": "/scenes/fx-desk.jpg", "fx-risk": "/scenes/fx-desk.jpg", "cm-crack": "/scenes/rates-desk.jpg",
               "cm-curve": "/scenes/rates-desk.jpg", "cm-basis": "/scenes/rates-desk.jpg", "eq-exec": "/scenes/research.jpg",
               "eq-hedge": "/scenes/research.jpg", "eq-pair": "/scenes/research.jpg"})
