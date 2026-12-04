# Webfonts

The interface declares Manrope (headings) and Inter (body copy) in
`apps/web/src/app/globals.css`.

Both `@font-face` rules list `local()` first, then a self-hosted fallback:

```css
src: local('Manrope'), local('Manrope-Regular'),
     url('/fonts/Manrope-Variable.woff2') format('woff2');
```

## Adding the files

Drop these two variable font files into this directory to activate them:

| File                        | Family  | Weight range |
| --------------------------- | ------- | ------------ |
| `Manrope-Variable.woff2`    | Manrope | 200–800      |
| `Inter-Variable.woff2`      | Inter   | 100–900      |

Sources: [fonts.google.com/specimen/Manrope](https://fonts.google.com/specimen/Manrope)
and [fonts.google.com/specimen/Inter](https://fonts.google.com/specimen/Inter).

## If the files are missing

Nothing breaks. The browser requests the file, gets a 404, and falls through
to the next family in the stack — the system font. The build never depends on
a font CDN, so the project builds and runs offline.

This is deliberate: CI and developer machines may have no access to
`fonts.gstatic.com`, and a design system that cannot build without a network
call is a design system nobody can trust.
