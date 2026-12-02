# Selected UI components

- Status: Canonical
- Last Reviewed: 2026-12-02
- Source of Truth: accepted product decision, current application, upstream documentation
- Update Triggers:
  - SVG icon library (`@lucide/svelte`), static per-icon imports and Mana Font separation
  - explicit ActionMenu item icons
  - selected A+ Dashboard layout and native Demo evaluation
  - Mebius visual reference adaptation
  - compact distribution and Finish ring presentation
  - shared D3 analytics charts
  - component adoption
  - generated source ownership
  - Svelte or Tailwind compatibility
  - interaction requirements
  - shared scrolling
  - Search native window/modal hosts and hybrid pagination
  - filter editing and destructive confirmation
- Related Docs:
  - [Reference](./README.md)
  - [Bits UI](./bits-ui.md)
  - [Frontend](../architecture/frontend.md)
  - [Catalog](../architecture/catalog.md)
  - [Design direction](../product/ui-design-direction.md)
  - [Product specification](../product/specification.md)

Spellbook uses shadcn-svelte source components with Bits UI, Svelte, and Tailwind. The first adopted
component is the shared [Button](../../frontend/src/lib/components/ui/button/Button.svelte), adapted
from the upstream implementation with its
[MIT notice](../../frontend/src/lib/components/ui/button/LICENSE). Dialogs use Bits UI. Account and
deck action groups use the shared
[ActionMenu](../../frontend/src/lib/components/ui/menu/ActionMenu.svelte). Dropdown option selectors
use the shared [Select](../../frontend/src/lib/components/ui/select/Select.svelte). The game and
theme controls and workspace header actions use
[TooltipButton](../../frontend/src/lib/components/ui/tooltip/TooltipButton.svelte). Inventory uses
the shared [FilterPopover](../../frontend/src/lib/components/ui/popover/FilterPopover.svelte) and
[ConfirmationDialog](../../frontend/src/lib/components/ui/dialog/ConfirmationDialog.svelte). Shell
uses the native browser window. Inventory entries, Groups and set choices use native page flow, with
window geometry only for Lazy ranges. Search uses the native window on its full route and one native
overflow viewport for the whole SearchOverlay. Shared menus use
[ScrollArea](../../frontend/src/lib/components/ui/scroll-area/ScrollArea.svelte). The
[design direction](../product/ui-design-direction.md) owns layout and branding.

shadcn-svelte supplies editable component source and Tailwind styling. The local Button uses
existing CSS variants and Svelte class arrays; it adds no CLI or class-composition dependency. Bits
UI supplies the keyboard, focus, and ARIA behavior for complex controls. Spellbook owns copied
source, local changes, upstream fix adoption, and composed workflow behavior. Keep native inputs,
checkboxes, radio groups, and buttons for simple form behavior. The avatar picker uses labeled
native radios and the shared [Avatar](../../frontend/src/lib/components/profile/Avatar.svelte)
renderer. Use the shared Select for ordinary option lists. The shared Pagination control is a narrow
exception: its native page-size select participates in a GET form with an Apply fallback before
JavaScript. Enhanced navigation remains owned by its caller. Do not add another Bits composition for
the same option-list purpose.

The shared Select owns neutral trigger and menu styling, selected checkmarks, portalling, disabled
options, and Bits keyboard behavior. Pass `options`, an accessible `label`, and a value or
`bind:value`. Set `iconOnly` for a compact filter trigger; its accessible name includes the selected
option. Callers must also display active filter values. Ordinary selectors retain the labeled input
trigger. Bind `triggerRef` when a host needs to focus a specific selector after opening its filter
popover. Use `name` for form submission instead of duplicating its hidden input. Keep selectors
inside their forms. Callers own filtering and save behavior. Scan selectors explicitly clear review
confirmation when their values change.

ActionMenu owns action lists, link and download items, keyboard navigation, and the shared menu
appearance. Items accept an optional decorative `icon` snippet; their text label still owns the
accessible name and menu typeahead. Creation and Add actions use `@lucide/svelte/icons/plus`,
including native form fallbacks. Use it for commands rather than option selection. Set `iconOnly` to
omit the chevron and use the shared icon-button styling. Without a custom trigger snippet, it
renders `@lucide/svelte/icons/ellipsis-vertical` while keeping `label` as the accessible name.
Custom triggers provide avatars or another appropriate icon. When a command opens a dialog, suppress
the menu's close autofocus while that dialog opens, then return focus to the menu trigger when the
dialog closes.

FilterPopover owns the portalled filter panel, trigger appearance and collision handling. Callers
own its fields, selected values and focus hooks. ConfirmationDialog uses Bits AlertDialog, owns the
overlay, title, description, error display and initial Cancel focus, and blocks Escape dismissal
while pending. Callers own the destructive form, pending state, cancellation and return-focus
target.

ScrollArea owns a vertical Bits viewport, themed thumb and reserved 10-pixel gutter. Bind
`viewportRef` for scroll position, restoration and virtual-range measurement. The
[wheel helper](../../frontend/src/lib/components/ui/scroll-area/wheel.ts) eases coarse wheel notches
over 100 milliseconds with a clamped target. Precision wheel input, touch, keyboard and thumb
dragging keep native behavior and cancel pending easing. Reduced motion bypasses easing. Nested
scrollers retain their input, and reaching a viewport boundary allows scroll chaining. Use
`viewportLabel` to name scrolling regions. Set `viewportTabindex` to `-1` in menus that already own
keyboard navigation. Select and ActionMenu keep native menu scrolling while reusing the shared
thumb.

