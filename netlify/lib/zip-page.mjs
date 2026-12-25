// The page that asks where a piece is going. Same look as review.html.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const price = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);

// Titles in pieces.json are already HTML. `typed` is a ZIP that didn't work.
export function zipPage(piece, typed) {
  const bad = typed !== undefined;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Shipping for ${piece.title} · Pure Sky Creations</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:wght@500&display=swap" rel="stylesheet" />
<style>
  :root { --bg: #FAF6EC; --ink: #20242C; --ink-soft: #4C515C; --line: #CDBF9F; --navy: #1B2A47; --navy-deep: #121A2E;
    --gold: #A8823C; --gold-ink: #876327; --gold-pale: #E7D6AC; --error: #B33A3A;
    --font-serif: "Cormorant Garamond", Georgia, "Times New Roman", serif; --font-display: "Cinzel", Georgia, serif;
    --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 var(--font-sans); }
  a { color: var(--gold-ink); }
  :focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
  .top { background: var(--navy-deep); }
  .top a { max-width: 640px; margin: 0 auto; padding: 14px 24px; display: flex; align-items: center; gap: 14px; text-decoration: none; color: var(--gold-pale); }
  .top img { width: 44px; height: 44px; object-fit: contain; background: var(--bg); border-radius: 50%; padding: 3px; }
  .top .name { display: block; font-family: var(--font-display); font-size: 14px; letter-spacing: .14em; text-transform: uppercase; }
  .top .zh { font-family: var(--font-serif); font-size: 15px; opacity: .85; }
  main { max-width: 640px; margin: 0 auto; padding: 48px 24px 72px; }
  .piece { display: flex; align-items: center; gap: 20px; margin: 0 0 36px; }
  .piece img { width: 104px; height: 104px; object-fit: cover; }
  h1 { font-family: var(--font-serif); font-weight: 500; font-size: clamp(30px, 6vw, 40px); line-height: 1.12; color: var(--navy); margin: 0 0 6px; text-wrap: balance; }
  .piece p { margin: 0; color: var(--ink-soft); }
  form { display: grid; gap: 6px; }
  label { font-weight: 600; color: var(--navy); }
  .help { margin: 0; font-size: 14px; color: var(--ink-soft); }
  input { width: 9ch; box-sizing: content-box; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: transparent; padding: 10px 0 12px; font: 22px/1.3 var(--font-sans); color: var(--ink); }
  input:focus { outline: none; border-bottom: 2px solid var(--gold); padding-bottom: 11px; }
  input[aria-invalid=true] { border-bottom-color: var(--error); }
  .err { margin: 0; font-size: 14px; color: var(--error); }
  button { justify-self: start; margin-top: 24px; background: var(--navy); color: var(--gold-pale); border: 1px solid var(--navy); padding: 16px 30px; font-family: var(--font-display); font-size: 12px; letter-spacing: .2em; text-transform: uppercase; cursor: pointer; }
  button:hover { background: var(--navy-deep); }
  .after { margin: 14px 0 0; font-size: 14px; color: var(--ink-soft); }
  form + .after { margin-top: 28px; }
  @media (max-width: 600px) { main { padding-top: 36px; } button { width: 100%; } }
</style>
</head>
<body>
<header class="top"><a href="/"><img src="/assets/logo-artist.png" alt="" /><span><span class="name">Pure Sky Creations</span><span class="zh">青天閣 · Skyler Đỗ</span></span></a></header>
<main>
  <div class="piece">
    <img src="/${esc(piece.image.src)}" alt="" />
    <div><h1>${piece.title}</h1>${piece.priceCents != null ? `<p>${price(piece.priceCents)} plus shipping and tax</p>` : ''}</div>
  </div>
  <form method="GET" action="/buy/${esc(piece.id)}" novalidate>
    <label for="zip">Shipping ZIP code</label>
    <p class="help" id="zip-help">USPS shipping, estimated from where the piece is going.</p>
    <input id="zip" name="zip" inputmode="numeric" autocomplete="shipping postal-code" maxlength="10" required autofocus aria-describedby="zip-help${bad ? ' zip-err' : ''}"${bad ? ` aria-invalid="true" value="${esc(typed)}"` : ''} />
    ${bad ? '<p class="err" id="zip-err">Enter a 5-digit US ZIP code.</p>' : ''}
    <button type="submit">Continue to checkout</button>
  </form>
  <p class="after">The shipping price is an estimate and may change when I mail your piece. If it comes to more, I'll contact you before sending it.</p>
  <p class="after">Square shows the full total before you pay. Outside the US? <a href="/#contact">Write to me</a> for a shipping quote.</p>
</main>
</body>
</html>`;
}
