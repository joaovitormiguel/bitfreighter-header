# Bitfreighter homepage prototype

One page, staged at https://joaovitormiguel.github.io/bitfreighter-header/

**The idea.** Bitfreighter is the one connection between a broker or carrier's TMS and their shippers. The hero shows it as a plug: a hand holds the plug next to a socket, with the headline "WE DO EDI. WE DO QUOTING." on the other side. The socket's cord runs down the whole page through six steps of a load: quote it, accept it, receive it, update it, track it, invoice it.

- **Unplugged** (how the page opens): every step is stuck and says who it is waiting on.
- **Plugged in** (the visitor does it: bring the plug to the socket, or click or tap it): current runs down the cord as you scroll, and each step it reaches starts running.
- **The grid** (where the cord ends): six lanes between the shipper and your TMS, one for each step, each with a gate that needs a human. The cord feeds one rail that reaches every gate. Unplugged, messages queue at the gates and trucks wait on the road; when the current arrives all six open and the trucks leave. It is the "connector" header test (kept at `options-archive`), rebuilt with six lanes and fed by the page's cord instead of its own plug.
- A small switch follows you down the page so you can pull the plug, or plug it back in, from anywhere.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: nav, hero, six steps, the grid, closing block. All copy lives here, including each step's "on" and "off" lines (`data-on-*`, `data-off-*`). |
| `page.css` | Styles. Under 900px wide the cord moves to the left margin and the steps stack. |
| `page.js` | Hero layout, the plug, the cord's path, the current, the on/off states and the grid at the end. No build step, no dependencies. |
| `assets/` | The hand with the plug, the socket, six painted step illustrations, the truck for the grid, the logo. |

## Looking at it

- Add `?hand=left` to the URL to see the hero the other way round (hand on the left, headline on the right).
- With reduced motion on, nothing follows the cursor and the current does not animate; a click still plugs it in.
- For checking without waiting on real frames, the console has `__page.step(2000)` (run two seconds at once), `__page.plug()`, `__page.pull()` and `__page.state()`.

## To run it locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173/

## Status

Working prototype. Step copy is drafted from the current site's "How it works" section and has not been reviewed by the client. Loads, prices and timings in the chips are placeholders.

The eight earlier header tests (night yard, the hand, mountain, connector, night road, office, conveyor, drawbridges) were removed from `main`; they are kept at the `options-archive` tag.
