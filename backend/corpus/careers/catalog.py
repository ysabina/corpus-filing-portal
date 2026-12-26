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
    p_carry,
    p_comps,
    p_dv01,
    p_expected_loss,
    p_fx_forward,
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
    return (0 if d > 0.15 else 1), f"The group trades at a {d:.1%} discount to its parts, wide enough to argue for a separation."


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
        "rates-trader", "Rates and FX trader (FICC)", "Investment bank sales and trading desk",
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
              ["dv01-hedge"], "How much 5-year do you sell?", ["50 million, the same face", "About 25 million", "About 89 million"], _hedge_case)],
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

BY_ID = {c.id: c for c in CAREERS}
CASES = {k.id: (c, k) for c in CAREERS for k in c.cases}
QUESTIONS = {q.id: (c, q) for c in CAREERS for q in c.questions}


def public_career(c: Career, full: bool = True) -> dict:
    out = {"id": c.id, "title": c.title, "where": c.where, "nature": c.nature, "skills": c.skills,
           "cases": [{"id": k.id, "title": k.title} for k in c.cases]}
    if full:
        out |= {"day": c.day, "deliverables": c.deliverables, "next_reading": c.next_reading,
                "cases": [{"id": k.id, "title": k.title, "situation": k.situation, "steps": k.steps,
                           "question": k.question, "options": k.options, "sim": sim_for(k.id)} for k in c.cases],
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
