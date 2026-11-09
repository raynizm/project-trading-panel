# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
A single retail investor (the author) in Sweden, scanning Swedish stocks on Avanza to decide what to buy, and practising with a paper-trading portfolio. Accounts exist (register/login), but the primary user is one person.

## Product Purpose
Aurora scans Stockholm large/mid/small cap stocks from Avanza, scores each into buy/hold/sell with stated reasons, shows price charts with moving averages, and lets the user paper-trade with virtual cash. Every figure and candle fetched is stored so strategies can be backtested later.

## Positioning
Scoring with visible reasons, paper trading, and a growing local history of Avanza data for backtesting: things Avanza's own screener does not provide.

## Operating Context
Run locally with Bun (`bun --hot src/server.ts`), SQLite in `data/aurora.db`, UI text in Swedish, prices in SEK. Data comes from undocumented Avanza endpoints.

## Capabilities and Constraints
Bun stack: `index.html` served by `Bun.serve()` mounts a React client (`src/frontend.tsx`, `src/app/`) styled with Tailwind v4 and shadcn/ui (preset `bddCuHaa`, Base UI primitives, components in `src/components/ui`). Charts are hand-written SVG. Labels, signals and copy are Swedish; code and data keys are English.

## Brand Commitments
The user asked (2026-11-04) for a redesign that looks modern, "something Google or Apple would have designed". This supersedes the earlier Starry Night reference. UI language is Swedish.

## Evidence on Hand
No real users, testimonials or benchmarks exist; do not invent any.

## Product Principles
- Show the reason behind every signal.
- Never lose fetched data; it is the backtest corpus.
- Dense, scannable numbers beat decoration.
