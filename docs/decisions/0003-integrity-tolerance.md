# 0003: Integrity tolerance and publishing rule
- Context: Filers round to millions, so sums of rounded lines differ slightly.
- Choice: Tolerance of 0.5 million USD per rounded term in a comparison. Each check returns passed, failed or skipped. A period with any failed check is withheld from the statement endpoint unless `include_unpublished=true`.
- Reason: The tolerance is principled and stated. Missing lines are skipped, never derived from other lines.
- Known real failure: Walmart FY2021 and FY2022 cash roll-forward differs by 1.848 billion USD, the cash classified as held for sale during the Asda disposal (`...IncludingDisposalGroupAndDiscontinuedOperations`). The check is correct to flag it. A future concept-map entry can model disposal-group cash explicitly.
- Alternatives: relative tolerance (hides large absolute errors in big companies).
