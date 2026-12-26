// What a page must never do, measured on the page as it stands: shot.cjs asks for it at every picture, the gallery puts it on window.check.
const SIZES = new Set([14, 16, 17, 18, 20, 22, 28, 32, 40, 56]);
const PRESS = 'a[href], button, input, select, textarea, summary, [role="switch"], [role="tab"]';
const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
const words = (el) => (el.getAttribute('aria-label') ?? el.closest('label')?.textContent ?? '') + el.textContent + (el.placeholder ?? '');
const who = (el) => `${el.localName}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''} "${words(el).trim().replace(/\s+/g, ' ').slice(0, 40)}"`;

const heardOnly = (el) => { for (let up = el; up; up = up.parentElement) if (getComputedStyle(up).clipPath === 'inset(50%)') return true; return false; };

/** Takes all letters away and gives them back: what stays is the ground they stand on. */
export function blank(on) { document.documentElement.classList.toggle('blank', on); }
/** Every text on the page: { text, x, y, w, h, size, weight, color }. Letters in a drawing count as large as they come out. */
export function texts() {
  const out = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const lid = Math.max(0, ...[...document.querySelectorAll('.topbar, .reach > div')].map((el) => el.getBoundingClientRect().bottom)); // what has scrolled under the bar and the search is not seen
  while (walk.nextNode()) {
    const node = walk.currentNode; const el = node.parentElement; if (!node.data.trim() || el.closest('.unseen, defs, script') || !seen(el) || heardOnly(el)) continue;
    const range = document.createRange(); range.selectNodeContents(node); const style = getComputedStyle(el); const drawn = el instanceof SVGElement; const size = parseFloat(style.fontSize) * (drawn ? el.getScreenCTM()?.a ?? 1 : 1);
    for (const b of range.getClientRects()) if (b.width > 2) out.push({ el, text: node.data.trim(), x: b.left, y: b.top, w: b.width, h: b.height, size: Math.round(size * 10) / 10, weight: +style.fontWeight, color: drawn ? style.fill : style.color });
  }
  for (const i of document.querySelectorAll('input:not([type="range"], [type="checkbox"], [type="radio"]), textarea')) if (seen(i)) { const b = i.getBoundingClientRect(); const hint = !i.value; out.push({ el: i, text: i.value || i.placeholder, x: b.left, y: b.top + b.height / 4, w: Math.min(120, b.width), h: b.height / 2, size: parseFloat(getComputedStyle(i).fontSize), weight: 400, color: hint ? getComputedStyle(i, '::placeholder').color : getComputedStyle(i).color }); }
  const docked = document.querySelector('.docked .r-left'); const sill = docked && getComputedStyle(docked).position === 'sticky' ? docked.getBoundingClientRect().top : innerHeight; // nor what lies under the bar at the lower edge
  return out.filter((t) => (t.y + t.h / 2 < sill || t.el.closest('.docked .r-left')) && t.y < innerHeight && t.y + t.h > 0 && (t.y + t.h / 2 > lid || !document.querySelector('.under')?.scrollTop || t.el.closest('.topbar, .reach')));
}
/** How many words stand on the page and in which sizes, for the one who looks at the picture. */
export function facts() { const all = [...new Set(texts().map((t) => t.el))]; const page = document.querySelector('main'); const count = (list) => list.map((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ')).join(' ').split(/\s+/).filter(Boolean).length; return `words ${count(all)}, in the page ${count(all.filter((el) => page?.contains(el)))}; letters ${[...new Set(texts().map((t) => t.size))].sort((a, b) => a - b).join(' ')}`; }
/** Everything that is wrong, in words. */
export function wrong() {
  const says = []; const all = texts(); const say = (text) => { if (!says.includes(text)) says.push(text); };
  for (const t of all) {
    if (t.size < 13.9) say(`too small, ${t.size} px: "${t.text.slice(0, 50)}"`); else if (!(t.el instanceof SVGElement) && !SIZES.has(t.size)) say(`a size of its own, ${t.size} px: ${who(t.el)}`);
    if (t.x + t.w > innerWidth + 1 || t.x < -1) say(`out of the window: "${t.text.slice(0, 50)}"`);
    for (let up = t.el; up && up !== document.body; up = up.parentElement) { const style = getComputedStyle(up); if (style.display === 'inline') continue; const b = up.getBoundingClientRect(); const x = ['hidden', 'clip'].includes(style.overflowX) && (t.x + t.w > b.right + 1.5 || t.x < b.left - 1.5); const y = ['hidden', 'clip'].includes(style.overflowY) && (t.y + t.h * 0.82 > b.bottom + 1.5 || t.y + t.h * 0.18 < b.top - 1.5); if (x || y) { say(`cut off by ${up.localName}.${up.className}: "${t.text.slice(0, 50)}"`); break; } }
  }
  // a letter that lies under something else is not seen: ask who stands on top at both ends of the text
  for (const t of all) { if (t.el.closest('.reach, .topbar')) continue; const y = t.y + t.h / 2; for (const x of [t.x + 2, t.x + t.w - 2]) { const top = document.elementFromPoint(x, y); if (!top || top.closest('.reach, .topbar, .notes') || top.contains(t.el) || t.el.contains(top) || top.closest('label')?.contains(t.el) || t.el.closest('svg')?.contains(top)) continue; const both = [...document.elementsFromPoint(x, y)]; if (!both.includes(t.el) && ![...both].some((el) => t.el.contains(el))) { if (getComputedStyle(t.el).pointerEvents !== 'none') say(`out of its place: "${t.text.slice(0, 40)}"`); } else if (getComputedStyle(top).backgroundColor !== 'rgba(0, 0, 0, 0)' || top.localName === 'img') say(`covered by ${who(top)}: "${t.text.slice(0, 40)}"`); break; } }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, b] = [all[i], all[j]]; if (a.el === b.el || a.el.closest('.reach') !== b.el.closest('.reach') || a.el.closest('[popover]') !== b.el.closest('[popover]')) continue; const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const y = Math.min(a.y + a.h * 0.8, b.y + b.h * 0.8) - Math.max(a.y + a.h * 0.2, b.y + b.h * 0.2); if (x > 2 && y > 2) say(`lie over each other: "${a.text.slice(0, 30)}" and "${b.text.slice(0, 30)}"`); }
  for (const el of document.querySelectorAll(PRESS)) {
    if (!seen(el) || el.closest('[aria-hidden="true"]')) continue; if (!words(el).trim()) say(`without a name: ${who(el)}`);
    const [first] = el.getClientRects(); const top = first && document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2); // whoever presses there meets this
    if (top && !el.contains(top) && !top.contains(el) && !top.closest('label')?.contains(el) && !top.closest('.toasts, .notes') && !(top.closest('[popover]') && !el.closest('[popover]')) && !top.closest('.docked .r-left') && !(document.querySelector('.under')?.scrollTop && top.closest('.topbar, .reach'))) say(`a press lies under ${who(top)}: ${who(el)}`);
    if (getComputedStyle(el).display === 'inline' || el.matches('.in-line, .term')) continue; const box = el.matches('input, textarea') ? el.closest('.field') ?? el : el; const after = getComputedStyle(box, '::after'); const more = after.content !== 'none' && after.position === 'absolute' ? Math.max(0, -parseFloat(after.top) || 0) + Math.max(0, -parseFloat(after.bottom) || 0) : 0; const high = box.getBoundingClientRect().height + more; if (high > 0 && high < 35.5 && !box.matches('[type="range"]')) say(`only ${Math.round(high)} px high to press: ${who(el)}`);
  }
  for (const [css, most, name] of [['h1:not([aria-level]), [aria-level="1"]', 1, 'headings of the first order'], ['.main', 1, 'main buttons']]) { const n = [...document.querySelectorAll(css)].filter(seen).length; if (n > most) say(`${n} ${name}`); if (css[0] === 'h' && !n && document.querySelector('main.page')) say('no heading of the first order'); }
  for (const el of document.querySelectorAll('.broken')) say(`a part broke: ${el.textContent.trim()}`);
  for (const img of document.images) if (img.complete && !img.naturalWidth) say(`no picture: ${img.src.split('/').at(-1)}`);
  const box = document.querySelector('.under'); if (document.documentElement.scrollWidth > innerWidth || (box && box.scrollWidth > box.clientWidth + 1)) say(`wider than its window: ${box?.scrollWidth} in ${box?.clientWidth}`);
  return says;
}
