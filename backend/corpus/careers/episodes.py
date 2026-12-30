"""Episodes: a finance career told as a season of short office stories.

Each episode is a scene with a cast, a few lines of dialogue, one or two choices that move the
learner's standing with the boss and four traits, and a task (a graded case or problem) that unlocks
the next episode. The office, people and numbers are FICTIONAL. Some episodes are set against a real
market event; the event card states only facts taken from the cited sources, and the dialogue never
adds new claims about real people.
"""

from __future__ import annotations

TRAITS = ("judgement", "nerve", "rapport", "rigour")


def say(who: str, text: str) -> dict:
    return {"who": who, "text": text}


def pick(prompt: str, *options: tuple[str, int, dict, str]) -> dict:
    return {"choice": {"prompt": prompt, "options": [
        {"label": label, "boss": boss, "traits": traits, "reply": reply} for label, boss, traits, reply in options]}}


def ev(label: str, date: str, facts: list[str], sources: list[tuple[str, str]]) -> dict:
    return {"label": label, "date": date, "facts": facts, "sources": [{"name": n, "url": u} for n, u in sources]}


ELENA = {"bio": {"about": "Runs the rates desk. Fifteen years trading government bonds and swaps across London and New York.", "cares": "Clean risk, honest prices, no surprises at 5pm.", "style": "Direct. Asks one question and waits for the number.", "strength": "Reading the curve before anyone else does"}, "id": "boss", "art": "elena", "name": "Elena Marsh", "role": "MD, Rates", "look": {"kind": "trader", "hair": "bun", "skin": 1, "accent": "headset"}}
JONAS = {"bio": {"about": "Head of G10 FX. Started on the yen desk in Tokyo before moving to London.", "cares": "Liquidity, and knowing when not to trade.", "style": "Calm on the worst days, talks fast on the good ones.", "strength": "Pricing forwards in his head"}, "id": "fx", "art": "jonas", "name": "Jonas Weber", "role": "Head of G10 FX", "look": {"kind": "trader", "hair": "short", "skin": 0, "accent": "headset"}}
SAM = {"bio": {"about": "Rates salesperson covering banks and corporate treasurers.", "cares": "His clients trusting the desk's prices.", "style": "Friendly, persistent, always on the phone.", "strength": "Knowing what a client really wants"}, "id": "peer", "art": "sam", "name": "Sam Okoro", "role": "Sales, rates", "look": {"kind": "banker", "hair": "curly", "skin": 3, "accent": "tie"}}
DANIEL = {"bio": {"about": "Managing director in M&A. Has led deals in tech and media for a decade.", "cares": "A clear story for the board and a number he can defend.", "style": "Polished in meetings, exacting on page numbers.", "strength": "Reading a boardroom"}, "id": "boss", "art": "daniel", "name": "Daniel Cho", "role": "MD, M&A", "look": {"kind": "banker", "hair": "side", "skin": 2, "accent": "tie"}}
MAYA = {"bio": {"about": "M&A associate, two years ahead of you. Runs the models on most live deals.", "cares": "Getting the pages out right, then getting some sleep.", "style": "Helpful, brisk, checks your work twice.", "strength": "Merger models that tie out first time"}, "id": "peer", "art": "maya", "name": "Maya Patel", "role": "Associate, M&A", "look": {"kind": "banker", "hair": "long", "skin": 3, "accent": "tie"}}
SOFIA = {"bio": {"about": "Head of equity research. Covers semiconductors and has a top-ranked team.", "cares": "Independent views, backed by numbers, written plainly.", "style": "Thoughtful, sceptical of consensus.", "strength": "Finding the one number everyone missed"}, "id": "boss", "art": "sofia", "name": "Sofia Ruiz", "role": "Head of Research", "look": {"kind": "analyst", "hair": "long", "skin": 2, "accent": "glasses"}}
PRIYA = {"bio": {"about": "Head of credit. Sits on the committee that approves every large loan.", "cares": "Getting paid back. Every time.", "style": "Patient, precise, hard to impress.", "strength": "Spotting leverage hidden in footnotes"}, "id": "boss", "art": "priya", "name": "Priya Nair", "role": "Head of Credit", "look": {"kind": "analyst", "hair": "bun", "skin": 3, "accent": "glasses"}}
VICTOR = {"bio": {"about": "Restructuring MD. Has worked on bank rescues and distressed sales over many weekends.", "cares": "Liquidity first, then everything else.", "style": "Unflappable. Speaks slowly when things are worst.", "strength": "Finding a deal by Sunday night"}, "id": "boss", "art": "victor", "name": "Victor Lang", "role": "MD, Restructuring", "look": {"kind": "advisor", "hair": "short", "skin": 0, "accent": "folder"}}
GRACE = {"bio": {"about": "Head of market risk. Checks every desk's positions against stress scenarios.", "cares": "That hedged really means hedged.", "style": "Polite, persistent, never takes 'trust me' as an answer.", "strength": "Stress tests that catch what models miss"}, "id": "boss", "art": "grace", "name": "Grace Lin", "role": "Head of Market Risk", "look": {"kind": "analyst", "hair": "bun", "skin": 1, "accent": "glasses"}}

