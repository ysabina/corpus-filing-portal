# Corpus: a plan for harder, more accurate, less generic learning

26 December 2026

## Summary

Corpus is fast to progress through because it rewards filling in cells, not thinking. One problem plus one case makes you an Analyst, and most problems hand you the formula. Difficulty follows how much a company discloses, not how hard the reasoning is. 70% of problems use fictional companies. A good share of the story content (episodes, profiles, drills) was written by me without a source behind it.

This plan rebuilds the ladder around what working analysts actually produce: models built from a blank sheet, reconciled numbers, defended assumptions, written recommendations and timed cases. Real public cases provide the gold answers. Ranks need demonstrated, spaced mastery instead of XP.

## What the platform does today

These numbers are measured from the live code and API.

| Measure | Today |
| --- | --- |
| Problems | 40: 4 Easy, 4 Medium, 4 Hard, 4 Expert, 24 Professional |
| Real or fictional | 12 real companies, 28 fictional (70%) |
| Cells to fill per problem | Easy 7, Medium 4.2, Hard 10, Expert 20, Professional 7.1 (min 2) |
| Brief length | 12 to 20 words on average |
| Hints | Every target cell has a hint that states the formula, for example "FCF_0 x (1 + g)^t" |
| Grading | Numbers only. No written reasoning, no assumption choice, no error finding |
| XP rule | 10 x level per problem (Professional = 50), 25 per case, plus simulation score / 4 |
| Rank thresholds | Analyst 60, Associate 180, VP 360, Director 600, MD 900 XP |
| Total XP on offer | About 1,600 from problems plus 550 from 22 cases, before simulations |
| Episodes | 12 written, each unlocked by one task |
| Skill drills | 14, written by me, none tied to a source |
| Tracks with no problems | Ethics, portfolio construction, quantitative methods, economics |

## What is wrong

