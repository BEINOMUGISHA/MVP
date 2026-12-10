# Design system previews

Screenshots of the WEB INFO-NET design system, captured from the running
application with headless Chrome.

Regenerate them with:

```bash
pnpm dev:web                      # or a production `next start`
bash tools/capture-design-system.sh
```

Each image is a viewport-sized capture of one section — not a full-page
strip — so the set reads like a specification sheet.

## Public site

| File                  | Width  | Shows              |
| --------------------- | ------ | ------------------ |
| `01-home-desktop.png` | 1440px | Home page, desktop |
| `18-home-tablet.png`  | 834px  | Home page, tablet  |
| `21-home-mobile.png`  | 390px  | Home page, mobile  |

## Design system

| File                                 | Width  | Section                         |
| ------------------------------------ | ------ | ------------------------------- |
| `02-design-system-brand.png`         | 1440px | Brand identity and lockups      |
| `03-design-system-colour.png`        | 1440px | Palette, surfaces, semantics    |
| `04-design-system-typography.png`    | 1440px | The type scale                  |
| `05-design-system-spacing.png`       | 1440px | Spacing scale and layout tokens |
| `06-design-system-radius.png`        | 1440px | Border radius                   |
| `07-design-system-shadows.png`       | 1440px | Shadow elevations               |
| `08-design-system-buttons.png`       | 1440px | Button variants, sizes, states  |
| `09-design-system-forms.png`         | 1440px | Inputs, selects, toggles        |
| `10-design-system-dropdowns.png`     | 1440px | Native select and menu          |
| `11-design-system-cards.png`         | 1440px | Property and dashboard cards    |
| `12-design-system-navigation.png`    | 1440px | Sidebar, top bar, tab bar       |
| `13-design-system-dialogs.png`       | 1440px | Dialog trigger and anatomy      |
| `14-design-system-notifications.png` | 1440px | Toast triggers                  |
| `15-design-system-loading.png`       | 1440px | Skeletons                       |
| `16-design-system-states.png`        | 1440px | Empty and error states          |

## Responsive variants

| File                                  | Width  | Shows                          |
| ------------------------------------- | ------ | ------------------------------ |
| `17-dashboard-desktop.png`            | 1440px | Agency dashboard, desktop      |
| `19-dashboard-tablet.png`             | 834px  | Agency dashboard, tablet       |
| `22-dashboard-mobile.png`             | 390px  | Agency dashboard, mobile       |
| `20-design-system-cards-tablet.png`   | 834px  | Property cards, tablet         |
| `23-design-system-cards-mobile.png`   | 390px  | Property cards, mobile         |
| `24-design-system-forms-mobile.png`   | 390px  | Form fields, mobile            |
| `25-design-system-buttons-mobile.png` | 390px  | Buttons, mobile                |
| `26-design-system-states-mobile.png`  | 390px  | Empty and error states, mobile |

## Motion and typography

Captured from the production build while the motion layer was introduced.

| File                              | Width  | Shows                                     |
| --------------------------------- | ------ | ----------------------------------------- |
| `27-home-desktop-motion.png`       | 1440px | Home page hero, desktop                   |
| `28-home-featured-cards.png`       | 1440px | Featured property cards, desktop          |
| `29-home-mobile-motion.png`        | 390px  | Home page, mobile                         |
| `30-design-system-motion.png`      | 1440px | The motion section of the design system   |
| `31-home-reduced-motion.png`       | 1440px | Home page with reduced motion asked for   |
| `32-home-locations.png`            | 1440px | The popular locations band, desktop       |

These are captured with headless Chrome against `next start`, the same way
the set above is. They are kept apart from the design system previews because
they show a page in motion rather than a section of the gallery.

## How the captures work

Two details make them deterministic:

- The gallery's `?only=<section>` parameter renders a single section with the
  page chrome hidden, so the section starts at the top of the page and no
  scrolling is involved.
- The app is rendered inside an iframe of an exact width
  (`/__qa/capture-frame.html`). Chrome enforces a minimum window width of
  around 500px on Windows, so a plain `--window-size=390,844` would lay the
  page out at the minimum and crop the screenshot instead of rendering it at
  390px.

The raw captures are trimmed back to the viewport by `tools/crop-captures.py`.
