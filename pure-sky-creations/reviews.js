// Shows the approved reviews in reviews.json. The section stays hidden while
// there are none, or if the file can't be read. See REVIEWS.md in the repo.
(async () => {
  const section = document.getElementById('reviews');
  const grid = document.getElementById('reviewGrid');
  if (!section || !grid) return;

  let reviews = [];
  try {
    const res = await fetch('reviews.json');
    if (res.ok) reviews = (await res.json()).reviews || [];
  } catch (err) { /* leave the section hidden */ }
  if (!reviews.length) return;

  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };

  for (const r of reviews) {
    const fig = el('figure');
    fig.className = 'review';
    if (r.photo) {
      const img = el('img');
      img.src = r.photo;
      img.alt = r.alt || '';
      img.loading = 'lazy';
      fig.append(img);
    }
    fig.append(el('blockquote', r.text));
    const cap = el('figcaption');
    cap.append(el('strong', r.name));
    cap.append([r.piece, r.relationship].filter(Boolean).join(' · '));
    if (/^https:\/\/(www\.)?instagram\.com\//.test(r.instagram || '')) {
      const a = el('a', 'View on Instagram');
      a.href = r.instagram;
      a.target = '_blank';
      a.rel = 'noopener';
      cap.append(el('br'), a);
    }
    fig.append(cap);
    grid.append(fig);
  }
  section.hidden = false;
})();
