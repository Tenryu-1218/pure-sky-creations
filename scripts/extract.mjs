// Turn a full page (e.g. a fresh design export) into the template plus
// pieces.json. Square links and other data already in pieces.json are kept,
// matched by piece id.
//
//   node scripts/extract.mjs [page.html]      (default: pure-sky-creations/index.html)
import fs from 'node:fs';
import path from 'node:path';
import { findGrids, parseCards, marker } from './pieces.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const src = path.resolve(process.argv[2] || path.join(root, 'pure-sky-creations/index.html'));
const dataPath = path.join(root, 'site-src/pieces.json');
const tplPath = path.join(root, 'site-src/index.template.html');

const html = fs.readFileSync(src, 'utf8');
const grids = findGrids(html);
const prevData = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : {};
const old = prevData.pieces || [];
const keep = new Map(old.map((p) => [p.id, p]));
const KEEP = ['square', 'priceCents', 'checkoutUrl', 'checkoutVia', 'note'];

const pieces = [];
let tpl = html;
for (const g of [...grids].reverse()) {
  const cards = parseCards(g.inner, g.group);
  for (const c of cards) {
    const prev = keep.get(c.id);
    if (prev) for (const k of KEEP) if (prev[k] !== undefined) c[k] = prev[k];
    // A piece linked to Square takes its status from Square at build time.
    if (prev && prev.square && c.status !== 'pending') c.status = prev.status;
  }
  pieces.unshift(...cards);
  tpl = tpl.slice(0, g.start) + marker(g.group) + tpl.slice(g.end);
}
const ids = new Set();
for (const p of pieces) { if (ids.has(p.id)) throw new Error(`Duplicate piece id ${p.id}`); ids.add(p.id); }
const dropped = old.filter((p) => !ids.has(p.id)).map((p) => p.id);

fs.mkdirSync(path.dirname(dataPath), { recursive: true });
fs.writeFileSync(tplPath, tpl);
// Keep top-level settings such as square.locationId.
fs.writeFileSync(dataPath, JSON.stringify({ ...prevData, pieces }, null, 2) + '\n');
console.log(`Extracted ${pieces.length} pieces in ${grids.length} groups from ${path.relative(root, src)}`);
if (dropped.length) console.log(`No longer on the page: ${dropped.join(', ')}`);
