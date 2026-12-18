# Design System

Spellbook uses Tailwind CSS with Bits UI headless primitives, Lucide icons (`@lucide/svelte`), and
Mana Font for MTG symbols.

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

## UI References

Reference layouts live in `docs/assets/ui-references/`:

- ![Dashboard reference](assets/ui-references/dashboard-reference.png)
- ![Collection overview](assets/ui-references/collection-overview.png)
- ![Collection workbench](assets/ui-references/collection-workbench.png)
- ![Deck workbench](assets/ui-references/deck-workbench.png)
