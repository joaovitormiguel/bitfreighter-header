# Bitfreighter homepage prototype

Staged at https://joaovitormiguel.github.io/bitfreighter-header/

**The idea.** A hand holds a plug next to a socket, beside the headline "WE DO EDI. WE DO QUOTING." The first small scroll puts the plug in. The socket's cable turns green and feeds a rail, a light runs along the rail once, and the six steps of a load light up as it passes, left to right, with nothing to click: quote it, accept it, receive it, update it, track it, invoice it.

Each step in the row is kept plain: a line icon, a number, the title, one sentence and the result. The painted illustrations only show when a step is opened.

This version follows the client's feedback of 8 December 2026: no long scroll, no click to plug in, the steps play by themselves and sideways, no "without Bitfreighter" story, and a "See the product in action" prompt that comes to the visitor.

- **Two products.** Step 1 is LiveQuote, "your consolidated spot board". Steps 2 to 6 are ShipperConnect (EDI between your TMS and your shippers'). The page does not say LiveQuote connects to the TMS. A bracket under the steps shows which product covers which.
- **Opening a step.** Each step is a button. It opens the fuller description and the painted picture underneath (text only, inline, on a phone).
- **See the product in action.** The green button in the hero, a slim strip that slides up from the bottom a moment after the steps have played (or after six seconds without a scroll), and the last block all open the same popup: a tile for each product and "Book a live demo". The tiles are placeholders for a tour or video; for now they open the product pages.
- **Phone and tablet** (under 1000px wide): the cord runs down the left margin and the steps stack as compact rows. Each row lights as it comes on screen.

## Three versions to compare

| Link | What it is |
|---|---|
| `/` | The page does it: plugs in on the first scroll, steps play by themselves. |
| `/?mode=interactive` | Same layout, but the visitor plugs it in (bring the plug to the socket, or click it) and can pull it out again. |
| `/scroll/` | The earlier long page: the cord runs down through six full-height steps and ends in the grid of six gated lanes. Kept as it was before the feedback. |

## Files

| File | What it is |
|---|---|
| `index.html` | The page: nav, hero, six steps, closing block, the popup and the strip. All copy lives here. |
| `page.css` | Styles. Under 1000px wide the steps stack and the cord moves to the left margin. |
| `page.js` | Hero layout, the plug, the cord and rail, the running light, what lights when, opening a step, the popup. No build step, no dependencies. |
| `assets/` | The hand with the plug, the socket, six painted step illustrations, the logo (and the truck used by `/scroll/`). |
| `scroll/` | The earlier long page, with its own `index.html`, `page.css` and `page.js`. It shares `assets/`. |

## Looking at it

- Add `?hand=left` to the URL to see the hero the other way round (hand on the left, headline on the right).
- With reduced motion on, the page opens already plugged in and nothing animates.
- For checking without waiting on real frames, the console has `__page.step(2000)` (run two seconds at once), `__page.plug()`, `__page.pull()` and `__page.state()`.

## To run it locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173/

## Status

Working prototype. All copy is drafted from the current site and has not been reviewed by the client. Shippers, prices and EDI results in the chips and in the popup are placeholders.

The eight earlier header tests (night yard, the hand, mountain, connector, night road, office, conveyor, drawbridges) were removed from `main`; they are kept at the `options-archive` tag.
