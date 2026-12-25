// /buy/<piece-id>: send the buyer to a Square checkout link that is in stock
// and not yet used.
//
// Links made through the Square API take one payment each and don't check
// stock themselves. So on every click this function:
//   1. reads the piece's stock from Square, and sends the buyer back to the
//      piece (marked sold) if none is left;
//   2. looks for an unpaid checkout link for that item and uses it;
//   3. if every link for it has been paid, makes the next one.
// Each click handles one piece from start to finish, so links and stock stay in
// step. Two buyers who click together get the same link; Square lets one of
// them pay, and the other is asked to click again, which issues the next link.
//
// Needs SQUARE_ACCESS_TOKEN with ITEMS_READ, INVENTORY_READ, ORDERS_READ,
// ORDERS_WRITE and PAYMENTS_WRITE. Without it, or if Square fails, the buyer
// goes to the link saved in pieces.json, or to the contact form.
import data from '../../site-src/pieces.json' with { type: 'json' };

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

export async function checkoutUrl(piece) {
  const variationId = piece.square.variationId;
  if (!(await inStock(variationId) > 0)) return null;
  const all = await linksFor(variationId);
  const open = all.find((x) => !used(x.order));
  if (open) return open.link.url;
  // The key names the newest paid order, so clicks that race here make one link, not several.
  const after = all[0]?.order.id || 'first';
  const r = await square('POST', '/v2/online-checkout/payment-links', {
    idempotency_key: `psc-${variationId}-${after}`.slice(0, 192),
    description: `Website: ${piece.id}`,
    order: { location_id: LOCATION, line_items: [{ catalog_object_id: variationId, quantity: '1' }], pricing_options: { auto_apply_taxes: true } },
    checkout_options: { ask_for_shipping_address: true },
  });
  return r.payment_link.url;
}

const redirect = (to) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });

export default async (req) => {
  const id = new URL(req.url).pathname.split('/').filter(Boolean).pop();
  const piece = data.pieces.find((p) => p.id === id);
  if (!piece) return redirect('/#work');
  // Held by hand (pending sale, on display): not for sale, whatever Square's stock says.
  if (piece.status === 'pending') return redirect(`/#${piece.group}`);
  const fallback = piece.status === 'available' && piece.checkoutUrl ? piece.checkoutUrl : '/#contact';
  if (!piece.square?.variationId || !process.env.SQUARE_ACCESS_TOKEN) return redirect(fallback);
  try {
    const url = await checkoutUrl(piece);
    return redirect(url || `/?sold=${encodeURIComponent(id)}#${piece.group}`);
  } catch (err) {
    console.error(err);
    return redirect(fallback);
  }
};

export const config = { path: '/buy/*' };
