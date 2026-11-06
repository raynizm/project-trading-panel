---
name: Aurora Screener
description: A calm, native-feeling light and dark stock screener in the Apple/Google product idiom.
colors:
  ground: "light-dark(#f5f5f7, #000)"
  surface: "light-dark(#fff, #1c1c1e)"
  raised: "light-dark(#f5f5f7, #2c2c2e)"
  track: "light-dark(rgb(118 118 128 / .12), rgb(118 118 128 / .24))"
  segment-thumb: "light-dark(#fff, #636366)"
  hairline: "light-dark(rgb(60 60 67 / .12), rgb(84 84 88 / .55))"
  text: "light-dark(#1d1d1f, #f5f5f7)"
  text-dim: "light-dark(#6e6e73, #98989d)"
  system-blue: "light-dark(#0071e3, #0a84ff)"
  on-accent: "#fff"
  buy-green: "light-dark(#248a3d, #30d158)"
  sell-red: "light-dark(#d70015, #ff453a)"
  hold-grey: "light-dark(#737378, #8e8e93)"
  ma20-orange: "light-dark(#ff9500, #ff9f0a)"
  ma50-purple: "light-dark(#af52de, #bf5af2)"
  ma200-cyan: "light-dark(#1d9bd1, #64d2ff)"
typography:
  display:
    fontFamily: "Google Sans, -apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI, Roboto, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-.035em"
  headline:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-.025em"
  title:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-.015em"
  body:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-.006em"
  label:
    fontFamily: "{typography.display.fontFamily}"
    fontSize: "12px"
    fontWeight: 500
rounded:
  xs: "5px"
  sm: "9px"
  md: "10px"
  lg: "16px"
  xl: "18px"
  panel: "20px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
components:
  button-primary:
    backgroundColor: "{colors.system-blue}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    padding: "9px 18px"
  button-tinted:
    backgroundColor: "{colors.track}"
    textColor: "{colors.system-blue}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  input-field:
    backgroundColor: "{colors.track}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "18px 20px"
  segmented-thumb:
    backgroundColor: "{colors.segment-thumb}"
    textColor: "{colors.text}"
    rounded: "7px"
  signal-pill:
    rounded: "{rounded.pill}"
    padding: "3px 10px"
---

# Design System: Aurora Screener

## Overview

**Creative North Star: "The Native Ledger"**

Aurora reads as a first-party Apple or Google app, not a themed dashboard. A quiet ground carries grouped cards, soft inset controls, hairline lists and one system blue. Light and dark follow the operating system through `light-dark()` on every color token, and the two modes are equals.

Density is high but calm: a single viewport-locked frame (100vw x 100dvh) where panels scroll inside themselves. Numbers are tabular everywhere. Color carries meaning (buy, sell, hold), so it is never decorative and always sits beside a text label.

**Key Characteristics:**
- Grouped inset cards on a grey (light) or black (dark) ground, no borders, no shadow at rest.
- One accent, system blue, reserved for primary action, selection, links, focus.
- Semantic green, red and neutral grey for signals, always paired with a label.
- Apple-style segmented controls and pill buttons.
- Signature: a chart scrubber, hairline crosshair with the large price readout following the pointer.

## Colors

Neutral system greys with a single blue and three semantic signal hues; every token is a `light-dark()` pair.

### Primary
- **System Blue** (`colors.system-blue`): filled primary buttons (Kör analys, Logga in, Köp), links, selected rows in the signal mix, caret, focus ring, selection tint, brand mark.

### Secondary
- **Buy Green / Sell Red / Hold Grey**: signal pills, histogram bars, scatter dots, price change chips, chart line tint. Hold is grey because amber read too heavy on large bars.
- **MA20 Orange, MA50 Purple, MA200 Cyan**: moving-average dashed lines and their legend only.

### Neutral
- **Ground** (`colors.ground`): page background. **Surface** (`colors.surface`): panels, popover, dialog. **Raised** (`colors.raised`): table row hover.
- **Track** (`colors.track`): translucent grey fill for fields, tinted buttons, segmented tracks, bar rails. **Segment Thumb**: selected segment.
- **Hairline** (`colors.hairline`): table rules, grid lines, KPI dividers. **Text** and **Text Dim**: primary and secondary copy.

### Named Rules
**The One Blue Rule.** System blue marks action and selection only; never data.
**The Label-Beside-Color Rule.** Buy, sell and hold hues always appear with a word or a number, never alone.

