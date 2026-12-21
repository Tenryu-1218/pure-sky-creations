# Pieces as data

The piece cards in the Pieces section (jewelry, calligraphy, sumi-e) are no longer hand-written in
`pure-sky-creations/index.html`. They are generated from two files here:

- `pieces.json` holds one record per piece: title, spec, description paragraphs, photos and alt text,
  status, and (optionally) the Square item it is sold as.
- `index.template.html` is the rest of the page. Each `<!-- @pieces group -->` line is where one group's
  cards go.

`node scripts/build.mjs` writes `pure-sky-creations/index.html` from them. Netlify runs it on every deploy.

## Linking a piece to Square

Add the variation ID of its Square item:

```json
"square": { "variationId": "LOYJWCHJPYKLR37AV6ZVWXJX", "itemName": "Azure Souls" }
```

At build time the piece then takes from Square:

- **Price**: shown in place of "Available".
- **Sold status**: sold when its in-stock count at the studio location is 0, when it is marked sold out
  for that location, or when the item is archived or deleted. A sale at a market and a sale online draw
  down the same count.
- **Pending sale**: a hold you set by hand (`"status": "pending"`). Square keeps it on hold while the
  piece is in stock, and marks it sold once it sells.

Sold pieces move to the end of their group, which keeps them on the page as the archive.

`itemName` is only a reminder for people reading the file. Pieces without `square` use the `status`
written in the file (`available`, `pending`, `sold`).

## Buy links

A piece with `"checkoutUrl": "https://square.link/u/..."` points its Acquire button at that Square
checkout while it is available. Without one, Acquire goes to the contact form as before.

## Square access

The build reads `SQUARE_ACCESS_TOKEN` from the environment (Netlify: Site configuration, Environment
variables). It needs a production access token from a Square Developer app with `ITEMS_READ` and
`INVENTORY_READ`. If the token is missing, the build uses the statuses written in `pieces.json`. If
Square answers with an error, the build fails and Netlify keeps the last good deploy live.

`pieces.json` also keeps the last price and status read from Square, so a build without the token
shows the same page. To refresh the committed page and `pieces.json` from Square on your own machine:

```bash
SQUARE_ACCESS_TOKEN=... node scripts/build.mjs --save-status
```

## Importing a new design export

After copying a new `index.html` from the design tool into `pure-sky-creations/`, run

```bash
node scripts/extract.mjs        # page -> index.template.html + pieces.json (keeps Square links)
node scripts/build.mjs
```

`extract.mjs` matches pieces by title, so a renamed piece loses its Square link and is reported.
