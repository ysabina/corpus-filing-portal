# 0016 Type anywhere and resizable panels

Context: The sheet felt stiff. Typing did nothing unless the grid had focus, the formula bar was display only, and panel widths were fixed.

Choice:
- A window-level key listener sends printable keys, Delete and F2 to the selected cell whenever focus is not in a text field, dialog or menu.
- The fx bar is an input that edits the selected cell through a small grid control (begin, setText, commit, cancel). Enter commits and moves down, Tab commits, Escape cancels.
- Side panels have drag bars (pointer, arrow keys, double-click to reset) for the menu, careers list, task panel, assistant, simulation tasks and cell inspector. Sizes are kept in localStorage per panel and clamped to a minimum and maximum. The Formulas box resizes from its corner.

Reason: This matches Excel and Google Sheets habits, needs no new dependency, and keeps keyboard access.

Alternatives: A resizable-panels library, rejected because it would be a new dependency for a small amount of code.
