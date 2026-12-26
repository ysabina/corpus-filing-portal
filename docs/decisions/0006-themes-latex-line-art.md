# 0006 Themes, LaTeX formulas and line-art stories

Context: the user asked for light and dark modes, formulas rendered as LaTeX, and animations with people, banks and charts.

Choice:
- Themes: every colour is a CSS variable in globals.css, with a `html[data-theme="dark"]` set. A Light / System / Dark toggle sits in the sidebar, is saved in localStorage, and an inline script sets the theme before first paint.
- LaTeX: KaTeX (new dependency, requested by the user) renders the `tex` field that the API adds to each reference formula (corpus/challenges/tex.py). A test checks every formula has a LaTeX form. Plain text is the fallback. LaTeX is display only; grading never reads it.
- Stories: line-art scenes built on JDhruv14/line-art-animation (MIT, vendored in frontend/lib/lineart with its licence). A person walks to a bank, factory or shop, coins change hands, and a hanging board draws the idea (bars, line, gauge, option tree). Ink is currentColor, so scenes retint with the theme. Board shapes are illustrative, not company data.

Alternatives: MathJax (heavier), Lottie files (not themeable, external assets).
