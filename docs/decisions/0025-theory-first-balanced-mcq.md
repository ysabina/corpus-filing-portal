# 0025 Theory before the sheet, and balanced answer options

## Context
Learners could pass the analysis gate by picking the longest option: in 165 of 205 questions the right answer was clearly the longest. The analysis also started straight at "what is the problem asking", with no theory to reason from.

## Choice
- `backend/corpus/learning/theory.py` (with `theory2.py`, `theory3.py`) gives each of the 41 concepts an intuition, a derivation of the formula, a worked example, common mistakes and two recall questions.
- Worked-example numbers are functions of their inputs, evaluated in code when served. None are typed by hand.
- The analysis panel opens on a Theory step with collapsible sections. The frame question appears only after both recall questions are answered correctly, and the server checks those answers (`recall:N`).
- Every frame, choose and quiz question has rewritten options of similar length. A test fails if any correct option is more than 25% longer than the longest wrong one, or if the longest option is the answer in half or more of questions. The rate is now 91 of 205 (44%), against a chance rate of 33%.

## Alternatives
- Free-text answers marked by a model. Rejected: slower, costs money, and is harder to check.
- Padding the wrong answers automatically. Rejected: it reads as filler, which is what this note is meant to fix.
