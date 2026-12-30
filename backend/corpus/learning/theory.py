"""Theory before the sheet: for every concept, the idea in plain words, where the formula comes from,
a worked example whose numbers are computed here, the mistakes people make, and recall questions
that must be answered before the analysis opens.

The module also carries rebalanced answer options for the analysis and quiz questions in
reasoning.py, so that the right answer cannot be spotted by length. The right answer stays first in
each list (the server shuffles before showing). Worked-example numbers are never typed by hand:
each step is a function of the inputs, evaluated in code.
"""

from __future__ import annotations

import math

from corpus.learning.reasoning import Q


def S(key, label, fn, fmt="num"):  # noqa: N802 - a worked-example step
    return (key, label, fn, fmt)


def T(idea, build, example, pitfalls, recall, rebalance):  # noqa: N802
    return {"idea": idea, "build": build, "example": example, "pitfalls": pitfalls, "recall": recall, "rebalance": rebalance}


def E(setup, inputs, steps, close):  # noqa: N802
    return {"setup": setup, "inputs": inputs, "steps": steps, "close": close}


THEORY: dict[str, dict] = {
    "margin": T(
        ["A margin answers one question: of every dollar a customer pays, how much is left after a particular layer of cost.",
         "Gross margin stops at the direct cost of the goods or services sold, so it measures pricing power and production efficiency before overheads, interest and tax.",
         "Because it is a share of revenue, it compares a small firm with a large one and this year with last year."],
        ["Start from the income statement: revenue less cost of sales is gross profit, an amount in dollars.",
         "An amount grows with size, so divide by revenue to get a share: gross margin = gross profit / revenue.",
         "The change in margin between years is a difference of two shares, reported in percentage points, not a percent change."],
        E("A retailer sells 500 of goods that cost 320 to buy. Next year it sells 560 of goods that cost 370.",
          {"r1": 500, "c1": 320, "r2": 560, "c2": 370},
          [S("gp1", "Gross profit, year 1", lambda v: v["r1"] - v["c1"]), S("gm1", "Gross margin, year 1", lambda v: v["gp1"] / v["r1"], "pct"),
           S("gp2", "Gross profit, year 2", lambda v: v["r2"] - v["c2"]), S("gm2", "Gross margin, year 2", lambda v: v["gp2"] / v["r2"], "pct"),
           S("d", "Change in margin (percentage points)", lambda v: (v["gm2"] - v["gm1"]) * 100, "num")],
          "Gross profit rose, yet the margin fell: costs grew faster than sales. That is the signal a margin shows and an amount hides."),
        ["Reporting the change as a percent of the old margin instead of in percentage points.",
         "Using net income: it mixes in overheads, interest and tax, so it no longer isolates production economics.",
         "Comparing gross margins across industries with very different cost structures, such as software and grocery."],
        [Q("Revenue grows 10% and cost of sales grows 15%. Gross margin", ["Falls, because costs grew faster than the sales they produced",
           "Rises, because revenue is larger and fixed overheads are spread", "Stays the same, because both lines grew in the same direction"], 0,
           "The margin is gross profit over revenue; when cost of sales outgrows revenue, the share left over shrinks."),
         Q("A margin moves from 38% to 36%. The right way to state the change is", ["Down 2 percentage points, a difference of two shares",
           "Down 2 percent, measured against the old margin", "Down 5.3 percentage points, the relative change"], 0,
           "Shares are compared by difference, in percentage points; 5.3% is the relative change, a different statistic.")],
        {"frame": ["How much of each sales dollar is left after the direct cost of making the product", "How much cash the company collected from its customers during the year",
                   "How fast revenue grew compared with the same period in the previous year"],
         "choose": ["(Revenue - cost of sales) / revenue", "(Net income - tax) / revenue", "Cost of sales / gross profit"],
         "q0": ["Input costs or discounting grew faster than sales", "Overheads grew faster than sales in the year", "Interest costs rose on new borrowing this year"],
         "q1": ["Margins remove the effect of company size", "Margins already include operating cash flow", "Gross profit is not audited at most firms"],
         "q2": ["40 cents of each sales dollar remain after cost of sales", "40 cents of each profit dollar go to cost of sales", "The firm earns 40 cents a year per dollar of assets"]}),

    "cash-bridge": T(
        ["Profit and cash differ because accounting records revenue when it is earned and costs when they are incurred, not when cash moves.",
         "Free cash flow is the cash the business throws off after paying for the investment it needs to keep going, so it is what lenders and owners can actually be paid."],
        ["Begin with operating cash flow: net income, plus non-cash charges such as depreciation, less cash absorbed by working capital.",
         "Subtract capital expenditure, the cash spent on the assets the business needs to keep operating and growing.",
         "What remains, before any interest, dividends or buybacks, is free cash flow to capital providers."],
        E("A firm earns net income of 120 with depreciation of 40. Receivables and inventory absorb 35 of cash, and it spends 70 on equipment.",
          {"ni": 120, "da": 40, "wc": 35, "capex": 70},
          [S("cfo", "Operating cash flow", lambda v: v["ni"] + v["da"] - v["wc"]), S("fcf", "Free cash flow", lambda v: v["cfo"] - v["capex"]),
           S("conv", "Cash conversion (FCF / net income)", lambda v: v["fcf"] / v["ni"], "pct")],
          "Only about half of profit became free cash: working capital and investment absorbed the rest."),
        ["Adding depreciation back twice, once to net income and again to operating cash flow.",
         "Subtracting dividends or buybacks: they are uses of free cash flow, not part of it.",
         "Treating a rise in receivables as a source of cash; it is a use."],
        [Q("Inventory rises by 50 while profit is flat. Operating cash flow", ["Falls by 50, because cash was turned into stock",
           "Rises by 50, because the firm owns more assets", "Is unchanged, because inventory is not an expense yet"], 0,
           "Buying stock uses cash before it reaches the income statement, so working capital absorbs cash."),
         Q("Why is depreciation added back to net income?", ["It lowered profit without any cash leaving this year",
           "It is a cash inflow from selling worn-out assets", "It is a tax payment that is refunded at year end"], 0,
           "The cash left when the asset was bought; depreciation spreads that cost over its life.")],
        {"frame": ["Cash generated by operations after reinvestment, available to capital providers", "Net income after all expenses, interest and tax for the year",
                   "The change in the cash balance between the two balance sheet dates"],
         "choose": ["Operating cash flow - capital expenditure", "Net income + depreciation and amortisation", "Revenue - operating expenses - dividends"],
         "q0": ["Receivables and inventory are absorbing cash", "Depreciation charges fell compared with last year", "Share buybacks used up more of the year's cash"],
         "q1": ["Capex keeps the business running; dividends are a choice of how to use free cash", "Dividends are tax deductible, so they are already counted in profit",
                "Capex is a non-cash charge, so it has to be removed from operating cash"],
         "q2": ["It reduced profit without using cash this period", "It is a cash inflow from the sale of old assets", "It is a tax that the firm pays later in cash"]}),

    "rollforward": T(
        ["A balance sheet line is a stock measured at a date; the cash flow statement records flows over the period between two dates.",
         "Every stock obeys the same identity: closing equals opening plus what came in less what went out. If it does not tie, a flow is missing."],
        ["Take opening cash from last year's balance sheet.",
         "Add the three flows from the cash flow statement: operating, investing and financing, plus any effect of exchange rates on cash held abroad.",
         "The result must equal closing cash on this year's balance sheet; any gap is the size of a missing or misclassified flow."],
        E("Opening cash is 210. Operations generate 95, investing uses 60, financing uses 30, and currency moves reduce cash held abroad by 4.",
          {"o": 210, "cfo": 95, "cfi": -60, "cff": -30, "fx": -4},
          [S("net", "Net change in cash", lambda v: v["cfo"] + v["cfi"] + v["cff"] + v["fx"]), S("close", "Closing cash", lambda v: v["o"] + v["net"])],
          "If the balance sheet showed 215, the 4 of currency effect would be the first suspect: it is the line people forget."),
        ["Leaving out the effect of exchange rates on cash.",
         "Starting from net income: profit is not cash, so it cannot be the opening of a cash roll-forward.",
         "Using restricted cash on one side and unrestricted cash on the other."],
        [Q("Revenue on the income statement is", ["A flow measured over the period", "A stock measured at the year-end date", "A balance carried forward to next year"], 0,
           "Income statement lines are flows; balance sheet lines are stocks."),
         Q("A cash roll-forward is short by exactly the currency line. The most likely cause is", ["Cash held abroad was revalued and the effect was left out",
           "The tax rate changed and deferred tax was not updated", "Net income was used in place of operating cash flow"], 0,
           "The effect of exchange rates on cash is reported separately and often missed.")],
        {"frame": ["Reconcile opening and ending balances through the flows in between", "Forecast next year's closing balance from this year's growth",
                   "Value the cash the company holds at today's interest rates"],
         "choose": ["Opening cash + operating + investing + financing flows = closing cash", "Closing cash - net income - depreciation = opening cash",
                    "Average of opening and closing cash = cash used in the year"],
         "q0": ["A missing flow such as FX on cash or a reclassification", "A change in the tax rate applied to this year's profit", "A change in the share price between the two dates"],
         "q1": ["A flow over a period", "A stock at a date", "A balance carried over"],
         "q2": ["Both sides come from different statements and must agree", "It uses market prices, which are checked by the exchange", "It forecasts next year, which can then be compared with actuals"]}),

    "days": T(
        ["Working capital balances become easier to judge when you turn them into days of activity: how long cash sits in each stage.",
         "The cash conversion cycle is the time between paying suppliers and collecting from customers. The longer it is, the more cash the business must finance."],
        ["Receivable days (DSO) = receivables / revenue x 365: how long customers take to pay.",
         "Inventory days (DIO) = inventory / cost of sales x 365: how long goods sit before they are sold. Inventory is at cost, so it is matched with cost of sales.",
         "Payable days (DPO) = payables / cost of sales x 365: how long the firm takes to pay its suppliers.",
         "Cycle = DSO + DIO - DPO. Payables finance the firm, so they are subtracted."],
        E("Revenue is 730 and cost of sales 438. Receivables are 80, inventory 60 and payables 48.",
          {"rev": 730, "cogs": 438, "ar": 80, "inv": 60, "ap": 48},
          [S("dso", "Receivable days", lambda v: v["ar"] / v["rev"] * 365), S("dio", "Inventory days", lambda v: v["inv"] / v["cogs"] * 365),
           S("dpo", "Payable days", lambda v: v["ap"] / v["cogs"] * 365), S("ccc", "Cash conversion cycle (days)", lambda v: v["dso"] + v["dio"] - v["dpo"])],
          "Cash is tied up for 50 days between paying for goods and collecting for them."),
        ["Dividing inventory or payables by revenue: both are carried at cost.",
         "Adding payable days instead of subtracting them.",
         "Using year-end balances for a seasonal business without noting that the year-end is unusual."],
        [Q("Payable days rise from 30 to 45 with everything else flat. The cycle", ["Shortens by 15 days, as suppliers fund more of the business",
           "Lengthens by 15 days, as the firm owes its suppliers more", "Is unchanged, as payables are not part of operations"], 0,
           "Payables are subtracted: paying suppliers later frees cash."),
         Q("Why is inventory divided by cost of sales rather than revenue?", ["Inventory is carried at cost, so it is matched with a cost flow",
           "Revenue includes tax, so it would overstate the days", "Cost of sales is smaller, so the days look more favourable"], 0,
           "Matching a cost balance with a cost flow keeps the units consistent.")],
        {"frame": ["How many days cash is tied up between paying suppliers and collecting from customers", "How profitable the firm is on each product line it sells over a full year",
                   "How much inventory the firm holds in dollars on the balance sheet at year end"],
         "choose": ["DSO + DIO - DPO, each balance / annual flow x 365", "DSO + DIO + DPO, each balance / revenue x 365", "Current assets / current liabilities x 365"],
         "q0": ["Inventory is carried at cost, so match it with a cost flow", "Revenue is often not reported for each product line", "It makes the number of days look smaller and safer"],
         "q1": ["Suppliers finance the business before customers pay", "The firm cannot pay its debts and is insolvent", "Inventory on the balance sheet has turned negative"],
         "q2": ["Lower, as cash sits in receivables", "Higher, as sales are recognised sooner", "Unchanged, as revenue has not moved"]}),

    "dupont": T(
        ["Return on equity can be high for three very different reasons: the firm earns a lot on each sale, it sells a lot per dollar of assets, or it uses a lot of debt.",
         "DuPont separates these, so you can see whether a high ROE comes from the business or from leverage."],
        ["ROE = net income / equity. Multiply and divide by revenue and by assets, which changes nothing.",
         "Regroup: (net income / revenue) x (revenue / assets) x (assets / equity).",
         "These are net margin, asset turnover and the equity multiplier. Revenue and assets cancel, so the product equals ROE exactly."],
        E("A firm has net income of 60, revenue of 800, total assets of 1,000 and equity of 400.",
          {"ni": 60, "rev": 800, "ta": 1000, "eq": 400},
          [S("m", "Net margin", lambda v: v["ni"] / v["rev"], "pct"), S("t", "Asset turnover", lambda v: v["rev"] / v["ta"], "x"),
           S("em", "Equity multiplier", lambda v: v["ta"] / v["eq"], "x"), S("roe", "ROE as the product", lambda v: v["m"] * v["t"] * v["em"], "pct")],
          "A 7.5% margin and 0.8x turnover give a modest 6% return on assets; leverage of 2.5x lifts it to 15% on equity."),
        ["Adding the three components instead of multiplying them.",
         "Calling a high ROE good without asking how much of it is leverage.",
         "Mixing averages and year-end balances across the three ratios."],
        [Q("Two firms earn the same ROE. Firm A's equity multiplier is 4, firm B's is 1.5. A's ROE", ["Depends more on borrowing, so it is riskier",
           "Comes from a better business model than B's", "Is safer, because lenders have checked the firm"], 0,
           "The same ROE built on more leverage is more exposed when profits fall."),
         Q("Why does the DuPont product equal ROE exactly?", ["Revenue and assets cancel when the ratios are multiplied",
           "Tax and interest are left out of each of the ratios", "The ratios are averaged, so rounding errors disappear"], 0,
           "It is an identity: each intermediate term appears once on top and once below.")],
        {"frame": ["Which driver explains return on equity: margin, asset turnover or leverage", "Whether the stock is cheap compared with similar listed companies",
                   "How much cash the business generated after paying for investment"],
         "choose": ["Net margin x asset turnover x equity multiplier", "Net margin + asset turnover + equity multiplier", "Return on assets - cost of debt x debt to equity"],
         "q0": ["More dependent on leverage and riskier", "Better quality, as lenders approved it", "Identical in risk to firm B's return"],
         "q1": ["Revenue generated per dollar of assets", "Profit earned per dollar of revenue", "Debt carried per dollar of equity"],
         "q2": ["Revenue and assets cancel in the product", "It is an approximation that is close enough", "Tax is ignored, so the ratios line up"]}),

    "quality": T(
        ["Earnings quality asks whether reported profit is backed by cash. Accruals are the part of profit that has not yet turned into cash.",
         "Accruals are normal, but large and persistent ones are a warning: profit can be pulled forward through receivables, inventory or optimistic estimates."],
        ["Accruals = net income - operating cash flow: the profit that did not arrive as cash.",
         "Scale by average total assets so firms of different sizes can be compared.",
         "A ratio near zero or below means cash keeps up with profit; a high positive ratio means profit is running ahead of cash."],
        E("Net income is 150 and operating cash flow 90. Total assets were 1,100 at the start of the year and 1,300 at the end.",
          {"ni": 150, "cfo": 90, "a0": 1100, "a1": 1300},
          [S("acc", "Accruals", lambda v: v["ni"] - v["cfo"]), S("avg", "Average total assets", lambda v: (v["a0"] + v["a1"]) / 2),
           S("ratio", "Accrual ratio", lambda v: v["acc"] / v["avg"], "pct")],
          "Five percent of assets in accruals in one year deserves a look at receivables and inventory."),
        ["Reading one year in isolation: accruals reverse, so look at several years.",
         "Using year-end assets for a fast-growing firm, which understates the ratio.",
         "Treating negative accruals as a problem; they usually mean strong cash generation."],
        [Q("Receivables jump while cash collected is flat. Accruals", ["Rise, because profit is booked before the cash arrives",
           "Fall, because the firm has more assets to collect", "Stay flat, because receivables are not part of profit"], 0,
           "Revenue on credit raises profit and receivables but not cash."),
         Q("An accrual ratio below zero usually means", ["Operating cash flow is larger than reported profit",
           "The firm made a loss and must be investigated", "Assets fell, so the ratio cannot be compared"], 0,
           "Cash ahead of profit is the reassuring direction.")],
        {"frame": ["How much of profit is backed by operating cash rather than accruals", "Whether revenue grew faster than costs over the last year",
                   "Which tax rate the company paid on its reported profit"],
         "choose": ["(Net income - operating cash flow) / average total assets", "(Operating cash flow - capex) / average total assets", "Net income / revenue, compared with last year"],
         "q0": ["Profit is running ahead of cash, a warning sign", "Strong cash generation compared with profit", "Low debt, since accruals are paid off"],
         "q1": ["An increase in receivables", "Cash paid out to suppliers", "Dividends paid to shareholders"],
         "q2": ["To compare firms of different sizes", "Because assets are mostly held as cash", "Because accounting regulation requires it"]}),

    "credit-metrics": T(
        ["A lender cares about two things: how big the debt is relative to what the business earns, and whether earnings cover the interest comfortably.",
         "Leverage measures the first, coverage the second. Together they decide ratings, covenants and how much more a firm can borrow."],
        ["EBITDA is earnings before interest, tax, depreciation and amortisation: a rough measure of cash earnings available to lenders.",
         "Leverage = debt / EBITDA: how many years of EBITDA the debt represents. Net leverage subtracts cash.",
         "Coverage = EBITDA / interest: how many times earnings cover the interest bill."],
        E("A borrower has debt of 900, cash of 150, EBITDA of 300 and interest expense of 54.",
          {"d": 900, "c": 150, "e": 300, "i": 54},
          [S("lev", "Gross leverage (x)", lambda v: v["d"] / v["e"], "x"), S("net", "Net leverage (x)", lambda v: (v["d"] - v["c"]) / v["e"], "x"),
           S("cov", "Interest coverage (x)", lambda v: v["e"] / v["i"], "x")],
          "Three turns of leverage and about 5.6x coverage is a typical BB-style profile."),
        ["Using net income for coverage: it is after interest, so it understates what is available to pay interest.",
         "Comparing gross leverage for one firm with net leverage for another.",
         "Forgetting that a covenant is tested on a defined EBITDA that may include adjustments."],
        [Q("EBITDA falls 25% and debt is unchanged. Leverage", ["Rises by a third, because the denominator shrank",
           "Rises by 25%, because it moves one for one with EBITDA", "Is unchanged, because the debt did not change"], 0,
           "Dividing by 0.75 of the old EBITDA multiplies leverage by 1.33."),
         Q("Why is coverage measured on EBITDA rather than net income?", ["EBITDA is before interest, so it shows what can pay the interest",
           "Net income is not audited, while EBITDA always is", "EBITDA is larger, so the covenant looks more comfortable"], 0,
           "Interest is paid out of earnings before interest.")],
        {"frame": ["Can operating earnings carry the debt and its interest", "What the equity is worth at today's share price",
                   "How fast revenue grows compared with its peers"],
         "choose": ["Debt / EBITDA and EBITDA / interest", "Debt / equity and net income / interest", "P/E ratio and dividend payout ratio"],
         "q0": ["Falls, since interest roughly doubles", "Rises, since debt brings tax savings", "Is unchanged, as rates did not move"],
         "q1": ["It is before interest, so it measures what is available to pay interest", "It is audited, so lenders can trust it more than net income",
                "It is larger than net income, so covenants are easier to meet"],
         "q2": ["Is in breach and lenders gain rights", "Is fine until it reaches 4.0x leverage", "Must issue new equity by law at once"]}),

    "discount": T(
        ["A dollar received later is worth less than a dollar today, because today's dollar could be invested at the required return in the meantime.",
         "Discounting runs compounding backwards: it asks how much you would need to invest today to have the future cash flow."],
        ["Compounding: invest P at rate r for t years and it grows to P x (1 + r)^t.",
         "Reverse it: a cash flow C in year t is worth C / (1 + r)^t today.",
         "A stream of cash flows is worth the sum of each one discounted for its own number of years."],
        E("A project pays 100 at the end of each of the next three years. The required return is 8%.",
          {"c": 100, "r": 0.08},
          [S("p1", "Year 1 present value", lambda v: v["c"] / (1 + v["r"])), S("p2", "Year 2 present value", lambda v: v["c"] / (1 + v["r"]) ** 2),
           S("p3", "Year 3 present value", lambda v: v["c"] / (1 + v["r"]) ** 3), S("pv", "Total present value", lambda v: v["p1"] + v["p2"] + v["p3"])],
          "Three hundred of cash is worth about 258 today; the later payments lose the most."),
        ["Multiplying by (1 + r)^t instead of dividing.",
         "Using simple interest (1 + r x t), which undervalues the effect of time.",
         "Discounting a cash flow paid at the end of year 1 by two periods."],
        [Q("The required return rises from 6% to 9%. Which cash flow loses the most value in percentage terms?", ["The one received in year 10",
           "The one received in year 1", "They all lose the same share"], 0,
           "The discount factor compounds, so distant cash flows are the most sensitive to the rate."),
         Q("A bond paying a 5% coupon is priced to yield 6%. Its price is", ["Below par, because its coupon pays less than the market requires",
           "Above par, because the yield is higher than the coupon", "At par, because coupons are fixed at issue"], 0,
           "Investors pay less than face value to earn the higher yield.")],
        {"frame": ["What future cash flows are worth today at the required rate", "The total of all cash flows added up without any adjustment",
                   "The rate at which the cash flows grow from one year to the next"],
         "choose": ["Sum of C_t / (1 + r)^t", "Sum of C_t x (1 + r)^t", "Sum of C_t / (1 + r x t)"],
         "q0": ["Lose more value than near ones", "Gain value relative to near ones", "Stay unaffected by the change"],
         "q1": ["Its yield is above its coupon", "Its yield is equal to its coupon", "Market interest rates have fallen"],
         "q2": ["The return available on equally risky alternatives", "The rate of inflation expected over the next year", "The rate at which the firm's earnings are growing"]}),

    "wacc": T(
        ["A firm is financed by lenders and owners, and each wants a return for its risk. WACC is the blended return the whole firm must earn to satisfy both.",
         "It is the right rate for cash flows that belong to all capital providers, before any of them is paid."],
        ["Weight each source by its share of the firm's market value: E/V for equity and D/V for debt, where V = E + D.",
         "Equity's cost comes from a model such as CAPM; debt's cost is the yield lenders demand.",
         "Interest is tax deductible, so debt's cost to the firm is r_d x (1 - t). WACC = E/V x r_e + D/V x r_d x (1 - t)."],
        E("Equity is worth 600 and debt 400. The cost of equity is 10%, the pre-tax cost of debt 6%, and the tax rate 25%.",
          {"e": 600, "d": 400, "re": 0.10, "rd": 0.06, "t": 0.25},
          [S("we", "Equity weight", lambda v: v["e"] / (v["e"] + v["d"]), "pct"), S("wd", "Debt weight", lambda v: v["d"] / (v["e"] + v["d"]), "pct"),
           S("rda", "After-tax cost of debt", lambda v: v["rd"] * (1 - v["t"]), "pct"), S("w", "WACC", lambda v: v["we"] * v["re"] + v["wd"] * v["rda"], "pct")],
          "The blended rate sits between the two costs, pulled down by cheap, tax-deductible debt."),
        ["Using book values of equity, which can be far from what investors hold.",
         "Forgetting the tax shield on debt, or applying it to equity as well.",
         "Assuming more debt always lowers WACC: the cost of equity rises as leverage does."],
        [Q("The tax rate falls from 25% to 15%. WACC", ["Rises, because the tax saving on interest shrinks",
           "Falls, because the firm keeps more of its profit", "Is unchanged, because tax affects only net income"], 0,
           "The after-tax cost of debt is r_d x (1 - t), which rises when t falls."),
         Q("Why are market values used for the weights?", ["Investors expect a return on what their claims are worth today",
           "Book values are never reported for listed companies", "Market values are smaller, which gives a lower WACC"], 0,
           "The required return applies to the price an investor could sell the claim for.")],
        {"frame": ["The blended return debt and equity holders require on the firm's assets", "The interest rate the firm pays on its outstanding bank loans",
                   "The dividend yield that shareholders receive at today's price"],
         "choose": ["E/V x r_e + D/V x r_d x (1 - t)", "E/V x r_e x (1 - t) + D/V x r_d", "(r_e + r_d) / 2, adjusted for tax"],
         "q0": ["Investors require returns on what their claims are worth today", "Book values are not reported in the annual accounts of most firms",
                "Market values are smaller, which keeps the weights more stable"],
         "q1": ["No: equity becomes riskier and distress costs rise", "Yes: debt is always cheaper, so WACC keeps falling", "Only for banks, which are regulated to hold debt"],
         "q2": ["Free cash flow to the firm", "Dividends paid to owners", "Net income after interest"]}),

    "dcf": T(
        ["A business is worth the cash it will generate for its capital providers, discounted for time and risk.",
         "Nobody can forecast every year, so a DCF forecasts a few years in detail and then assumes steady growth forever: the terminal value."],
        ["Forecast free cash flow for n years and discount each year at WACC.",
         "For the years after n, assume growth g forever. A perpetuity growing at g is worth FCF_(n+1) / (WACC - g) at the end of year n.",
         "Discount that terminal value back n years and add it to the forecast years: that is enterprise value. Subtract net debt for equity value."],
        E("A firm will generate free cash flow of 100, 110 and 120 over three years, then grow 2% a year forever. WACC is 9%.",
          {"f1": 100, "f2": 110, "f3": 120, "w": 0.09, "g": 0.02},
          [S("pv", "Present value of years 1 to 3", lambda v: v["f1"] / (1 + v["w"]) + v["f2"] / (1 + v["w"]) ** 2 + v["f3"] / (1 + v["w"]) ** 3),
           S("tv", "Terminal value at year 3", lambda v: v["f3"] * (1 + v["g"]) / (v["w"] - v["g"])),
           S("pvtv", "Terminal value discounted to today", lambda v: v["tv"] / (1 + v["w"]) ** 3), S("ev", "Enterprise value", lambda v: v["pv"] + v["pvtv"]),
           S("share", "Share of value from the terminal value", lambda v: v["pvtv"] / v["ev"], "pct")],
          "More than four fifths of the value sits in the years after the forecast, which is why g and WACC deserve the most scrutiny."),
        ["Using FCF in year n instead of year n + 1 in the terminal value.",
         "Forgetting to discount the terminal value back to today.",
         "Choosing g close to WACC, which makes the value explode."],
        [Q("Long-run growth is raised from 2% to 3% with WACC at 9%. The terminal value", ["Rises by about a sixth, because the spread narrows from 7 to 6 points",
           "Rises by 1%, in line with the extra growth rate", "Falls, because higher growth needs more capital reinvested"], 0,
           "Value is inversely proportional to WACC - g, and 7/6 is about 1.17."),
         Q("To go from enterprise value to equity value you", ["Subtract debt and other claims, and add surplus cash",
           "Add debt, because the firm owns the cash it has borrowed", "Divide by the number of shares outstanding before anything"], 0,
           "Enterprise value belongs to all capital providers; lenders are paid first.")],
        {"frame": ["What the operating business is worth from the cash it will generate", "What the business traded for when it was last sold to a buyer",
                   "What its assets are worth at the values shown on the balance sheet"],
         "choose": ["FCF_(n+1) / (WACC - g), discounted n years", "FCF_n x (1 + g) / WACC, discounted n years", "FCF_n / (WACC - g), not discounted to today"],
         "q0": ["Explodes, so g must stay well below WACC", "Falls, because growth needs more capital", "Is unaffected, because WACC absorbs it"],
         "q1": ["The valuation rests mostly on long-run assumptions", "The model is wrong and has to be rebuilt from scratch", "The forecast cash flows must be negative in some years"],
         "q2": ["Subtract net debt and other claims", "Add the debt the firm has borrowed", "Multiply by the number of shares"]}),
}


