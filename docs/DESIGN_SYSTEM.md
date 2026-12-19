# Design System

Spellbook uses Tailwind CSS with Bits UI headless primitives, Lucide icons (`@lucide/svelte`), and
Mana Font for MTG symbols.

The living contract is the `/design-system` route (noindex): tokens, palettes, contrast checks and
component examples.

## Game Palettes

Each game owns a palette on the second theme axis beside dark/light. A palette swaps only the signal
accent (`--color-primary`, hover, foreground, accent, ring) and the five-slot semantic ramp
(`--color-game-1` … `--color-game-5`). Surfaces, typography, spacing, radii and status colors stay
fixed. All palette tokens live only in `palettes.css`, MTG included; `app.css` defines no accent
or ramp hexes. The server sets `data-palette` on `<html>` from the route prefix, and the root
layout keeps it in sync on client-side navigation (`gameFromPathname`), so the GameSwitcher in the
navbar drives the palette live: switching games repaints navbar accents, active indicators and
focus rings from the new palette's tokens. The `/design-system` preview switches only its own
subtree attribute and never changes the app palette. Never override palette tokens in feature
components, and never hardcode accent or ramp hexes outside `palettes.css`.

The signal accent must stay visually distinct from every ramp slot of its own palette; a primary
button must never read as a ramp category (for example Pokémon fire). The ramp is shown with its
fixed shape glyph per slot (`GAME_SLOT_SHAPES` in `palette.ts`, rendered by `GameSlotMark`), never
by color alone, so ramp colors stay distinguishable from status colors and for color-blind users.

## Token Boundaries: Game Ramp vs Chart Series

- `--color-game-1` … `--color-game-5` are domain categories of the active game only: MTG card
  colors, Pokémon types, Yu-Gi-Oh card types, Digimon attributes. Use them for category filters,
  category chips and distribution bars (mana curve, type split). Never for generic series, status
  or decoration.
- `--color-chart-*` are game-independent data series (price history, generic analytics lines and
  bars). Use them whenever a series has no game-category meaning. The MTG-specific
  `--color-chart-mana-*` tokens are aliases of the game ramp (`white` to blue to black to red to
  green map to `--color-game-1` to `--color-game-5`); gold and colorless stay separate series.
- Status colors (`--color-success`, `--color-warning`, `--color-destructive`, `--color-info`) are
  theme-fixed and never reassigned by a palette.

## Typography

Marcellus (`--font-display`) is reserved for `h1` headings and the Spellbook wordmark only. Every
other heading, card title and UI label uses IBM Plex Sans (`--font-body`), semibold where hierarchy
is needed. Numbers, codes and technical metadata use IBM Plex Mono (`--font-mono`). Do not use
`--font-display` for section headings, panel titles, metrics or body copy.

## Surfaces and Depth

Ambient card art sits behind the interface as a quiet layer. The scrim (`--backdrop-scrim`) is a
gradient with masked holes over the corners where the sparse corner cards sit, closed over the
center where content lives. Content surfaces opt in through `frontend/src/lib/theme/surfaces.css`:
`--surface-glass` (65% fill in dark mode, 68% in light mode, top light edge via
`--surface-glass-highlight`, faint signal tint via `--surface-glass-border`) is reserved for
floating chrome, overview panels and empty states (dashboard boxes, KPI cards, hero and header
panels, the mobile inventory toolbar, selected inspector panels); `--surface-solid` is the default
for tables,
charts, long text, inputs and every menu,
dialog, popover and tooltip. Menus never become transparent. Text never rests directly on artwork,
and ramp marks on glass are contrast-checked against the glass composited over the page background.
With `prefers-reduced-transparency`, the backdrop artwork disappears entirely and glass falls back
to the solid surface.

The app shell mounts the sparse `corner` variant of `AmbientBackdrop` as a fixed layer behind all
content. Glass is applied selectively through the `.surface-glass` utility class (the
`--surface-glass*` tokens) on surfaces with air around them such as dashboard KPI cards, hero and
header panels, and selected inspector panels. Dense lists, table rows and forms stay on
`--surface-solid`. The navbar itself stays on its translucent background blur; menus, dropdowns,
popovers and overlays always stay opaque (`--color-stone` via `.surface-menu`).

Two documented exceptions: `ProfileCard` keeps fixed print colors because it simulates a physical
card frame, and remaining native `<select>` elements (decks toolbar, playtester, filters) use the
shared `select.input` token styling until they migrate to the custom `Select`. Legacy color
aliases (`--color-gold`, `--color-stone`, `--color-slate` and friends) were removed in the
recalibration; use the canonical tokens directly. `ActionMenu` forwards Bits UI `wrapperProps`
to its floating wrapper element, which is what GameSwitcher and account menus rely on for
positioning.

## Localization

Website text changes must update English and German together, including accessible labels,
validation messages, and pending states.

## Shared Components and Layout

- Prefer the shared local `Select` and `TooltipButton` wrappers for repeated controls instead of
  re-composing raw Bits UI primitives.
- Keep MTG-specific UI components inside `games/mtg/`.
- Keep public catalog browsing, deck workbench, and inventory overview responsive across desktop and
  mobile viewports with consistent header controls (`GameSwitcher`, `ActionMenu`,
  `LanguageSwitcher`, `ThemeToggle`).
- Navbar accents come from palette tokens only: the active link and focus ring use
  `--color-primary` / `--color-ring`, inactive items use text tokens. Per-item nav colors
  (`--color-nav-*`) are legacy and must not be used for new work.
- Prices, quantities and counts use tabular numbers (`tabular-nums` or `--font-mono`). Card
  thumbnails use the real `63 / 88` card ratio.

## Bits UI Gotchas

- **Floating content `wrapperProps`:** Floating Bits UI content using a custom `child` snippet must
  render `wrapperProps` on an outer element and `props` on the inner content element. The wrapper
  owns Floating UI positioning, collision variables, and z-index. Dropping `wrapperProps` leaves
  portaled menus in normal document flow below the viewport while scroll lock hides the page
  scrollbar.
- Static variants such as `DropdownMenu.ContentStatic` only provide `props` and are positioned by
  CSS.
- Consult [bits-ui.com/docs/llms.txt](https://bits-ui.com/docs/llms.txt) when integrating or
  upgrading Bits UI primitives.
