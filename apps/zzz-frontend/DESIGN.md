---
name: Zenless Companion
description: A dark film poster of the player's Agents, with the tools behind it.
colors:
  background: "#141012"
  card: "#20171b"
  popover: "#2a2025"
  strip: "#100c0e"
  accent: "#35282e"
  border: "#45363d"
  input: "#7b6670"
  heading: "#f5ece5"
  foreground: "#eadfd8"
  muted-foreground: "#bfafac"
  primary: "#c39a6b"
  primary-foreground: "#1c1317"
  positive: "#9cb58a"
  destructive: "#d9786c"
typography:
  display:
    fontFamily: "League Gothic, sans-serif"
    fontWeight: 400
    lineHeight: 0.95
  body:
    fontFamily: "Libre Franklin, sans-serif"
    fontSize: "0.9375rem"
    lineHeight: 1.45
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
---

# Design System: Zenless Companion

## Overview

**North Star: "The One-Sheet."** A film poster for the player's own account. One Agent stands on the page from head to toe with their name behind them, and the facts are set like lines on a poster. Where the player works with numbers, the art shrinks and the numbers lead.

The old look was too bright, too dense and generic. The new one is dark, quiet and spacious, with the character art as its only loud part.

Tokens are CSS variables in `src/styles.css`. Components are shadcn/ui on Radix in `libs/zzz/kit`, imported as `@zenless-companion/zzz/kit/<name>`. Style with Tailwind classes and tokens, never raw colours.

## Colors

- **Dark only.** `background` for the page, `card` for a surface that groups something, `popover` for what floats, `strip` for a band at the end of a page.
- **Brass (`primary`) is for actions, links and focus.** One filled brass button per view. The focus ring is full strength (`ring-ring`), as half strength is below 3:1.
- **Attribute colours show a game fact, never an action.** `fire`, `ether` and the rest are for small text and icons. The `*-deep` ones are for the large name and light behind an Agent.
- **`positive`** is for gains, **`destructive`** for losses, errors and deleting. Never say it with colour alone.

## Typography

- **League Gothic (`font-display`)** is for names, headings and the few numbers that a page is about. Not below 24px, and never for labels, buttons, tables or running text.
- **Libre Franklin (`font-sans`)** is for everything else. Body text is 15px and nothing is below 13px. Figures are tabular.
- Sentence case everywhere. No small label above a heading.

## Layout

- Margins of 32px on a desktop and 16px on a phone. Headings have more space above than below.
- Rows with thin rules between them (`border-t`) come before cards. Never a card in a card, and never a grid of equal cards with an icon, a title and a text.
- Settings are on the left and results on the right. On a phone they become tabs or stack.
- Touch targets are at least 44px high on a phone. Nothing scrolls sideways except a table in its own container.

## The Agent

- **Never put an Agent in a box.** No lighter rectangle, card or frame behind the full art. The Agent stands on the page, with their name behind them and light that fades out before any edge: `AgentFigure` and `attributeLight` in `kit/agent-figure`.
- The name behind the Agent is decoration. Say it as text too.
- Full art on Home and an Agent's own page, a cut-out bust on Optimize, and `select` portraits in lists.

## Components

- Buttons say what they do: "Equip 2 discs", not "Confirm". Primary filled, secondary outline, tertiary ghost.
- Every `Dialog` has a League Gothic title on the page background.
- Use `Dialog` only for a task that needs the whole focus, `Popover` for a small choice, `Sheet` for filters on a phone.
- Drive Discs use the case art (`cd_s`, `cd_a`, `cd_b`) when large and `circle` in rows.
- Empty states say what is missing and offer the next step. Missing data is left out, never shown as 0.
- Loading uses `Skeleton` in the shape of the content.

## Motion

State changes take 150 to 250 ms. The one larger movement is the change of Agent on Home. Everything stops for `prefers-reduced-motion`.

## Do's and Don'ts

- Do use the game's words: Agent, W-Engine, Drive Disc, Mindscape, Squad.
- Do put every text in `libs/zzz/localization/assets/locales/en`.
- Don't add ads, streaks, glows, gradient text, glass effects or decorative icons.
- Don't show a made-up number. If a fact is unknown, leave its line out.
