// USPS Ground Advantage postage from the studio, from site-src/shipping.json.
import table from '../../site-src/shipping.json' with { type: 'json' };

const zoneOf = new Map();
for (const [zone, ranges] of Object.entries(table.zones)) {
  for (const r of ranges.split(' ')) {
    const [from, to = from] = r.split('-');
    for (let n = Number(from); n <= Number(to); n++) zoneOf.set(String(n).padStart(3, '0'), Number(zone));
  }
}

export const packageFor = (piece) => table.packages[piece.id] || table.packages[piece.group] || null;

// Postage in cents, or null if USPS has no such ZIP area.
export function shippingCents(pkg, zip) {
  const zone = zoneOf.get(zip.slice(0, 3));
  if (!zone) return null;
  const [l = 0, w = 0, h = 0] = pkg.in || [];
  const cubicIn = l * w * h;
  // Boxes over a cubic foot are charged by size when that comes to more than the weight.
  const lb = cubicIn > 1728 ? Math.max(pkg.lb, cubicIn / 166) : pkg.lb;
  const row = table.ratesByLb.find((r) => lb <= r[0]);
  if (!row) throw new Error(`No shipping rate for ${lb} lb`);
  let dollars = row[Math.min(zone, 8)]; // zone 9 costs the same as zone 8
  const longest = Math.max(l, w, h);
  if (longest > 30) dollars += table.fees.lengthOver30;
  else if (longest > 22) dollars += table.fees.lengthOver22;
  if (cubicIn > 2 * 1728) dollars += table.fees.over2CubicFeet;
  return Math.round(dollars * 100);
}
