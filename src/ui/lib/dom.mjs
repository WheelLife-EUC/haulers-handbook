const isProps = (x) => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Node);

const TURNS = /[\u202A-\u202E\u2066-\u2069]/g; // signs that turn the direction of writing, and with it whatever comes after them
function fill(el, kids) {
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== '') el.append(kid instanceof Node ? kid : String(kid).replace(TURNS, ''));
  return el;
}

/** Makes an element: h('p.note', { title: 'x' }, 'text'). Text always goes in as text, so nothing from the web can become markup. */
export function h(tag, ...rest) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  const props = isProps(rest[0]) ? rest.shift() : {};
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = `${el.className} ${v}`.trim();
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return fill(el, rest);
}

const PRESS = ':is(button, input, select, textarea):not(:disabled), summary';
const called = (el) => `${el.localName} ${el.getAttribute('aria-label') ?? el.labels?.[0]?.querySelector('span')?.textContent ?? el.textContent}`;
const alike = (el, name) => [...el.querySelectorAll(PRESS)].filter((x) => called(x) === name);
/**
 * A part that is drawn again throws away the button that was pressed, and then the keyboard is nowhere. This remembers what it
 * was on in `old`. The answer puts it on the same thing in the new part, or for somebody without a mouse on the first one there or near it.
 */
export function keepFocus(old) {
  const at = document.activeElement;
  if (at === old || !old.contains(at)) return () => false;
  const name = called(at);
  const nth = alike(old, name).indexOf(at);
  const byKeys = at.matches(':focus-visible');
  return (now) => {
    const all = alike(now, name);
    let to = all[nth] ?? all.at(-1);
    for (let part = now; byKeys && !to && part?.closest('.screen'); part = part.parentElement) to = [...part.querySelectorAll(PRESS)].find((x) => x.checkVisibility());
    to?.focus({ preventScroll: true });
    return !!to;
  };
}
/** Replaces everything inside an element. */
export function set(el, ...kids) {
  const back = keepFocus(el);
  el.replaceChildren();
  fill(el, kids);
  back(el);
  return el;
}
