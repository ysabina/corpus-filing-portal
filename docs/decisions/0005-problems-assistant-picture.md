# 0005 Problems, assistant and company picture

Context: lessons were separate pages. The goal is guided, graded practice inside a spreadsheet, like a coding judge for corporate finance.

Choice: 16 problems in four levels. Levels follow data availability: Easy uses the company with the lowest coverage score (NKE), Hard uses the most complete filer (MSFT), Expert uses seeded FICTIONAL scenarios (LBO, project finance, real options to expand and abandon). The server computes every target from stored facts and grades submissions. The interpretation (what it shows, use, decision, health label) is returned only once a problem is solved or revealed. The assistant receives a packed context of the sheet and the solved cells only, caches answers, traces runs in agent_run, and runs offline unless ANTHROPIC_API_KEY is set. Solving problems unlocks charts in the Company picture view. The workbook is writable through a client formula engine with Excel semantics.

Reason: grading on the server keeps answers trustworthy and stops the assistant from leaking them. Ordering by coverage makes difficulty track data richness.

Alternatives: client-side grading (leaks answers), a fixed company per level (ignores data gaps).

Limits: progress is stored in browser localStorage until auth exists.
