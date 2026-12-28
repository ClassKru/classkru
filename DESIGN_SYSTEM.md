# ClassKru Design System

The signed-in workspace uses the dashboard’s Studio surfaces as its reference.
Shared tokens live in `css/design-system.css`, imported last by
`css/16-sidebar-redesign.css`. The Phase styles consume these tokens for the
existing screens and controls.

## Typography

Use `var(--ds-font)` for interface text. PhaseDM and PhaseThai are the existing
CSS aliases for the bundled DM Sans and Noto Sans Thai variable fonts. Navigation
uses the standard family names for the same files. Their
licenses are in `assets/landing-v2/dm-sans.txt` and
`assets/landing-v2/noto-sans-thai.txt`.

| Role | Size | Weight |
| --- | --- | --- |
| Page heading | 28px | 650 |
| Card heading | 18px | 600 |
| Body | 15px | 400 |
| Navigation and buttons | 14px | 600 |
| Navigation icon | 22px | 400 |
| Button icon | 18px | 400 |

Mobile headings may shrink to fit. The six-slot bottom navigation uses an
11px single-line label with an accessible button name. Mobile form fields
use at least 16px text to avoid automatic zoom. Keep the icon font at regular
weight and disable synthetic font styling consistently across screens.

## Controls and surfaces

Primary actions and form fields are 44px high, secondary actions 40px, and
compact card actions 36px. Cards use an 18px radius. Use the shared 4, 8, 12,
16, 24 and 32px spacing tokens where appropriate. Dense score grids,
attendance status controls, print layouts, floating widgets and public pages
retain their specialized dimensions and semantics.

Reuse the existing Studio theme colors and semantic status colors. Preserve
keyboard focus, disabled states, reduced motion, dark mode and eye-care mode.
Keep existing controls, links and behavior intact when changing presentation.

## Verification

Run `node --test tests/design-system.test.cjs` for the portable contract checks.
The browser check in `tests/design-system-browser.cjs` uses a locally installed
Playwright with Firefox and WebKit. Set `PLAYWRIGHT_HOME` to the directory
containing `node_modules/playwright` and optionally
`PLAYWRIGHT_BROWSERS_PATH`. Set `PHASE5_ICON_DIR` to a local directory with
the HugeIcons `icons.css` and `hgi-stroke-rounded.woff2` for offline checks.
Set `PHASE5_SCREENSHOTS` to save previews outside the repository. The fixture
serves local files and uses no accounts or backend.
