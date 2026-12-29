# 0020 Five-stage case studies, sheet-only zoom, display fonts and LaTeX coverage

Context: Trader cases were one sheet plus a multiple-choice question. They trained formula typing, not the job: analysing, documenting, building, graphing and presenting.

Choice:
- One case study per trader career (rates, FX, oil, equities), in five stages. Each stage unlocks when the one before passes.
  - Analyze: official data, a chart and code-graded questions.
  - Document: a written plan scored on a rubric.
  - Construct: the existing sheet problems, which must be solved.
  - Graph: pick points on charts and drag sliders through scenarios, graded in code.
  - Present: a four-section memo (snapshot, thesis and catalyst, construction and risk, carry and what proves it wrong), scored on a rubric, plus a code-graded call. The memo exports as Markdown.
- Answer keys stay on the server until a learner gets the question right.
- The rates study bootstraps spot and 6-month forward curves from the official 24 Dec 2026 par yields. Par yields are interpolated with monotone cubic (PCHIP) between tenors, because linear interpolation put a false spike in the forwards at 20 years.
- Written stages use Claude with a forced tool call and fall back to a keyword rubric. They need sign-in and have daily caps that fail closed. Signed-out learners can continue after a minimum word count, labelled as not scored.
- Sheet zoom: pinch, Ctrl or Cmd + scroll, and Ctrl or Cmd + plus, minus or 0 zoom only the grid (CSS zoom on the grid body) and are saved per device. A status-bar control does the same.
- Shortcuts: Alt+N for the next cell to fill, Ctrl or Cmd + Enter to check, Alt+H for a hint, Alt+A for the assistant, and Alt+/ for the list.
- Fonts: Work Sans for body text and Instrument Serif for display headings, through next/font, so no new package.
- LaTeX: every reference formula now has LaTeX, enforced by a test.

Alternatives: Browser page zoom (it scales the panels too); free-text graph answers (impossible to grade in code).