1. **Levels move too fast.** One Professional problem (50 XP) plus one case (25 XP) passes the 60 XP Analyst bar. MD (900 XP) is reachable with about 40% of the content. Nothing ever expires, and solving once counts forever.
2. **Difficulty tracks the data, not the thinking.** The ladder was set by reported-data coverage, so Nike (86% coverage) is Easy and Microsoft (100%) is Hard. A harder company is not a harder task.
3. **Problems are fill-in exercises.** The brief is one sentence, the layout is built for you, and the hint names the formula. Research on the expertise reversal effect shows that guidance which helps beginners becomes a hindrance as learners gain knowledge, so support should fade ([Kalyuga and Renkl, Instructional Science](https://link.springer.com/article/10.1007/s11251-009-9102-0)). Corpus never fades it.
4. **No broad thinking is graded.** The jobs ask for judgement and writing. The BLS lists "prepare written reports and presentations" and reaching a rating decision as core duties of financial analysts ([BLS](https://www.bls.gov/ooh/business-and-financial/financial-analysts.htm)). J.P. Morgan's markets analysts "monitor markets, develop trade ideas, conduct portfolio reviews" and present trade recommendations ([J.P. Morgan](https://www.jpmorganchase.com/careers/explore-opportunities/programs/markets-fulltime-analyst)). Corpus grades none of this except the new writing drills.
5. **Too much is fictional or unsourced.** Fictional companies are labelled, but 28 of 40 problems never touch a real filing. The dialogue, character profiles, drills and lesson stories are my writing, not sourced material. That is where the "AI slop" feel comes from.
6. **No retention.** Practice testing and spaced practice are the two techniques rated high utility in the major review of learning methods ([Dunlosky et al., 2013](https://www.psychologicalscience.org/journals/pspi/1529100612453266/)). Corpus has neither: a problem is solved once and never returns.
7. **Coverage is narrow.** Fixed income has 9 problems and banking 8, but there is nothing on ethics, quantitative methods, economics or portfolio construction. The CFA Level I outline weights ethics at 10 to 15%, quantitative methods at 11 to 14% and portfolio construction at 8 to 12% ([CFA Institute](https://www.cfainstitute.org/programs/cfa-program/candidate-resources/level-i-exam)).

## Design principles

1. Every gold answer comes from a real public document or from code run on real data. Fictional cases are only for situations no public company shows, and stay labelled.
2. A task's level is set by what you must do, not by which company it uses.
3. Support fades as you rise: formulas are shown at tier 1, cost points at tier 2 and are absent from tier 3 up.
4. Rank needs breadth, depth and retention, never XP alone.
5. Grading checks the reasoning as well as the number: assumptions, checks, and a short written conclusion scored against a published rubric.
6. Any text the model writes must cite a source record or carry a FICTIONAL label.

## The new task ladder

| Tier | What you do | Support | Example |
| --- | --- | --- | --- |
| 1. Compute | Fill named cells in a prepared layout | Formula shown | Gross margin for Nike from its 10-K |
| 2. Build | Lay out the rows yourself from a short brief | Hints cost points | Build free cash flow and conversion from the raw cash flow statement |
| 3. Reconcile | Find and fix errors, tie numbers to the filing, handle restatements and odd tags | None | A comps sheet with three planted errors (equity value used with EBITDA, stale share count, wrong sign on capex) |
| 4. Judge | Choose assumptions, quote filing support, run sensitivities, write a short recommendation | None; your sentences are scored on a rubric | WACC for a real company using Damodaran industry betas, defended in 150 words |
| 5. Deliver | A timed case from a blank sheet with several parts and a memo | None; timed | A 60 to 90 minute LBO or a DCF from a case pack, ending with answers and a recommendation |

Tier 5 mirrors real tests. Analyst modelling tests usually run 30 to 60 minutes, and associate and private equity tests run 1 to 3 hours. Take-home cases add a written recommendation memo ([IB Interview Questions](https://ibinterviewquestions.com/guides/valuation-investment-banking/modeling-test-format-preparation-execution)). A typical 60-minute LBO test covers sources and uses, two or three debt tranches, free cash flow, returns and sensitivity tables ([Mergers and Inquisitions](https://mergersandinquisitions.com/lbo-modeling-test/)). Their scoring order (accuracy first, then completeness, then structure, then formatting) becomes the Corpus rubric.

## New leveling

- **Ranks need mastery gates.** Each rank needs a set of passed tasks across tiers and tracks, plus a passed review:

| Rank | Requirement (draft) |
| --- | --- |
| Analyst | 8 tier-1 and 4 tier-2 tasks across 3 tracks, and 1 review passed |
| Associate | 6 tier-2 and 4 tier-3 tasks across 4 tracks, 2 cases at 70% or better, and 3 reviews |
| Vice president | 4 tier-4 tasks with an average rubric score of 70% or better, and 1 tier-5 case |
| Director | 3 tier-5 cases across 2 roles and 1 real-deal rebuild within the published range |
| Managing director | All of the above plus a rolling 30-day review pass rate of 80% or better |

- **Spaced reviews.** A solved task returns as a different variant (another company, year or twist) after 3, 10 and 30 days. Mastery decays if a review is missed, and rank shows "at risk" rather than dropping suddenly.
- **Hints and solutions cost.** A hint halves the credit for that cell. Showing the solution gives no credit and schedules a review in 2 days.
- **Interleaving.** Daily practice mixes tracks rather than repeating one pattern. This follows the moderate-utility finding for interleaved practice in the same review, and your preference for structurally different problems.
- **Episodes unlock by tier, not by one task.** Episode 2 needs the hedge case plus one tier-2 task in the same track.

## Real sources for cases, data and work

| Source | What it gives | Tasks it becomes |
| --- | --- | --- |
| SEC merger proxies (DEFM14A), for example the [Distribution Solutions Group proxy](https://www.sec.gov/Archives/edgar/data/703604/000119312526436088/d172820ddefm14a.htm) | The financial advisor's published comps, precedents, premiums and DCF ranges behind a fairness opinion | **Real-deal rebuilds:** recreate the banker's analysis from public numbers and land inside the published range. These are true gold answers written by professionals |
| EDGAR XBRL (already ingested) | As-filed statements with as-of dates | Tiers 1 to 3 on real companies. Reconcile tasks use real restatements and custom tags |
| [Damodaran Online](https://pages.stern.nyu.edu/adamodar/New_Home_Page/valuation/val.htm) | Industry betas, cost of capital, multiples, margins and equity risk premiums, updated each January, plus worked valuations and problem sets with solutions | Tier-4 WACC and multiples tasks with real benchmarks. "Is this assumption reasonable?" checks against industry data |
| US Treasury [par yield curve](https://home.treasury.gov/api/rates/daily_treasury_yield_curve/current.json) and [auction results](https://www.treasurydirect.gov/TA_WS/securities/auctioned) | Daily official curves since 1990 and full auction details | Bootstrap a real day's curve, price and hedge with real DV01s, and read an auction (bid-to-cover, tail). The rates track moves off fictional curves |
| Fed OIG SVB review, Bank of England gilt case study, BIS bulletins (already cited in episodes) | Published figures on real crises | Turn the episode stories into quantitative tasks, such as unrealised losses on held-to-maturity securities against equity, or the LDI collateral spiral |
| [Moody's methodologies](https://www.moodys.com/web/en/us/insights/methodologies-and-models.html) | Published rating factors and scorecards by sector | Credit tasks: score a real issuer on a published scorecard, then explain any gap to its actual rating |
| [CFA Institute Research Challenge](https://www.cfainstitute.org/sites/default/files/-/media/documents/support/research-challenge/challenge/rc-written-report-guidelines.pdf) | A 10-page report format and a 100-point rubric: valuation 20, financial analysis 20, investment summary 15, risks 15, ESG 15, industry 10, business 5 | The equity research tier-5 deliverable, graded on that rubric (shortened to 2 to 3 pages) |
| [Fed SR 26-2 model risk guidance](https://www.federalreserve.gov/supervisionreg/srletters/SR2602.htm), which replaced [SR 11-7](https://www.federalreserve.gov/boarddocs/srletters/2011/sr1107.pdf) | The validation framework: conceptual soundness, ongoing monitoring and outcomes analysis | Model review tasks for the risk roles: challenge a model's assumptions and backtest it against later filings, building on Corpus's existing backtest |
| [CFA Level I outline](https://www.cfainstitute.org/programs/cfa-program/candidate-resources/level-i-exam) | Topic weights | A coverage target, so ethics, quantitative methods, economics and portfolio construction get real tasks, which also supports your April 2027 CFA preparation |

## What each role actually produces

| Role | Real deliverables | Corpus tasks to add |
| --- | --- | --- |
| Rates and FX trading | Morning market update, trade idea, hedge, risk and P&L explanation ([J.P. Morgan](https://www.jpmorganchase.com/careers/explore-opportunities/programs/markets-fulltime-analyst)) | Write a 5-line morning note from the real curve move. Explain yesterday's P&L from DV01 and carry. Trade idea with entry, stop and rationale |
| M&A analyst | Comps, precedents, DCF, merger model, fairness range | Real-deal rebuilds from merger proxies. Accretion and dilution on a real announced deal |
| Equity research | Initiation report, earnings preview and review, model update | A mini research report on the CFA rubric. Model update after a real 10-Q |
| Credit | Credit memo, covenant analysis, rating scorecard | Moody's scorecard on a real issuer. Covenant headroom from real debt notes |
| Market risk | Limit monitoring, stress tests, model validation | Validate a Corpus forecast under the SR 26-2 framework. Stress a real portfolio for a historical move |
| Private equity | 60 to 180 minute LBO test plus memo | Tier-5 timed LBO tests in the published formats |

## The "AI slop" audit and rules

**Where it shows today:**

- Episode dialogue and character profiles are invented. They are labelled FICTIONAL, but the voice is generic.
- The 14 drills are my judgement calls, with no source.
- Lesson "background" stories are one-paragraph explanations written by me.
- Hints state formulas instead of making you think.
- Some UI copy is filler.

**Rules going forward:**

1. **Provenance on every content item.** Each problem, drill, episode line and lesson paragraph gets a field: sourced (a URL or source record), computed (code) or fictional. The build fails if any field is empty.
2. **Fiction never states facts.** Fictional dialogue can't make claims about real people, prices or dates. A checker flags numbers and proper nouns in fictional text.
3. **Ethics drills follow the CFA Institute Code and Standards**, and each one names the principle it tests.
4. **Model-written explanations** go through the existing citation validator. Sentences that cite nothing are removed, not softened.
5. **A copy lint** blocks filler phrases, em dashes and vague intensifiers. It runs with the UI detector already in the repo.
6. **A human review queue.** New content ships as a draft, and you approve it before it's live.

## Roadmap

| Phase | Work | Done when |
| --- | --- | --- |
| 1. Leveling | Mastery gates, hint and solution costs, spaced reviews, an "at risk" state, tier-gated episodes | Reaching MD needs every gate. A test proves that one problem plus one case no longer gives Analyst |
| 2. Task tiers | Tag all 40 problems by tier. Remove formula hints above tier 1. Add 8 tier-3 reconcile tasks on real filings and 6 tier-4 judge tasks with rubric-scored sentences | Each tier has at least 6 tasks, and the tier-3 and tier-4 tasks use real companies |
| 3. Real cases | 3 merger-proxy rebuilds, 3 Treasury-curve tasks, 2 credit scorecards, and episode crises turned into numeric tasks | Every gold answer cites a document, and rebuilds are graded against the published range |
| 4. Timed deliverables | Tier-5 LBO, DCF and research report cases with memos graded on published rubrics | Each core role has at least 1 tier-5 case |
| 5. Coverage and slop controls | Ethics, quantitative methods, economics and portfolio tasks. A provenance schema, fiction checker, copy lint and review queue | Track coverage stays within 5 points of the CFA weights, and the provenance check passes in CI |

## How to tell it worked

- **Median time to Analyst:** 6 to 10 hours of active work. Median time to MD: 80 hours or more spread over at least 8 weeks.
- **Review pass rate:** 70 to 85%. Higher means the reviews are too easy; lower means too hard.
- **Real share:** at least 70% of tasks use real filings or public documents (today 30%).
- **Rubric scores:** writing scores climb across attempts on the same rubric.
- **Unsourced text:** zero items without a source or label in CI.

## Questions for you

1. Should ranks be allowed to drop if reviews lapse, or only show "at risk"?
2. Are you happy to write or approve the review queue yourself, or should approval be automatic once the checks pass?
3. Which role should get its real cases first? I suggest rates and FX, since it matches your trading focus and Treasury data is free and official.
