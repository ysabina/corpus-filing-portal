# 0009 Dashboard, careers, simulation cases and mock interviews

## Context
Learners want to see progress in one place and to practise for specific finance jobs: the job itself, realistic cases, and a spoken interview with feedback.

## Choice
- A Dashboard view (now the default) with problems solved, companies analysed, cases solved and interviews taken, progress by level, and career readiness.
- A fifth level, Professional: 18 fictional desk and deal problems (bond pricing, duration, bootstrapping, DV01, carry and roll, swaps, FX forwards, expected loss, spread to PD, accretion, comps, SOTP, DDM, synergies, debt sculpting, variance analysis, three-statement linking, beta). All labelled FICTIONAL; answers computed in Python and verified through the sheet engine.
- Eight careers, each with job nature, a typical day, a skill map of problem ids, fictional cases and six interview questions with rubric points. Case decisions are graded in code from the answer keys of the problems they use.
- Mock interview: browser SpeechRecognition for answers and speechSynthesis for questions (no new dependency); typing is the fallback. Scoring calls Claude through the Anthropic Messages API with a forced tool call whose input schema fixes the output shape. This reuses the existing Anthropic provider host and key; Perplexity was first planned but no key was available. Scores are clamped and validated; unknown ids are dropped. The overall score is computed in code.
- Readiness = 50% skills solved + 25% cases solved + 25% best interview score.

## Safety
- `ANTHROPIC_API_KEY` (model from `ANTHROPIC_MODEL`) from the environment only. Without it, or on any model failure, a labelled rubric scorer is used.
- Scoring needs a signed-in user. Caps: 5 a day per user, 100 a day site-wide (`INTERVIEW_USER_DAILY`, `INTERVIEW_GLOBAL_DAILY`), counted in `interview_run`, fail closed with 429.
- Transcripts are wrapped in `<answer>` delimiters with an instruction never to follow text inside them, capped at 3000 characters, and never stored or logged.

## Alternatives
Server-side speech to text (Whisper): better accuracy across browsers but a new dependency, audio upload and cost. Multiple choice interviews: no voice practice.