EPISODES: dict[str, list[dict]] = {
    "rates-trader": [
        {"id": "rt-e1", "title": "Run on the Valley", "tagline": "A bank is selling bonds to pay depositors. Your desk is buying.",
         "scene": "rates-desk", "cast": [ELENA, SAM],
         "event": ev("Silicon Valley Bank fails", "March 2023", [
             "Silicon Valley Bank failed on 10 March 2023 after a run on its deposits.",
             "It had put much of its deposits into long-term bonds; unrealised losses on its held-to-maturity securities exceeded $15 billion at the end of 2022.",
             "Customers withdrew about $42 billion in a single day, 9 March.",
         ], [("Federal Reserve OIG, Material Loss Review of SVB", "https://oig.federalreserve.gov/reports/board-material-loss-review-silicon-valley-bank-sep2023.htm"),
             ("Choi et al., Contagion effects of the SVB run", "https://arxiv.org/pdf/2308.06642")]),
         "beats": [
             say("boss", "{name}, screens are red. A regional bank client has to raise cash today and wants to sell us bonds."),
             say("peer", "They want a bid on 50 million of 10-years. Right now, please, they are watching the deposit numbers."),
             pick("Elena looks at you. Do we show a price?",
                  ("Show a fair price and hedge it straight away", 2, {"nerve": 1, "judgement": 1}, "Good. Price it, then hedge before the next headline."),
                  ("Show a much wider price to protect the desk", 0, {"judgement": 1, "rapport": -1}, "Safe, but they will remember we were not there for them."),
                  ("Pass. Too risky today", -2, {"nerve": -1}, "We are a market maker, {name}. Passing on a client today costs us next year.")),
             say("peer", "Their treasurer is asking if we think the bank is safe. Can I tell them it is fine?"),
             pick("What do you tell sales?",
                  ("We quote prices, not views on a client's solvency", 1, {"judgement": 2}, "Right answer. Facts and prices only."),
                  ("Tell them it looks fine", -1, {"rapport": 1, "judgement": -2}, "Never guess about a bank's health on a recorded line.")),
             say("boss", "We just bought 50 million of 10-years. Payrolls are in six minutes. Size the hedge, {name}."),
         ],
         "task": {"kind": "case", "id": "rt-hedge", "brief": "Hedge the new 10-year position with the 5-year before the data release."}},
        {"id": "rt-e2", "title": "Yen Monday", "tagline": "The cheapest money in the world just got expensive.",
         "scene": "fx-desk", "cast": [JONAS, ELENA],
         "event": ev("The yen carry trade unwinds", "5 August 2024", [
             "Japan's Nikkei 225 fell 12.4% on 5 August 2024, its biggest one-day fall since 1987.",
             "The Bank of Japan had raised rates on 31 July, and the yen rallied sharply against the dollar.",
             "Investors who had borrowed in yen to buy other assets unwound those trades, which the BIS says amplified the sell-off.",
         ], [("Reuters, Nikkei's biggest rout since 1987", "https://www.reuters.com/markets/asia/japans-nikkei-sees-biggest-rout-since-1987-black-monday-2024-08-05/"),
             ("BIS Bulletin 90, the carry trade unwind of August 2024", "https://www.bis.org/publications/bulletin-90-market-turbulence-and-carry-trade-unwind-august-2024.pdf")]),
         "beats": [
             say("fx", "{name}, it is 7am in London and Tokyo has already closed. The Nikkei is down double digits and dollar-yen is falling fast."),
             say("boss", "Last week the Bank of Japan raised rates. Everyone who borrowed cheap yen to buy other assets is now buying it back at the same time."),
             pick("Before the open, Elena asks what you want to know first. What do you check?",
                  ("Our own yen exposure and stop levels", 1, {"rigour": 1, "judgement": 1}, "Good. Know your own book before you read the news."),
                  ("Which clients are likely to call", 1, {"rapport": 1}, "Useful. They will call either way, so be ready."),
                  ("Social media for the cause", -1, {"judgement": -1}, "Explanations can wait. Positions cannot.")),
             say("fx", "First call. A macro fund wants to sell a big block of Mexican peso against yen. It is a carry trade they are unwinding."),
             pick("The screen price moves every second. How do you quote them?",
                  ("Quote a wider spread and say why", 2, {"judgement": 1, "rapport": 1}, "Honest and priced for risk. They will remember that."),
                  ("Split it into pieces and work the order", 1, {"rigour": 1, "nerve": 1}, "Careful. Make sure they agree to the timing."),
                  ("Show our normal tight price to win it", -2, {"nerve": 1, "judgement": -2}, "Normal prices on an abnormal day lose money.")),
             say("boss", "Equities are falling and the VIX index briefly jumped above 60. Sales says a client wants to know if we are panicking."),
             pick("What do you tell the client?",
                  ("Liquidity is thin, we are open and pricing", 1, {"rapport": 1, "judgement": 1}, "Calm and factual. That is the job."),
                  ("Give a firm view on where yen ends the week", -1, {"nerve": 1, "judgement": -1}, "Nobody knows that today. Do not promise it."),
                  ("Say nothing until the dust settles", 0, {"rapport": -1}, "Silence makes clients call someone else.")),
             say("fx", "Now look at this. A dealer shows EUR six months forward at 1.0960. That looks wrong to me."),
             pick("You have one minute. How do you check the forward?",
                  ("Price it from spot and the two interest rates", 2, {"rigour": 2}, "Exactly. Interest rate parity first, opinions later."),
                  ("Trade it quickly before they fix the quote", -1, {"nerve": 2, "rigour": -2}, "Fast, but you do not know yet whether it is cheap."),
                  ("Ask another dealer for their price", 0, {"rapport": 1}, "Useful, but you should know the fair price yourself.")),
             say("boss", "Work it out properly. If the quote is off, we trade it. If not, we leave it."),
         ],
         "task": {"kind": "case", "id": "rt-fx", "brief": "Price the forward from covered interest parity and decide whether to trade the dealer's quote."}},
        {"id": "rt-e3", "title": "The Gilt Spiral", "tagline": "Pension funds need cash by tomorrow morning.",
         "scene": "swap-call", "cast": [ELENA, SAM],
         "event": ev("UK gilt market crisis", "September 2022", [
             "Gilt yields rose very fast after the UK government's fiscal statement on 23 September 2022.",
             "Leveraged liability-driven investment (LDI) funds used by pension schemes faced large margin calls and had to sell gilts.",
             "The Bank of England intervened on 28 September and bought £19.3 billion of gilts by 14 October.",
         ], [("Bank of England, gilt market case study", "https://www.bankofengland.co.uk/quarterly-bulletin/2023/2023/financial-stability-buy-sell-tools-a-gilt-market-case-study"),
             ("Bank of England, letter on the LDI operation", "https://www.bankofengland.co.uk/-/media/boe/files/letter/2022/october/letter-from-jon-cunliffe-ldi-5-october-2022.pdf")]),
         "beats": [
             say("peer", "{name}, a pension client's LDI manager is on the line. They have a margin call and want to unwind a swap."),
             say("boss", "Everyone is a seller of long gilts today. Be fair and be fast, but know your number."),
             pick("The client asks you to 'just do it at mid' to help them out.",
                  ("Explain the price you can show and why", 2, {"judgement": 1, "rapport": 1}, "Honest and clear. They will trust the next price too."),
                  ("Agree to mid to keep them happy", -2, {"rapport": 2, "judgement": -2}, "Kind, and it loses the bank money on a day it cannot afford to."),
                  ("Refuse to trade until things calm down", -1, {"nerve": -1}, "They need cash now. Walking away is not neutral either.")),
             say("boss", "Value it properly from today's curve. I want to know who pays whom before the call ends."),
         ],
         "task": {"kind": "case", "id": "rt-swap", "brief": "Bootstrap today's curve and value the swap the client wants to unwind."}},
        {"id": "rt-e4", "title": "Breakeven Night", "tagline": "The CPI print is tomorrow. Nominals or linkers?",
         "scene": "rates-desk", "cast": [JONAS, ELENA], "event": None,
         "beats": [
             say("fx", "{name}, the economist says 2.9% inflation. The market is pricing less. Who is right?"),
             pick("Before you trade, what do you do first?",
                  ("Work out the breakeven the market is pricing", 2, {"rigour": 2}, "Good. Know what is priced before you disagree with it."),
                  ("Trust the economist and buy linkers now", -1, {"nerve": 1, "judgement": -1}, "Maybe right, but you do not yet know what you are betting against.")),
             say("boss", "Show me the number and your call. One line."),
         ],
         "task": {"kind": "case", "id": "rt-inflation", "brief": "Compute breakeven inflation and choose between nominal and inflation-linked bonds."}},
    ],
    "ib-analyst": [
        {"id": "ib-e1", "title": "First Pitch", "tagline": "Your first fairness committee, and the offer looks low.",
         "scene": "mna-board", "cast": [DANIEL, MAYA], "event": None,
         "beats": [
             say("boss", "Welcome to the team, {name}. Tonight you build the comps page for Evergreen."),
             say("peer", "Tip: the committee checks every multiple. Make sure each one ties to a source."),
             pick("It is 11pm. Maya offers to check your page before it goes to Daniel.",
                  ("Yes, thank you, a second pair of eyes", 1, {"rapport": 1, "rigour": 1}, "Smart. Errors found at 11pm are cheaper than errors found at 9am."),
                  ("No, I want Daniel to see it's all mine", -1, {"nerve": 1, "rapport": -1}, "Ownership is good. Pride before a check is not.")),
             say("boss", "Is 24.00 inside the range or not?"),
         ],
         "task": {"kind": "case", "id": "ib-fair", "brief": "Value Evergreen from peer multiples and judge the 24.00 offer."}},
        {"id": "ib-e2", "title": "Level Up", "tagline": "A record deal, a regulator in the way, and a premium to justify.",
         "scene": "mna-board", "cast": [DANIEL, MAYA],
         "event": ev("Microsoft buys Activision Blizzard", "January 2022 to October 2023", [
             "Microsoft agreed to buy Activision Blizzard for $68.7 billion in January 2022, paying $95 a share in cash.",
             "The UK competition regulator blocked the deal in April 2023, then cleared a restructured version.",
             "Microsoft completed the purchase on 13 October 2023.",
         ], [("Reuters, timeline of the Activision deal", "https://www.reuters.com/markets/deals/microsoft-activision-ubisoft-deal-helps-win-britains-nod-2023-10-13/"),
             ("BBC, Microsoft completes Activision takeover", "https://www.bbc.com/news/business-67080391")]),
         "beats": [
             say("boss", "{name}, big tech deals are taking a year or more to clear. Our client wants to bid anyway, at a premium."),
             say("peer", "The board will ask one thing: do synergies pay for the premium?"),
             pick("The client CEO says 'synergies are huge, just put a big number in'.",
                  ("Build synergies line by line, with costs to achieve", 2, {"rigour": 2, "judgement": 1}, "That is what holds up in a board room."),
                  ("Use the CEO's number to keep them happy", -2, {"rapport": 1, "judgement": -2}, "If it cannot be defended, it will be torn apart.")),
             pick("Maya asks if you can stay late to help her with the regulatory timeline slides.",
                  ("Yes, we finish together", 1, {"rapport": 2}, "Teams that help each other get staffed together again."),
                  ("No, my model comes first", 0, {"rigour": 1, "rapport": -1}, "Fair, but say when you can help.")),
         ],
         "task": {"kind": "case", "id": "ib-premium", "brief": "Value the synergies after costs and compare them with the premium."}},
        {"id": "ib-e3", "title": "All Stock, No Panic", "tagline": "The board wants to pay in shares. Who ends up owning what?",
         "scene": "mna-board", "cast": [DANIEL, MAYA], "event": None,
         "beats": [
             say("boss", "{name}, the chair wants a stock deal at a 30% premium. I need the ownership split before lunch."),
             pick("The chair asks for a 'rough guess' on the call before you have run it.",
                  ("Give a range and say you'll confirm in ten minutes", 2, {"judgement": 2}, "Exactly right. Fast and honest."),
                  ("Give a precise number off the top of your head", -1, {"nerve": 1, "rigour": -2}, "Precise and wrong is the worst combination.")),
         ],
         "task": {"kind": "case", "id": "ib-stock", "brief": "Set the exchange ratio and work out the ownership split."}},
        {"id": "ib-e4", "title": "Control Premium", "tagline": "Is the target cheap against what buyers paid before?",
         "scene": "mna-board", "cast": [DANIEL, MAYA], "event": None,
         "beats": [
             say("peer", "{name}, the client thinks the target is a bargain. Daniel wants EV and the precedents page."),
             pick("You find one precedent deal that makes the case look much better. Include it?",
                  ("Include all relevant deals, good and bad", 2, {"judgement": 2, "rigour": 1}, "Cherry-picking gets found out."),
                  ("Lead with the flattering one", -2, {"judgement": -2}, "Bankers who shade the facts lose clients.")),
         ],
         "task": {"kind": "case", "id": "ib-precedents", "brief": "Bridge to enterprise value and place the target against precedent deals."}},
    ],
    "equity-research": [
        {"id": "er-e1", "title": "Chips, Spies and a Board Meeting", "tagline": "Headlines are moving a chip stock. What do you write?",
         "scene": "research", "cast": [SOFIA], "event": ev("Nvidia's governance crisis", "October to December 2026", [
             "In late October 2026 the New York Times reported US officials' concerns about Nvidia CEO Jensen Huang's relationship with a former executive of Megaspeed, a Singapore company suspected of diverting Nvidia chips to China. China denied the spying allegations.",
             "Huang resigned on 12 November and the board reinstated him on 23 November; the shares jumped 33% that day.",
             "On 4 December Nvidia delayed its quarterly filing and disclosed material weaknesses in internal controls.",
             "The Justice Department said it had no evidence that Huang broke the law.",
         ], [("Reuters, timeline of the Nvidia scandal", "https://www.reuters.com/world/china/how-nvidia-ceo-jensen-huang-got-entangled-china-chip-spy-scandal-2026-12-16/"),
             ("AP, Megaspeed indictment", "https://www.theglobeandmail.com/investing/markets/indices/DOWT/pressreleases/9190126/chinese-ceo-working-on-behalf-of-megaspeed-diverted-nvidia-ai-chips-to-china-us-indictment-alleges/"),
             ("Britannica, the Nvidia scandal", "https://www.britannica.com/event/NVIDIA-scandal")]),
         "beats": [
             say("boss", "{name}, every client is calling about the chip story. They want our view by the open."),
             pick("A source on a chat group says they have 'inside info' on what the board will do.",
                  ("Ignore it. We only use public, confirmed information", 3, {"judgement": 2, "rigour": 1}, "Correct, and it keeps you out of a compliance interview."),
                  ("Ask them what they know, just to be safe", -3, {"judgement": -3}, "That is how careers end. Never trade on or seek inside information.")),
             pick("How do you frame the note?",
                  ("Separate what is filed from what is reported, then price the governance risk", 2, {"rigour": 2}, "That is research. Facts first, then the valuation impact."),
                  ("Lead with the most dramatic headline", -1, {"rapport": 1, "judgement": -2}, "Clicks are not a rating.")),
             say("boss", "Run the peer multiples. If governance risk deserves a discount, show me how much."),
         ],
         "task": {"kind": "problem", "id": "comps", "brief": "Compute peer multiples and value the company from them."}},
    ],
    "credit-analyst": [
        {"id": "cr-e1", "title": "Family Office Friday", "tagline": "One client, many banks, and nobody sees the whole position.",
         "scene": "credit-committee", "cast": [PRIYA], "event": ev("Archegos defaults", "March 2021", [
             "Archegos Capital Management, a family office, defaulted on its prime brokers in March 2021.",
             "Credit Suisse lost about $5.5 billion. Its own board report called it a fundamental failure of management and controls.",
         ], [("Credit Suisse Special Committee report on Archegos (SEC filing)", "https://www.sec.gov/Archives/edgar/data/1053092/000137036821000064/a210729-ex992.htm")]),
         "beats": [
             say("boss", "{name}, a borrower's positions are far bigger than their margin. Pricing committee is at 3pm."),
             pick("A senior banker says the client is 'too important' to reprice.",
                  ("Price the risk the numbers show", 3, {"judgement": 2, "nerve": 1}, "That is the whole job. Be the one who says it."),
                  ("Leave it, they know the client better", -2, {"rapport": 1, "judgement": -2}, "Every big credit loss starts with that sentence.")),
         ],
         "task": {"kind": "case", "id": "cr-book", "brief": "Compute expected loss for each loan and pick the one to reprice."}},
    ],
    "restructuring": [
        {"id": "rx-e1", "title": "The Weekend Deal", "tagline": "One weekend, one rescue, and bondholders who lost everything.",
         "scene": "pe-ic", "cast": [VICTOR], "event": ev("UBS takes over Credit Suisse", "19 March 2023", [
             "On 19 March 2023 UBS agreed to buy Credit Suisse for about CHF 3 billion in shares, in a deal arranged by Swiss authorities.",
             "About CHF 16 billion of Credit Suisse's AT1 bonds were written down to zero, while shareholders received UBS shares.",
         ], [("BIS, when AT1 instruments absorb losses before equity", "https://www.bis.org/publications/fsi-brief-21-upside-down-when-at1-instruments-absorb-losses-equity.pdf"),
             ("Reuters, investors react to the Credit Suisse rescue", "https://www.reuters.com/markets/credit-suisse-shares-slump-over-61-premarket-trading-after-ubs-deal-2023-03-20/")]),
         "beats": [
             say("boss", "{name}, this weekend showed that who gets paid depends on the documents, not on assumptions."),
             pick("A creditor asks you to 'confirm' they rank ahead of equity without checking the terms.",
                  ("Read the terms before answering", 2, {"rigour": 2}, "Always. The fine print decided billions that weekend."),
                  ("Say yes, debt always ranks first", -2, {"judgement": -2}, "Not always, as that weekend proved.")),
             say("boss", "Our own client: does it make it through next year without drawing the revolver?"),
         ],
         "task": {"kind": "case", "id": "rx-liquidity", "brief": "Link next year's statements and check whether cash runs out."}},
    ],
    "market-risk": [
        {"id": "mr-e1", "title": "Ninety Minutes of Nickel", "tagline": "A price doubles before breakfast. Are the desks really hedged?",
         "scene": "rates-desk", "cast": [GRACE], "event": ev("LME nickel squeeze", "8 March 2022", [
             "On 8 March 2022 the LME nickel price more than doubled to over $100,000 a tonne within hours.",
             "The LME suspended trading and cancelled that morning's trades. The FCA later fined the LME £9.2 million over its systems and controls.",
         ], [("Reuters, LME halts nickel trading", "https://www.reuters.com/business/lme-suspends-nickel-trading-day-after-prices-see-record-run-2022-03-08/"),
             ("FCA, enforcement action against the LME", "https://www.fca.org.uk/news/press-releases/first-fca-enforcement-action-and-fine-against-recognised-investment-exchange")]),
         "beats": [
             say("boss", "{name}, markets can gap far past any stress test. Check every desk that says it is flat."),
             pick("The rates desk head says 'we are hedged, trust me'.",
                  ("Thank them, then check the DV01 yourself", 2, {"rigour": 2, "nerve": 1}, "Trust, then verify. That is risk management."),
                  ("Take their word for it", -2, {"rapport": 1, "rigour": -2}, "Risk exists to check, not to agree.")),
         ],
         "task": {"kind": "case", "id": "mr-hedge", "brief": "Compute the desk's DV01 and size the right hedge."}},
    ],
}