TooltipButton gives game, theme and workspace header controls the same portal, collision handling,
focus, hover, and Escape behavior. Its `href` option renders a real link with `download` and
disabled support; otherwise it renders a button. Tooltips supplement accessible names. Separate
dialog layouts can use Bits Dialog directly when their content and workflows differ.

Add only components needed by implemented workflows. Inspect their dependencies, retain license
notices, and map styles to Spellbook's shared tokens. Review generated changes before using an
initializer; do not overwrite application styles or introduce a second theme system to obtain one
control. The CLI version does not version or update copied components.

Use SvelteKit 3's `#lib` package mapping with explicit `.ts` and `.svelte` extensions. Check
TypeScript 7 resolution and share the semantic tokens in `app.css`. The
[Kit installation guide](https://github.com/huntabyte/shadcn-svelte/blob/main/docs/content/installation/sveltekit.md),
[Tailwind 4 migration guide](https://github.com/huntabyte/shadcn-svelte/blob/main/docs/content/migration/tailwind-v4.md),
and
[package-import fixture](https://github.com/huntabyte/shadcn-svelte/tree/main/packages/cli/test/fixtures/config-pkg-imports)
provide integration references. Read the [local Bits UI index](./bits-ui.md) before changing its
controls.

Future component changes must satisfy the
[interface acceptance criteria](../product/specification.md#interface-acceptance) and follow the
[verification workflow](../operations/github-automation.md#browser-verification-and-evidence).

## UI icons

General UI icons use [`@lucide/svelte`](https://lucide.dev/) (ISC license, native Svelte 5 runes;
not the deprecated `lucide-svelte` package). Adding `@lucide/svelte` replaces ad-hoc manual UI SVGs
(including the removed `PlusIcon.svelte`) with a consistent, tree-shakable vector icon set without
introducing a second theme system.

Icon conventions:

- Import icons via static per-icon paths only (for example,
  `import Search from '@lucide/svelte/icons/search'`). Never use barrel imports from
  `@lucide/svelte`.
- Size icons at `16px` (`size={16}`) next to button, menu, or navigation labels with `gap-1` (`4px`,
  `--space-control-inline`) inline spacing.
- Size standalone icons (icon-only buttons, bottom-navigation items, and empty-state indicators) at
  `20px` (`size={20}`).
- Inherit icon color via `currentColor`, mark decorative icons `aria-hidden="true"`, and give every
  icon-only button an accessible name (`aria-label`).
- Keep `mana-font` strictly separated for MTG mana, rarity, card-type, deck, and planeswalker
  symbols.

## Analytics charts

The shared `frontend/src/lib/components/charts/` components use `d3-scale` for normalized
quantitative positioning and calendar scales and `d3-shape` for value-history paths, a solid Set Pie
and large Deck rings. These small, framework-independent modules supply chart mathematics without
adding a second component or theme system. Svelte renders server-compatible SVG and native controls
using the existing semantic palette. The [D3 scale documentation](https://d3js.org/d3-scale/linear)
and [line documentation](https://d3js.org/d3-shape/line) own the upstream APIs. `@types/d3-scale`
and `@types/d3-shape` supply development-only declarations.

The [Mebius charts gallery](https://www.mebius.design/freebies/charts) supplies visual ideas only.
The [selected mapping](../product/ui-design-direction.md#mebius-chart-adaptation) uses original
Svelte/D3 code without importing its React/Tailwind components, assets or packages. The selected A+
Dashboard uses a solid Set Pie, larger Deck rings and independent Finish, Condition and Extra copies
bars. Shared ProportionChart owns D3 geometry, accessible segment names and pointer/keyboard/tap
inspection for these presentations. Set shares group after the top five into Other; full Set and
zero-condition data remain in native disclosures. No permanent Set legend is rendered. Deck rings
retain raw owned/required counts, including exact, alternate and missing quantities, without
percentage rounding. Chart data remains available without JavaScript. On 2026-10-30 the upstream
gallery advertised a Figma file and React/TypeScript/Tailwind code, with a Download .fig action. The
download requires a free Mebius account; an unauthenticated request returned 401. No Figma file or
upstream component code was downloaded or adopted. The downloadable source would be a design
reference; production rendering remains Svelte/D3. Value history chooses padded adaptive bounds and
readable 1/2/5 cent tick steps with BigInt arithmetic before normalized D3 positioning. It preserves
small changes even above Number precision and does not force a zero baseline; enormous axis labels
use a relative range with exact amounts in the readout. The native observation slider supports
keyboard and touch inspection; the observations table retains full values, coverage and reporting
times without JavaScript. Missing dates and wholly unknown observations break lines, while captured
known zero remains a plotted value. Shared [design direction](../product/ui-design-direction.md) and
[frontend ownership](../architecture/frontend.md#private-value-presentation) govern composition and
data semantics.
