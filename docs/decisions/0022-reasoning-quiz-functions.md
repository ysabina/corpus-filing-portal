# 0022 Analyse-first reasoning, thematic quiz and function guide

Context: tasks read as formula copying, grouped by level rather than by what they test, and learners may not know the spreadsheet function names they need.

Choice:
- Each problem maps to one of about 40 concepts (`learning/reasoning.py`), grouped into 10 knowledge areas and 5 skills (measure, value, size, diagnose, decide).
- Before the sheet unlocks, the learner frames the problem (multiple choice), reveals the derivation step by step, and chooses the method with a justification. Formulas stay hidden until the method is chosen.
- After a solve, a 4-question thematic quiz (3 on the concept, 1 from a sibling concept in the same area). Quiz answers are one attempt and reveal the right option with its reason; framing and method checks only nudge.
- The quiz ends with a suggested next task (same concept, else same area) and a random simulation or case study from a career that uses the skill.
- The problem list groups by knowledge area by default, with a skill filter.
- The guided sidebar has a searchable guide to the 21 supported spreadsheet functions, with syntax, meaning, an example and an Insert button that starts the formula in the selected gold cell.

Reason: the learner reasons about the problem before computing, and answer keys stay server-side and are checked in code.

Alternatives: free-text explanations graded by the model (costly, harder to check); an Excel-style autocomplete only (helps recall, not understanding).

Addendum (29 Dec): the roadmap adds a Case studies stage and analysed and quiz marks on each task. Every career now has a market-watch playbook (3 events, official calendar links, what to compute), shown on the dashboard once a career is chosen, collapsible like the other sections.
