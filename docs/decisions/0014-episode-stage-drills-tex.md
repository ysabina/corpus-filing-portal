# 0014 Episode stage, character profiles, skill drills and LaTeX coverage

Context: Episodes should feel like a story game, with one character on screen at a time. Learners also need practice beyond spreadsheets, and some formulas fell back to plain monospace text.

Choice:
- The episode stage shows only the person speaking, floating in from their side, with a speech bubble and pill-shaped choices. The first time someone speaks, a profile card introduces them (about, what they care about, style, what they are known for). All of it is labelled FICTIONAL.
- Skill drills (`corpus/careers/drills.py`) come in four kinds: choice, order, number and write. Choice, order and number drills are graded in code, and number answers are computed in code. Writing drills are scored by Claude against a rubric, only for signed-in users and within the interview daily caps (fail closed), with a fallback rubric checker. Answers are never sent to the client before grading.
- Every reference formula now has a LaTeX form. All 95 render in KaTeX without error.

Reason: Varied drill formats avoid near-duplicate practice. The model never does arithmetic. Shared caps keep model cost bounded.

Alternatives: A drag-and-drop ordering widget, rejected for accessibility, so up and down buttons are used instead. A separate cap for drills, rejected so that interview and drill usage share one budget.
