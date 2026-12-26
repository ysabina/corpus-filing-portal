# Visit 2026-12-26 18:40 · sheet editing and terminal colour

Scope: problem workspace (editing a formula), Companies (Apple), Problems list. Light and dark at 768, 1280, 1920; 200% zoom proxy (640 at scale 2).
Top tasks: build a formula in the sheet; read a company at a glance.

## Changes
- Point mode in the grid: while typing a formula, click or arrow to insert a reference, click again to replace it, shift-click or drag for a range. Referenced cells get Excel-style coloured outlines; the fx bar mirrors the draft with matching colours. 10 browser checks, 19 unit checks.
- Terminal colour on data only: amber for sheet headers, section rows and tickers; cyan for filed inputs; green and red for direction (price change, one-year line, negatives); chrome stays neutral, teal stays the brand and selection. Dark ground moved to near-black.
- Most active strip along the bottom (Yahoo, delayed), pauses on hover or focus, still with reduced motion, each name opens the company.

## Detector (9 hits, then 5)
Fixed: clickable table row (now a button), hover lift on tree nodes and picture links, unused tab-underline animation.
Accepted: rail width animation (user asked for a collapsible menu), load-status dot (carries data, labelled), 9px bullet offset (optical), focus on the cell editor and question box (visible via border and focus-within; detector false positives).

## Found in screenshots and fixed
- 10-K table ran its year columns together at 1280 ("FY2024FY2025FY2026"): added column padding.

## Not checked
- Fresh-context reviewer: not run.
- record.js --check: the saved wiring predates the level-tab removal, so it was not rerun.
- Performance: not profiled.
- Screen reader pass: not run; status icons and the strip carry labels.
