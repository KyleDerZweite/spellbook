# Design System

Spellbook uses Tailwind CSS with Bits UI headless primitives, Lucide icons (`@lucide/svelte`), and
Mana Font for MTG symbols.

The living contract is the `/design-system` route (noindex): tokens, palettes, contrast checks and
component examples.

## Game Palettes

Each game owns a palette on the second theme axis beside dark/light. A palette swaps only the signal
accent (`--color-primary`, hover, foreground, accent, ring) and the five-slot semantic ramp
(`--color-game-1` … `--color-game-5`). Surfaces, typography, spacing, radii and status colors stay
fixed. Definitions live in `frontend/src/lib/theme/palettes.css`; the server sets
`data-palette` on `<html>` from the route prefix. Never override palette tokens in feature
components.

## Surfaces and Depth

Ambient card art sits behind the interface as a quiet layer (`--backdrop-scrim`,
`--backdrop-image-opacity`). Content surfaces opt in through `frontend/src/lib/theme/surfaces.css`:
`--surface-glass` is reserved for floating chrome, overview panels and empty states; `--surface-solid`
is the default for tables, charts, long text, inputs and every menu, dialog, popover and tooltip.
Text never rests directly on artwork.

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
