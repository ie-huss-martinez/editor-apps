# 0014. The hub's PDF tools: a grid-and-panel flow, with thumbnails drawn on a canvas

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

The hub's four PDF tools (merge, split, rotate, delete pages) were a drop zone above a form. Huss decided on 2026-12-29 that they take the layout and flow of ilovepdf.com, not its brand: choose files, work on a grid of cards beside an options panel, then a result screen. They keep the site's teal accent, ui's tokens and icons, and their own wording.

A grid of pages needs pictures of the pages. [ADR 0013](0013-a-site-of-browser-tools-on-the-apex-domain.md) allows no `blob:` or `data:` image (`img-src 'self'`), no inline script or style, and no browser access while rendering.

## Decision

- **Thumbnails are drawn on a `<canvas>`** by pdf-sdk's headless engine (`renderPage`), as the image tools draw their previews, so the policy is unchanged.
- **Only pages near the screen are drawn,** at most 144 by 188 CSS pixels, one at a time per file, and a drawing is stopped when its page is turned or removed or the tool goes. Pages that scroll away keep their small picture.
- **A file's document stays open only while pages are being drawn,** and closes after 30 seconds idle, or at once when the file is removed or the tool unmounts, so a 300 MB file isn't held while it is only listed. It reopens if another page is asked for.
- **One grid component serves the four tools** (`tools/pdf/grid.tsx`). It is one tab stop with arrow-key movement; where order matters, Alt+Arrow keys, buttons and dragging reorder, and each move or removal is announced through a live region. Page-picking cards are toggle buttons, and the page-list field stays and mirrors the picked pages.
- **Rotate turns pages one by one** (and all at once), replacing the single turn applied to a typed page list.
- **The home page's cards get an icon per tool,** from ui's icon set, rendered as inline SVG at build time, tinted by category from ui's palette.

## Alternatives considered

- **ui's `ReorderableList` as the grid:** its rows and cells are a vertical list; a card grid needs its own layout and keys.
- **Object-URL or data-URL images:** need `blob:` or `data:` in `img-src`, which the site refuses.
- **Keeping every document open for the tool's life:** simpler, but costs the file's size in memory per file.

## Consequences

- No policy change, and the SDK still loads only once a file is chosen.
- Reopening an idle large file to draw a newly scrolled-in page costs one read of the file.
