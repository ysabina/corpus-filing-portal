# 0019 Model status check, no cached fallbacks, and workspace layouts

Context: The assistant was answering with the built-in guide on every request, so answers repeated the task text. The Anthropic key was valid, but the default model "claude-sonnet-4-5" now returns 404. Fallback answers were also being cached under the model's key, so they kept coming back.

Choice:
- ANTHROPIC_MODEL is now set to claude-sonnet-5-6, which is also the code default.
- GET /v1/model/status reports whether a key is configured, the model in use, the HTTP status and error type, and, on a 404, the model IDs the key can use. It never returns the key and caches its result for five minutes.
- Fallback answers are no longer cached under the model's key, the cache key is versioned so old fallbacks are ignored, and the panel labels each answer "Claude" or "Built-in guide" with a notice when the model is unreachable.
- Workspace: targets are grouped by row with a status strip of small squares, the Formulas box docks into the task panel by default (pop out to float), there are Guided, Focus and Coach presets (Alt+1, 2, 3), and a thin progress bar sits under the toolbar.

Reason: The silent fallback hid an outage. The floating box covered columns on wide sheets, and per-cell lists ran to 73 rows.

Alternatives: Retrying with several model names on each request (slower, and still silent); removing the floating box (some people prefer it).
