# 0012 Spreadsheet mechanics and full mode

## Context
The sheet supported typing, formulas and click-to-reference, but not the everyday Excel and Google
Sheets mechanics: fill, copy and paste that move formulas, keyboard fills and a sum bar.

## Choice
- `lib/sheetops.ts` holds pure helpers, tested by `scripts/test-sheetops.ts` (22 cases):
  `shiftFormula` moves relative references and keeps `$` parts, leaves quoted text alone and gives
  `#REF!` off the sheet; `toggleAbs` is F4; `fillSeries` continues number series and repeats formulas;
  TSV parse and build for pasting from Excel or Google Sheets.
- The grid adds a fill handle (drag, or double-click to fill down), copy, cut and paste with a
  marching outline, paste values only, Ctrl or Cmd+D and +R, Ctrl+arrow to data edges, Shift+Space and
  Ctrl+Space, Page Up and Down, a right-click menu, and a status bar with Sum, Average, Min, Max, Count.
- Pastes, fills and clears are one undo step. Locked cells (givens, labels) are never written.
- Opening a problem starts in full mode: the app menu hides so the sheet has the window. Backslash or
  the toolbar button switches it; the choice is saved. The toolbar, task panel, formulas box,
  assistant, careers list and every dashboard section can be collapsed.

## Alternatives
A spreadsheet library (new dependency, and grading needs our own engine anyway); browser fullscreen
API (needs a user gesture each time and hides the browser chrome).
