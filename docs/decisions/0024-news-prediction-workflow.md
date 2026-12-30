# 0024 News to prediction workflow

Context: the dashboard news panel explained why a headline matters but gave the learner nothing to quantify. She asked for a summary and background for each headline, plus prediction problems worked in a sheet.

Choice:
- `corpus/careers/predict.py` turns one headline into a card: summary, background, a prediction question, and drivers that push the series each way.
- Code maps the headline and its desk event to official series: Treasury 2y and 10y, H.10 FX, EIA WTI and Brent, FRED S&P 500, VIX and SOFR.
- The agent loop gives the model one tool, `series_stats`, which code answers from the stored snapshots. The loop allows at most 4 steps.
- A validator rejects any number in the card that is not in the article or a tool result. The model gets one retry; after that the card falls back to the playbook.
- The article text is wrapped in `<article>` and treated as untrusted.
- Only signed-in users get the agent card, with caps of 30 per user and 500 site-wide per day; everyone else gets the playbook card. Cards are cached per career and URL.
- `POST /v1/predict/sheet` builds a graded worksheet:
  - the series' last 21 official levels;
  - daily changes, STDEV.P, scaling by the square root of the horizon, and the one-standard-deviation range;
  - the learner's own move and probability, labelled "Your input";
  - z, the two-tailed normal chance, and the implied level.
- The interpretation compares the prediction with the stored history of moves over the same horizon.
- The sheet engine gains STDEV.P and STDEV.S.

Alternatives: letting the model state volatility, rejected because the model never does arithmetic; resolving predictions against later data, deferred until snapshots refresh automatically.
