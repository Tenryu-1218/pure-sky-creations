// Build pure-sky-creations/index.html from site-src/index.template.html and
// site-src/pieces.json, taking price and sold status from Square for every
// piece that names a Square item variation.
//
//   node scripts/build.mjs                 Square if SQUARE_ACCESS_TOKEN is set, else pieces.json as written
//   node scripts/build.mjs --offline       never call Square
//   node scripts/build.mjs --save-status   also write Square's sold status back into pieces.json
//   node scripts/build.mjs --square-file f.json   use a saved Square response instead of the API (testing)
//
// The token only needs ITEMS_READ and INVENTORY_READ. It is read from the
// environment and never written anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { renderGroup, marker } from './pieces.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };

const dataPath = path.join(root, 'site-src/pieces.json');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const tpl = fs.readFileSync(path.join(root, 'site-src/index.template.html'), 'utf8');
const outPath = path.join(root, 'pure-sky-creations/index.html');

const API = process.env.SQUARE_API_BASE || (process.env.SQUARE_ENVIRONMENT === 'sandbox' ? 'https://connect.squareupsandbox.com' : 'https://connect.squareup.com');
async function square(pathname, body) {
  const res = await fetch(API + pathname, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
      'Square-Version': '2025-01-23',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Square ${pathname} ${res.status}: ${JSON.stringify(json.errors || json)}`);
  return json;
}

async function fetchSquare(variationIds, locationId) {
  const objects = [];
  for (let i = 0; i < variationIds.length; i += 1000) {
    const r = await square('/v2/catalog/batch-retrieve', { object_ids: variationIds.slice(i, i + 1000), include_related_objects: true });
    objects.push(...(r.objects || []), ...(r.related_objects || []));
  }
  const counts = [];
  let cursor;
  do {
    const r = await square('/v2/inventory/counts/batch-retrieve', {
      catalog_object_ids: variationIds, location_ids: [locationId], states: ['IN_STOCK'], ...(cursor ? { cursor } : {}),
    });
    counts.push(...(r.counts || []));
    cursor = r.cursor;
  } while (cursor);
  return { objects, counts };
}

// Square's view of one variation: { status, priceCents, quantity } or null if unknown.
function squareState(id, snap, locationId) {
  const v = snap.objects.find((o) => o.id === id && o.type === 'ITEM_VARIATION');
  if (!v) return { status: 'sold', reason: 'not in catalog' };
  const item = snap.objects.find((o) => o.id === v.item_variation_data.item_id);
  const vd = v.item_variation_data;
  const priceCents = vd.price_money ? Number(vd.price_money.amount) : undefined;
  if (v.is_deleted || item?.is_deleted || item?.item_data?.is_archived) return { status: 'sold', priceCents, reason: 'archived' };
  const override = (vd.location_overrides || []).find((o) => o.location_id === locationId);
  if (override?.sold_out) return { status: 'sold', priceCents, reason: 'marked sold out' };
  if (vd.track_inventory === false) return { status: 'available', priceCents };
  const c = snap.counts.find((x) => x.catalog_object_id === id && x.location_id === locationId && x.state === 'IN_STOCK');
  const quantity = c ? Number(c.quantity) : 0;
  return { status: quantity > 0 ? 'available' : 'sold', priceCents, quantity };
}

const linked = data.pieces.filter((p) => p.square?.variationId);
const locationId = data.square?.locationId;
let snap = null;
if (opt('--square-file')) snap = JSON.parse(fs.readFileSync(opt('--square-file'), 'utf8'));
else if (!flag('--offline') && process.env.SQUARE_ACCESS_TOKEN) snap = await fetchSquare([...new Set(linked.map((p) => p.square.variationId))], locationId);
else if (!flag('--offline')) console.warn('SQUARE_ACCESS_TOKEN is not set: using the status written in pieces.json.');

const report = [];
const pieces = data.pieces.map((p) => {
  if (!snap || !p.square?.variationId) return p;
  const s = squareState(p.square.variationId, snap, locationId);
  const next = { ...p, priceCents: s.priceCents ?? p.priceCents };
  // "Pending" is a hold Skyler sets by hand; Square can still overrule it once the piece sells.
  if (!(p.status === 'pending' && s.status === 'available')) next.status = s.status;
  if (next.status !== p.status) report.push(`${p.id}: ${p.status} -> ${next.status}${s.reason ? ` (${s.reason})` : ''}`);
  return next;
});

let html = tpl;
const groups = [...new Set(pieces.map((p) => p.group))];
for (const g of groups) {
  const m = marker(g);
  if (!html.includes(m)) throw new Error(`Template has no slot for group "${g}"`);
  html = html.replace(m, renderGroup(pieces.filter((p) => p.group === g), { archiveSold: !flag('--no-archive') }));
}
const left = html.match(/<!-- @pieces [^ ]+ -->/);
if (left) throw new Error(`No pieces for template slot ${left[0]}`);
fs.writeFileSync(outPath, html);

if (flag('--save-status') && snap) {
  data.pieces = data.pieces.map((p) => {
    const n = pieces.find((x) => x.id === p.id);
    if (!p.square?.variationId) return p;
    const { priceCents, ...rest } = p;
    return { ...rest, status: n.status, ...(n.priceCents != null ? { priceCents: n.priceCents } : {}) };
  });
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n');
}

const avail = pieces.filter((p) => p.status === 'available').length;
console.log(`Built ${path.relative(root, outPath)}: ${pieces.length} pieces, ${avail} available, ${linked.length} linked to Square${snap ? '' : ' (Square not read)'}.`);
for (const r of report) console.log('  ' + r);
