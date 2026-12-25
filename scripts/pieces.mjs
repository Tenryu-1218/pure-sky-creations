// Pieces as data: parse the hand-written piece cards out of a page, and render
// them back from records. Markup produced here is byte-identical to the
// original cards, so a design export can round-trip through extract -> build.

const IND = '          '; // figure indent inside .piece-grid

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (tag, name) => {
  const m = (" " + tag).match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? unesc(m[1]) : undefined;
};

export const slugify = (s) => unesc(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Finds every <div class="piece-grid"> inside a shop practice and the label
// that names it. Returns [{ group, start, end, inner }] where start/end span
// the grid's inner HTML.
export function findGrids(html) {
  const grids = [];
  const re = /<article class="practice practice--shop"[\s\S]*?<\/article>/g;
  let art;
  while ((art = re.exec(html))) {
    const block = art[0];
    const gridRe = /<div class="piece-grid">\n([\s\S]*?)\n {8}<\/div>/g;
    let g;
    while ((g = gridRe.exec(block))) {
      const before = block.slice(0, g.index);
      const ids = [...before.matchAll(/<(?:p|div) class="(?:commission-group-label|sub-group)"[^>]*\sid="([^"]+)"/g)];
      const group = ids.length ? ids[ids.length - 1][1] : `grid-${grids.length + 1}`;
      const start = art.index + g.index + '<div class="piece-grid">\n'.length;
      grids.push({ group, start, end: start + g[1].length, inner: g[1] });
    }
  }
  return grids;
}

export function parseCards(inner, group) {
  const out = [];
  const re = /^ {10}<figure class="piece-card([^"]*)"(?: data-piece="[^"]*")?>\n([\s\S]*?)\n {10}<\/figure>/gm;
  let m;
  while ((m = re.exec(inner))) {
    const cls = m[1].trim().split(/\s+/).filter(Boolean);
    const body = m[2];
    const lines = body.split('\n');
    const media = lines[0];
    const mat = media.match(/^ {12}<div class="piece-mat([^"]*)"><img ([^>]*) \/><\/div>(.*)$/);
    if (!mat) throw new Error(`Unrecognised piece media in ${group}:\n${media}`);
    const p = {};
    const title = body.match(/<h4 class="piece-title">(.*?)<\/h4>/)[1];
    p.id = slugify(title.replace(/<[^>]+>/g, ''));
    p.group = group;
    p.title = title;
    p.spec = (body.match(/<p class="piece-spec">(.*?)<\/p>/) || [])[1];
    p.description = [...body.matchAll(/<p class="piece-desc">(.*?)<\/p>/g)].map((x) => x[1]);
    if (mat[1].trim()) p.matClass = mat[1].trim();
    p.image = { src: attr(mat[2], 'src'), alt: attr(mat[2], 'alt') };
    if (mat[3]) {
      p.views = [...mat[3].matchAll(/<button ([^>]*)><img [^>]*\/><\/button>/g)].map((b) => {
        const v = { src: attr(b[1], 'data-src'), alt: attr(b[1], 'data-alt'), label: attr(b[1], 'aria-label') };
        const pos = attr(b[1], 'data-pos');
        if (pos) v.pos = pos;
        return v;
      });
    }
    const status = (body.match(/<span class="piece-status">(.*?)<\/span>/) || [])[1];
    p.status = cls.includes('is-sold') ? 'sold' : cls.includes('is-pending') ? 'pending' : 'available';
    const defaults = { sold: 'Unavailable', pending: 'Pending sale', available: 'Available' };
    // A price is written by the build from Square or priceCents, so it is not a label.
    if (status !== defaults[p.status] && !/^\$[\d,]+(\.\d\d)?$/.test(status)) p.statusLabel = status;
    const extra = cls.filter((c) => !['is-sold', 'is-pending'].includes(c));
    if (extra.length) p.classes = extra;
    out.push(p);
  }
  return out;
}

const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

export function renderCard(p) {
  const cls = ['piece-card', ...(p.classes || [])];
  if (p.status === 'sold') cls.push('is-sold');
  if (p.status === 'pending') cls.push('is-pending');
  const i12 = IND + '  ', i14 = IND + '    ';
  let media = `${i12}<div class="piece-mat${p.matClass ? ' ' + p.matClass : ''}"><img src="${esc(p.image.src)}" alt="${esc(p.image.alt)}" loading="lazy" /></div>`;
  if (p.views && p.views.length) {
    media += '<div class="piece-thumbs">' + p.views.map((v, n) =>
      `<button type="button"${n === 0 ? ' class="is-on"' : ''} data-src="${esc(v.src)}" data-alt="${esc(v.alt)}"${v.pos ? ` data-pos="${esc(v.pos)}"` : ''} aria-label="${esc(v.label)}"><img src="${esc(v.src)}" alt="" loading="lazy" /></button>`).join('') + '</div>';
  }
  const label = p.statusLabel
    || (p.status === 'sold' ? 'Unavailable' : p.status === 'pending' ? 'Pending sale' : p.priceCents != null ? money(p.priceCents) : 'Available');
  // Pieces sold through Square go via /buy/<id>, which checks stock and hands
  // out an unused checkout link (netlify/functions/buy.mjs).
  const live = p.status === 'available' && (p.square?.variationId || p.checkoutUrl);
  const href = !live ? '#contact' : p.square?.variationId ? `/buy/${esc(p.id)}` : esc(p.checkoutUrl);
  const buyAttrs = live ? ' target="_blank" rel="noopener"' : p.status === 'available' ? '' : ' aria-disabled="true" tabindex="-1"';
  // Only promise card checkout where Acquire really opens one.
  const payLine = live
    ? `Secure card checkout via <strong>${p.checkoutVia || 'Square'}</strong>, or pay by <a href="mailto:pure.sky.creations.contact@gmail.com">Zelle</a>.`
    : p.status === 'available' ? 'Inquire to purchase. Payment by card or Zelle.' : '';
  const lines = [
    `${IND}<figure class="${cls.join(' ')}"${p.square?.variationId ? ` data-piece="${esc(p.id)}"` : ''}>`,
    media,
    `${i12}<div class="piece-body">`,
    `${i14}<h4 class="piece-title">${p.title}</h4>`,
    ...(p.spec != null ? [`${i14}<p class="piece-spec">${p.spec}</p>`] : []),
    ...p.description.map((d) => `${i14}<p class="piece-desc">${d}</p>`),
    `${i14}<div class="piece-foot"><span class="piece-status">${label}</span><a class="piece-buy" href="${href}"${buyAttrs}>Acquire</a></div>`,
    ...(payLine ? [`${i14}<p class="piece-zelle">${payLine}</p>`] : []),
    `${i12}</div>`,
    `${IND}</figure>`,
  ];
  return lines.join('\n');
}

// Available and pending pieces first, sold pieces after them (the archive),
// each keeping its original order.
export function renderGroup(pieces, { archiveSold = true } = {}) {
  const list = archiveSold
    ? [...pieces.filter((p) => p.status !== 'sold'), ...pieces.filter((p) => p.status === 'sold')]
    : pieces;
  return list.map(renderCard).join('\n');
}

export const marker = (group) => `${IND}<!-- @pieces ${group} -->`;
