# bitfreighter-header

Staging ground for Bitfreighter homepage header options. Each option is a working prototype in plain HTML, CSS and JavaScript, with no build step and no dependencies.

| Option | Folder | Idea |
| --- | --- | --- |
| 01 Night yard | `night-yard/` | The office works the night on its own: requests get priced, tenders get accepted over EDI, the truck leaves. |
| 02 The hand | `the-hand/` | One hand holds the EDI connection, the other prices every truck. Pull the plug and the trucks line up, waiting on a human. |
| 03 The mountain | `mountain/` | The shipper is on one side of a mountain and your office on the other. With nobody on the summit every message waits on a human; with Bitfreighter there, quotes and EDI cross on their own and the trucks move. |
| 04 The connector | `connector/` | A circuit between the shipper and your TMS: four lanes, each with a gate that needs a human. One Bitfreighter plug feeds all four gates. Plugged in, everything flows; pulled out, messages pile up at each gate and the trucks wait. Left unplugged, a hand comes and plugs it back in. |
| 05 The night road | `night-road/` | Three checkpoint booths on a mountain road: quote, accept, update. Unplugged, the booths are dark, the lights are red and a truck waits at each one. Plugged in, the booths light up, the barriers lift and the trucks roll through. |
| 06 The office | `office/` | A freight office cut open like a dollhouse: quotes, tenders, tracking, billing. Unplugged, every room is dark, the phones ring and trucks line up outside. Plugged in, the rooms light up and the work gets done with nobody at the desks. |
| 07 The conveyor | `conveyor/` | One belt past three desks and into a trailer. Unplugged, the lamps are off and boxes pile up at each desk. Plugged in, each box gets its three green dots and rides into the trailer. |
| 08 The drawbridges | `drawbridges/` | A map seen from above: the shipper on one bank of a river, your office on the other, and four roads between them (quote, tender, update, invoice), each with its own drawbridge. Unplugged, every bridge is up and trucks queue at the water on both banks. Plugged in, all four come down together and the trucks cross. |

`index.html` lists the options. `shared/` holds the nav, base styles and logo that every option uses. Options 05 to 08 also share the plug, socket and hand (`shared/power.js`, `shared/power.css`, `shared/art/`): each scene only says what happens when the power goes on or off.

## Run it

Any static server works:

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## Add an option

1. Copy an existing folder and rename it.
2. Keep `../shared/base.css` and `../shared/nav.js`; put the option's own art in its `assets/` folder.
3. Add a card for it in `index.html`.

## Notes

- On very wide windows the painted scenes stop growing before their top and bottom get cropped, and their sides fade into the page (`shared/edges.js`).
- Lanes, prices and times are placeholders.
- The art is painted in layers (a background plate plus cut-out sprites) so the pages can move things without 3D.
- Each page exposes a small test hook (`__yard.step(ms)`, `__hand.step(ms)`, `__mountain.step(ms)`, `__connector.step(ms)`, and `__bf.step(ms)` on options 05 to 08) that runs the sequence forward without waiting.
