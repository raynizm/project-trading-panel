---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Aurora Screener: app shell (index.html)

Mode: Operate. Single viewport-locked app (100vw x 100vh), Swedish UI.

Audience/job: one retail investor scanning ~400 Stockholm stocks, reading signals and reasons, opening one stock to study its chart, paper-trading.
Constraints: Bun + plain TS, hand-written SVG charts, no frameworks. Pinned by the user: "modern, something Google or Apple would have designed".

## Direction contract

THESIS: A calm, native-feeling Apple/Google product, not a themed dashboard. Surfaces, type and controls are the platform's: grouped inset cards on a quiet ground, system-style segmented controls, pill buttons, hairline lists. Refuses the dark-neon "trading terminal" default and the colored-panel dashboard look.

OWN-WORLD: Light and dark follow the system. Ground #f5f5f7 / #000, cards white / #1c1c1e at 20px radius, no borders, no shadow. One accent, system blue (#0071e3 / #0a84ff), used only for primary action, selection, links. Semantic: green buy, red sell, neutral grey hold (amber read too heavy on large bars), always paired with a label. Google Sans (self-hosted, variable) for everything, tabular figures for all numbers; scale 12/13/15/17/22/34. Segmented controls: grey track, raised white thumb. Signal chips are tinted pills.

STORY: Open it, see at a glance what the market is doing and which stocks the scorer likes, tap a row, understand why and watch the chart.

FIRST VIEWPORT: Top app bar: wordmark left, account and a filled blue "Kör analys" pill right. Under it a four-tile summary row, then score distribution beside signal mix, winners / losers / scatter, and the stock list filling the rest of the height with its own scroll. Stock page: name and ticker, a large live price readout with change pill, then a big area chart, range segmented control under it, key figures as a grouped list.

FORM: Apple Stocks / Health grouped-card language with Material-clean data graphics. Signature move: the chart scrubber, pointer over the chart draws a hairline crosshair and the large price readout follows it (date, close, and OHLC in candle mode); line mode has a soft gradient area under the line. seed: none (direction pinned by the brief).
