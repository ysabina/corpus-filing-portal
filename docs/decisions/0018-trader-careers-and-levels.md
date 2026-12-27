# 0018 FX, commodities and equity trader careers with tiered levels

Context: Trading was covered by a single rates-and-FX career, and every career listed its skills as one flat list, so a learner could start anywhere.

Choice: Three careers were added (FX trader, commodities trader, equity trader), and the rates career is now "Rates trader (fixed income)". Each trading career has three levels, and a level unlocks only when the previous one is solved. New problems:
- FX: crosses and leg attribution, plus USD/JPY volatility and VaR, from a stored Fed H.10 snapshot (to 18 Dec 2026).
- Oil: the NY Harbor 3:2:1 crack and a refiner's hedge, plus a Brent cargo hedged with WTI, from EIA daily spot prices (1 to 22 Dec 2026). The WTI futures curve and cash and carry use EIA's last published futures data (5 Apr 2024; the series was discontinued).
- Equities: VWAP and implementation shortfall, a beta hedge with index futures, and a pairs z-score. These are FICTIONAL, because no free official source publishes intraday prints.

Every snapshot has its source URL, fetch time and SHA-256 recorded beside it, and loading fails if the hash differs. The crack follows the EIA and CME 3:2:1 method.

Reason: Real data gives real answers, and gated levels slow progression, as the rigour plan proposes.

Alternatives: Licensed market data (not allowed under the source rules); a live fetch from EIA and the Fed on each request (answers would drift, and both hosts would need adding to the allow-list).
