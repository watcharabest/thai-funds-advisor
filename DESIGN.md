# TFA Design System (`DESIGN.md`)

Institutional, high-craft dark financial terminal aesthetic for **Thai Funds Advisor (TFA)**, synthesizing `design-taste-frontend`, Vercel `web-design-guidelines`, and Linear/Stripe/Vercel dark tokens.

---

## 1. Color Tokens

| Role | Token / Hex | Usage |
|---|---|---|
| Canvas | `#09090B` | Root page background with `32px` `#18181B` hairline grid |
| Primary Surface | `#111113` | Fund cards, sidebar panels, auth card |
| Elevated Surface | `#18181B` | Chart containers, gauge tracks, monochrome tags |
| Hairline Border | `#27272A` (`zinc-800`) | `1px` borders and `divide-y divide-zinc-800/70` section dividers |
| Primary Text | `#FAFAFA` (`zinc-50`) | Fund codes, NAV values, headings |
| Secondary Text | `#A1A1AA` (`zinc-400`) | Labels, fund names, metadata |
| Muted Text | `#71717A` (`zinc-500`) | Captions, axis ticks, disclaimers |
| Primary Action | `#F4F4F5` / `#09090B` | `bg-zinc-100 text-zinc-950 hover:bg-white` |
| Semantic Positive | `#10B981` (`emerald-500`) | **Data only:** positive daily %, upward sparkline, bullish MACD |
| Semantic Negative | `#F43F5E` (`rose-500`) | **Data only:** negative daily %, downward sparkline, oversold RSI/Z-Score |
| Semantic Caution | `#F59E0B` (`amber-500`) | **Data only:** overbought RSI/Z-Score, high risk |

---

## 2. Typography & Numerals

- **UI / Body:** `IBM Plex Sans Thai` (400, 500, 600, 700)
- **Monospace:** `JetBrains Mono` (500, 600) for `LINK-XXXXXX` codes and telemetry
- **Tabular Numerals:** `tabular-nums` is mandatory on all prices, percentages, dates, Z-Scores, RSI, MACD, Bollinger %B, and AUM figures.

---

## 3. Structural & Anti-AI-Slop Rules

1. **Zero Neon / Glows / Gradients:** No purple/cyan gradients, no glowing drop-shadows, no blurred colored ambient blobs.
2. **Monochrome UI Chrome:** Navigation, status pills (`LINE Connected`, `Active`, `Paused`), and action buttons (`Sign In`, `Add`, `Save`, `Remove`) use neutral zinc surfaces with `1.5px` status dots—never emerald/neon pill buttons.
3. **Flat Card Hierarchy:** Use `1px` horizontal dividers (`divide-y divide-zinc-800/70`) inside `#111113` cards instead of nested box-in-box borders.
4. **No Buzzword Clutter:** Use `Watchlist Signals` and `Daily Market Brief` (with a muted `Synthesized by Gemini` footnote), never "AI" plastered on every header or decorative emojis.
5. **Accessibility & Motion:** `focus-visible:ring-2`, `aria-live="polite"` on async errors, `150ms ease-out` color transitions, and `<AppFooter />` pinned cleanly at the bottom (`min-h-screen flex flex-col`).