from corpus.learning.theory2 import THEORY2  # noqa: E402
from corpus.learning.theory3 import THEORY3  # noqa: E402

THEORY.update(THEORY2)
THEORY.update(THEORY3)


def _fmt(v: float, f: str) -> str:
    if f == "pct":
        return f"{v * 100:.2f}%"
    if f == "x":
        return f"{v:.2f}x"
    if f == "num4":
        return f"{v:,.4f}"
    return f"{v:,.2f}"


def worked(ex: dict) -> dict:
    """Evaluate a worked example in code."""
    v = dict(ex["inputs"])
    steps = []
    for key, label, fn, f in ex["steps"]:
        v[key] = fn(v)
        if not math.isfinite(v[key]):
            raise ValueError(f"worked example step {key} is not finite")
        steps.append({"label": label, "value": _fmt(v[key], f)})
    return {"setup": ex["setup"], "steps": steps, "close": ex["close"]}


def public(cid: str) -> dict | None:
    t = THEORY.get(cid)
    if not t:
        return None
    return {"idea": t["idea"], "build": t["build"], "example": worked(t["example"]), "pitfalls": t["pitfalls"],
            "recall": [{"text": q["text"], "options": q["options"]} for q in t["recall"]]}


def apply_rebalance(concepts: dict) -> None:
    """Swap in options rewritten so that length does not reveal the answer. The right answer stays at
    its original index (always 0 in reasoning.py)."""
    for cid, t in THEORY.items():
        c = concepts.get(cid)
        if not c:
            continue
        for slot, opts in t["rebalance"].items():
            q = c["frame"] if slot == "frame" else c["choose"] if slot == "choose" else c["quiz"][int(slot[1:])]
            if len(opts) != len(q["options"]):
                raise ValueError(f"{cid}.{slot}: option count changed")
            q["options"] = opts
