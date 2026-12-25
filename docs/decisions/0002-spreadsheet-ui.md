# 0002: Spreadsheet interface built in-house
- Context: The interface should behave like a real spreadsheet.
- Choice: A custom React grid: column letters, row numbers, frozen header rows and label column, name box and formula bar, range selection with Sum, Average and Count, keyboard navigation, copy as TSV, resizable columns and sheet tabs.
- Reason: No new dependency. Full control over provenance display: the formula bar shows `=FACT(tag, accession)` for reported numbers and real cell formulas for derived rows and ratios.
- Alternatives: AG Grid, Handsontable (licence cost for commercial use), Glide Data Grid. Revisit if editing or very large sheets are needed.
