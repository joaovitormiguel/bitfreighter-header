# bitfreighter-header

Staging ground for Bitfreighter homepage header options. Each option is a working prototype in plain HTML, CSS and JavaScript, with no build step and no dependencies.

| Option | Folder | Idea |
| --- | --- | --- |
| 01 Night yard | `night-yard/` | The office works the night on its own: requests get priced, tenders get accepted over EDI, the truck leaves. |
| 02 The hand | `the-hand/` | One hand holds the EDI connection, the other prices every truck. Pull the plug and the trucks line up, waiting on a human. |
| 03 The mountain | `mountain/` | The shipper is on one side of a mountain and your office on the other. With nobody on the summit every message waits on a human; with Bitfreighter there, quotes and EDI cross on their own and the trucks move. |
| 04 The connector | `connector/` | A circuit between the shipper and your TMS: four lanes, each with a gate that needs a human. One Bitfreighter plug feeds all four gates. Plugged in, everything flows; pulled out, messages pile up at each gate and the trucks wait. Left unplugged, a hand comes and plugs it back in. |

`index.html` lists the options. `shared/` holds the nav, base styles and logo that every option uses.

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

- Lanes, prices and times are placeholders.
- The art is painted in layers (a background plate plus cut-out sprites) so the pages can move things without 3D.
- Each page exposes a small test hook (`__yard.step(ms)`, `__hand.step(ms)`, `__mountain.step(ms)`, `__connector.step(ms)`) that runs the sequence forward without waiting.
