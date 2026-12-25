// /buy/<piece-id>: ask for a ZIP code, then send the buyer to a Square checkout
// link with shipping to that ZIP, for a piece that is in stock.
//
// Links made through the Square API take one payment each and don't check stock
// themselves. So this function reads stock before it hands out a link, reuses
// an unpaid link only for the same ZIP and only for a short time, and deletes
// its own older unpaid links so a forgotten tab can't pay for a sold piece.
//
// Needs SQUARE_ACCESS_TOKEN with ITEMS_READ, INVENTORY_READ, ORDERS_READ,
// ORDERS_WRITE and PAYMENTS_WRITE. Without it, or if Square fails, the buyer
// goes to the contact form. Shipping prices are in site-src/shipping.json.
import data from '../../site-src/pieces.json' with { type: 'json' };
import { packageFor, shippingCents } from '../lib/shipping.mjs';
import { zipPage } from '../lib/zip-page.mjs';

const API = process.env.SQUARE_API_BASE || 'https://connect.squareup.com';
const LOCATION = data.square?.locationId;

async function square(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
      'Square-Version': '2025-01-23',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Square ${path} ${res.status}: ${JSON.stringify(json.errors || json)}`);
  return json;
}

export async function inStock(variationId) {
  const [{ object: v }, counts] = await Promise.all([
    square('GET', `/v2/catalog/object/${variationId}`),
    square('POST', '/v2/inventory/counts/batch-retrieve', { catalog_object_ids: [variationId], location_ids: [LOCATION], states: ['IN_STOCK'] }),
  ]);
  const vd = v?.item_variation_data || {};
  if (!v || v.is_deleted) return 0;
  if ((vd.location_overrides || []).some((o) => o.location_id === LOCATION && o.sold_out)) return 0;
  if (vd.track_inventory === false) return Infinity;
  const c = (counts.counts || []).find((x) => x.catalog_object_id === variationId);
  return c ? Number(c.quantity) : 0;
}

// A link's order stays DRAFT until someone pays; after that (or if it is
// canceled) the link can't be used again.
const used = (o) => o.state !== 'DRAFT';

// Every Square checkout link for this variation, newest first, with its order.
export async function linksFor(variationId) {
  const links = [];
  let cursor;
  do {
    const r = await square('GET', `/v2/online-checkout/payment-links?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    links.push(...(r.payment_links || []));
    cursor = r.cursor;
  } while (cursor);
  const ids = links.map((l) => l.order_id).filter(Boolean);
  const orders = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const r = await square('POST', '/v2/orders/batch-retrieve', { location_id: LOCATION, order_ids: ids.slice(i, i + 100) });
    for (const o of r.orders || []) orders.set(o.id, o);
  }
  return links
    .map((l) => ({ link: l, order: orders.get(l.order_id) }))
    .filter((x) => x.order && (x.order.line_items || []).some((li) => li.catalog_object_id === variationId))
    .sort((a, b) => String(b.link.created_at).localeCompare(String(a.link.created_at)));
}

const HOLD_MS = 30 * 60 * 1000;
const OURS = 'Website: ';

// ship is { zip, cents }, or null for a piece with no package set.
export async function checkoutUrl(piece, ship) {
  const variationId = piece.square.variationId;
  const fee = ship && { name: `Estimated shipping to ${ship.zip} (USPS)`, charge: { amount: ship.cents, currency: 'USD' } };
  const all = await linksFor(variationId);
  const now = Date.now();
  const open = all.filter((x) => !used(x.order) && x.link.description?.startsWith(OURS));
  const fresh = (x) => now - Date.parse(x.link.created_at) < HOLD_MS;
  const stale = open.filter((x) => !fresh(x));
  await Promise.all(stale.map((x) => square('DELETE', `/v2/online-checkout/payment-links/${x.link.id}`)
    .catch((err) => console.error(err))));

  const same = open.find((x) => {
    const f = x.link.checkout_options?.shipping_fee;
    return fresh(x) && f?.name === fee?.name && f?.charge?.amount === fee?.charge.amount;
  });
  if (same) return same.link.url;
  // Clicks that race here share a key, so they make one link, not several. The
  // newest used order and the time slot keep a paid or deleted link from coming back.
  const after = all.find((x) => used(x.order))?.order.id || 'first';
  const r = await square('POST', '/v2/online-checkout/payment-links', {
    idempotency_key: `psc-${variationId}-${after}-${ship ? `${ship.zip}-${ship.cents}` : 'none'}-${Math.floor(now / HOLD_MS)}`.slice(0, 192),
    description: `${OURS}${piece.id}`,
    order: { location_id: LOCATION, line_items: [{ catalog_object_id: variationId, quantity: '1' }], pricing_options: { auto_apply_taxes: true } },
    checkout_options: { ask_for_shipping_address: true, ...(fee && { shipping_fee: fee }) },
    ...(ship && { pre_populated_data: { buyer_address: { postal_code: ship.zip, country: 'US' } } }),
  });
  return r.payment_link.url;
}

const redirect = (to) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });
const page = (html, status = 200) => new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export default async (req) => {
  const url = new URL(req.url);
  const id = url.pathname.split('/').filter(Boolean).pop();
  const piece = data.pieces.find((p) => p.id === id);
  if (!piece) return redirect('/#work');
  // Held by hand (pending sale, on display): not for sale, whatever Square's stock says.
  if (piece.status === 'pending') return redirect(`/#${piece.group}`);
  if (!piece.square?.variationId || !process.env.SQUARE_ACCESS_TOKEN) return redirect('/#contact');
  try {
    if (!(await inStock(piece.square.variationId) > 0)) return redirect(`/?sold=${encodeURIComponent(id)}#${piece.group}`);
    const pkg = packageFor(piece);
    if (!pkg) return redirect(await checkoutUrl(piece, null));
    const typed = url.searchParams.get('zip');
    if (typed === null) return page(zipPage(piece));
    const zip = (typed.trim().match(/^(\d{5})(-?\d{4})?$/) || [])[1];
    const cents = zip ? shippingCents(pkg, zip) : null;
    if (cents === null) return page(zipPage(piece, typed), 422);
    return redirect(await checkoutUrl(piece, { zip, cents }));
  } catch (err) {
    console.error(err);
    return redirect('/#contact');
  }
};

export const config = { path: '/buy/*' };