## Typography

**Display / Body Font:** Google Sans, self-hosted variable (weights 400-700), falling back to -apple-system, SF Pro Text, Segoe UI, Roboto, system-ui.

**Character:** One family at tight negative tracking; hierarchy comes from weight and size, with bold large figures against dim small captions. Tabular numerals on the whole body.

### Hierarchy
- **Display** (700, 40px, 1.1): stock-detail price readout (34px under 640px).
- **Headline** (700, 22px/24-28px for tile and P&L figures): app name, stock name, summary-tile values.
- **Title** (600, 17px): panel headings.
- **Body** (400-500, 14px, 1.45): table cells, controls, notes.
- **Label** (500, 12-13px, dim): column headers, sublabels, axis ticks (11px), legends.

### Named Rules
**The Tabular Rule.** All numerals are tabular; columns of figures must align.

## Layout

A full-viewport shell with padding `12px clamp(16px, 2.5vw, 48px) 16px`. Dashboard order: four-tile summary strip, 7:5 score distribution and signal mix, a winners / losers / scatter row (auto-fit, 340px min), optional portfolio, then the stock list. Gaps between panels are 12px; panel padding is 18px 20px. At 1180px wide and 641px tall or more, panels share the height by flex ratio and scroll internally; below that the dashboard scrolls inside the locked frame. The 7:5 split stacks under 760px; padding tightens under 640px. Stock detail is a single column: name, price readout, segmented chart type, chart, 11-column range control, key figures as an inset label/value list.

## Elevation & Depth

Flat by default: depth comes from tonal layering (white or #1c1c1e card on grey or black ground). Shadows appear only on transient or raised things.

### Shadow Vocabulary
- **Overlay** (`box-shadow: 0 12px 40px rgb(0 0 0 / .22), 0 0 0 .5px var(--line)`): sign-in popover and buy dialog; dialog backdrop is `rgb(0 0 0 / .35)`.
- **Segment thumb** (`box-shadow: 0 1px 3px rgb(0 0 0 / .14), 0 0 0 .5px rgb(0 0 0 / .05)`): selected segment only.

### Named Rules
**The Flat-Panel Rule.** Panels carry no shadow and no border; only overlays and the segment thumb lift.

## Shapes

Soft and continuous: panels 20px, summary tiles 16px, overlays 18px, fields 10px, segmented tracks 9px with 7px thumbs, buttons and pills fully round, histogram bars 5px on top corners, rails 2-6px. Separation uses hairline 1px rules, never boxes.

## Components

### Buttons
- **Shape:** full pill. **Tinted (default):** track fill with blue text, 8px 14px. **Primary:** system-blue fill, white 600 text, 9px 18px; one per context. **Hover:** tint shift or brightness 1.08. **Press:** scale .97 over .15s on a spring-out ease `cubic-bezier(.16, 1, .3, 1)`. **Disabled:** 50% opacity. **Focus:** 3px blue ring at 55%.

### Inputs / Fields
- Track fill, no stroke, 10px radius; select uses a custom SVG chevron; caret is blue.

### Panels and Summary Tiles
- Surface fill, 20px (tile 16px). The top KPI strip is one panel with hairline dividers between values.

### Segmented Controls
- Grey track, 2px inset, selected segment gets the raised thumb and 600 weight (chart type, time range).

### Signal Pills and Chips
- Tinted pill: currentColor at 13% mix, 12-13px 600 text, capitalized.

### Tables
- Hairline rows, dim 12px sticky headers on surface, row hover on Raised, right-aligned numerics, score rail with centered zero tick.

### Chart Scrubber (signature)
- Hand-written SVG, 2px line with soft gradient area, dashed 1.25px moving averages, hairline crosshair, readout follows the pointer.

## Do's and Don'ts

### Do:
- **Do** keep every color a `light-dark()` pair and check both modes.
- **Do** use system blue only for action, selection and focus.
- **Do** pair signal color with a label; keep hold grey.
- **Do** make panels flat with 20px radius; reserve shadow for overlays and the segment thumb.
- **Do** honor `prefers-reduced-motion` (animations and transitions off).

### Don't:
- **Don't** use neon or dark-terminal styling, or a colored panel background.
- **Don't** add bordered or shadowed cards.
- **Don't** use amber for hold.
