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
  To say why, add a label, such as `"statusLabel": "Currently on display"`. A held piece can't be bought
  through `/buy/` either. Remove the label and set `"status": "available"` to sell it again.

Sold pieces move to the end of their group, which keeps them on the page as the archive.

`itemName` is only a reminder for people reading the file. Pieces without `square` use the `status`
written in the file (`available`, `pending`, `sold`).

## Buy links

For a piece linked to Square, Acquire points at `/buy/<piece-id>`, a Netlify function
(`netlify/functions/buy.mjs`). On each click it:

1. reads the piece's stock from Square, and sends the buyer back to the piece, marked sold, if none is left;
2. uses that item's unpaid Square checkout link, if one exists;
3. otherwise makes the next link and uses that one.

Checkout links made through the Square API take one payment each, so an item with several in stock
(the origami earrings) gets a fresh link after every sale. Each click handles one piece from start to
finish. Clicks that arrive together share one link instead of each making their own. Square lets one of
those buyers pay, and anyone else who clicks again gets the next link.

`checkoutUrl` in `pieces.json` is the fallback: the function sends buyers there if it has no token or
Square fails. Pieces without a Square link but with a `checkoutUrl` link straight to it. Pieces with
neither go to the contact form, with the piece named in the message, and say "Inquire to purchase".

## Square access

The build and the buy function both read `SQUARE_ACCESS_TOKEN` from the environment (Netlify: Site
configuration, Environment variables). Use a production access token from a Square Developer app. The
build needs `ITEMS_READ` and `INVENTORY_READ`. The buy function also needs `ORDERS_READ`, `ORDERS_WRITE`
and `PAYMENTS_WRITE`. If the token is missing, the build uses the statuses written in `pieces.json`. If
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
