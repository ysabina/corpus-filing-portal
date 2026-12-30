# 0023 Interactive graphs

Context: charts were static Recharts images. The learner wanted GeoGebra-like graphs, a Visualise button on worksheet tasks, and graphs in the assistant's replies.

Choice:
- `components/Plot.tsx`, a small SVG canvas with no new dependency. You can drag to pan, scroll or use +/- to zoom, and Fit resets the view. Hovering shows a crosshair readout. Clicking a curve places a point you can drag along it; the point shows its tangent and slope. You can also plot the slope curve, show or hide series from the legend, and use parameter sliders.
- `lib/mathexpr.ts` is a recursive-descent parser with no eval. A named line that other lines use becomes a helper; every other line is drawn. Any free letter gets a slider. N uses the sheet engine's normCdf.
- `components/Explorer.tsx` is the Visualise dialog. It has three modes: sheet rows, one row against another, and a formula lab with presets (Black-Scholes, Greeks, bond convexity, NPV and IRR, compounding, payoffs, credit survival).
- In chat, a fenced `chart` block names sheet rows or gives a formula, and the values are read from the sheet or computed in the browser. The model never supplies plotted numbers. The offline explainer answers plot requests with the sheet's multi-column rows.
- The case study charts, the desk Chart tab and the company picture's Explore toggle use the same canvas.

Alternatives: embedding GeoGebra (an external script, licence terms and CSP changes), or mafs/JSXGraph (new dependencies; we would have to ask first).
