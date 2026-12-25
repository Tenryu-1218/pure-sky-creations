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
(`netlify/functions/buy.mjs`). It:

1. reads the piece's stock from Square, and sends the buyer back to the piece, marked sold, if none is left;
2. asks for the ZIP code the piece is going to, and works out shipping (see below);
3. sends the buyer to a Square checkout link with that shipping charge, reusing an unpaid one made for the
   same ZIP in the last 30 minutes, or making the next one.

Checkout links made through the Square API take one payment each and don't check stock. So whenever the
function hands out a link, it deletes its own unpaid links for that piece that are older than 30 minutes.
Otherwise an old tab could still pay for a piece that has sold. It only deletes links it made (their
description starts with `Website:`).

If the token is missing or Square fails, the buyer goes to the contact form. Pieces without a Square link
but with a `checkoutUrl` link straight to it. Pieces with neither go to the contact form, with the piece
named in the message, and say "Inquire to purchase".

## Shipping

`shipping.json` holds the USPS Ground Advantage prices, the USPS zone chart for ZIP 483xx, and the
packages. A package is looked up by piece id first, then by group:

```json
"packages": {
  "jewelry-pendants": { "lb": 0.5 },
  "some-piece-id": { "lb": 6, "in": [30, 14, 4] }
}
```

`lb` is the packed weight and `in` the box size in inches. Give the size for anything over a cubic foot
or longer than 22 inches, because USPS charges more for those. Prices go up to 20 lb, counting size. **A piece with no package is sold with no
shipping charge and no ZIP step.** The charge is postage only: no insurance beyond the $100 USPS includes,
and nothing for packaging.

The buyer can still type a different address on Square's page. The shipping line on the order names the ZIP
that was charged for, so compare the two before mailing.

When USPS changes its prices, update `ratesByLb` (pounds, then zones 1 to 8) and `fees`.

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