ART_POOL = ("daniel", "sofia", "priya", "victor", "grace", "elena")
PILOT_SCENE = {"trader": "rates-desk", "banker": "mna-board", "analyst": "research", "advisor": "credit-committee"}
# Each scene is a real photograph; credits live in frontend/lib/photos.ts. Every episode has its own photo,
# and episodes based on real events show the real place.
EPISODE_PHOTO = {"rt-e1": "svb", "rt-e2": "bank-of-japan", "rt-e3": "bank-of-england", "rt-e4": "supermarket", "cr-e1": "hudson-yards",
                 "ib-e1": "mna-board", "ib-e2": "boardroom-dark", "ib-e3": "meeting-laptops", "ib-e4": "presentation", "er-e1": "nvidia-hq",
                 "private-equity-e1": "pe-ic", "corp-dev-fpa-e1": "fpa", "project-finance-e1": "solar", "valuation-advisory-e1": "valuation",
                 "lev-fin-e1": "credit-committee", "rx-e1": "open-office", "mr-e1": "lme", "asset-management-e1": "canary-wharf",
                 "fx-trader-e1": "fx-desk", "commodities-trader-e1": "energy", "equity-trader-e1": "nyse"}


def _pilot(career, case, sim) -> dict:
    """A first episode for careers without written ones, built from their first case."""
    kind = (career.character or {}).get("kind", "")
    art = ART_POOL[sum(map(ord, career.id)) % len(ART_POOL)]
    boss = {"id": "boss", "art": art, "name": sim["md"].split(",")[0], "role": sim["md"].split(", ")[-1], "look": career.character}
    msgs = [m for _, m in sim.get("messages", [])]
    beats = [say("boss", msgs[0] if msgs else "{name}, welcome to the team.")]
    beats.append(pick("Your first week. What do you do first?",
                      ("Ask what good looks like, then start", 2, {"judgement": 1, "rapport": 1}, "Good instinct. Clear goals save days."),
                      ("Start building straight away", 0, {"nerve": 1}, "Energy is good. Check direction early."),
                      ("Wait until someone gives you detail", -1, {"nerve": -1}, "Take the first step yourself next time.")))
    beats += [say("boss", m) for m in msgs[1:2]]
    return {"id": f"{career.id}-e1", "title": "Day One", "tagline": case.title, "scene": PILOT_SCENE.get(kind, "pe-ic"), "cast": [boss], "event": None,
            "beats": beats, "task": {"kind": "case", "id": case.id, "brief": case.question}}


def season(career_id: str) -> list[dict]:
    from corpus.careers.catalog import BY_ID, SIM
    c = BY_ID[career_id]
    eps = EPISODES.get(career_id) or [_pilot(c, c.cases[0], SIM.get(c.cases[0].id, {}))]
    from corpus.careers.catalog import IMAGES
    out = []
    for i, e in enumerate(eps):
        sc = e.get("scene", "")
        img = f"/photos/{EPISODE_PHOTO[e['id']]}.jpg" if e["id"] in EPISODE_PHOTO else f"/photos/{sc}.jpg" if sc else IMAGES.get(e["task"]["id"], "")
        out.append({**e, "n": i + 1, "image": img, "cover": img})
    return out
