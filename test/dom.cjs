'use strict';
// As much of a browser as the new window asks for, without a window: elements, css selectors, events, the focus, small windows that open and close. For the tests of parts and pages.
//   const { document, install, news } = require('./dom.cjs'); install({ form: 'tall' });
// It knows no css: nothing here can tell what a page looks like, only what stands on it and what a press does. For the look there is ui/shot.sh.

/** What a window of each form measures: the window, and the two columns in it. */
const FORMS = { tall: [1292, 1398, 296, 804], wide: [1420, 940, 296, 932], narrow: [900, 620, 836, 836] };
let form = 'tall';

// --- Selectors ---
const WORD = /^(?:[\w-]|\\.|[^\x00-\x7f])+/;
const plain = (text) => text.replace(/\\(.)/g, '$1');
/** Where the bracket that opens at `from` is closed. What stands in quotes does not count. */
function closing(text, from) {
  let deep = 0; let quote = null;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++; else if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c; else if (c === '(' || c === '[') deep++; else if ((c === ')' || c === ']') && !--deep) return i;
  }
  throw new Error(`A bracket is not closed: ${text}`);
}
function commas(text) { const out = []; let from = 0; for (let i = 0; i < text.length; i++) { if (text[i] === '(' || text[i] === '[') i = closing(text, i); else if (text[i] === ',') { out.push(text.slice(from, i)); from = i + 1; } } out.push(text.slice(from)); return out.map((x) => x.trim()).filter(Boolean); }
function attribute(inner) {
  const [, name, how = null, , quoted, bare] = /^\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:(["'])((?:\\.|(?!\3).)*)\3|([^\s\]]+)))?\s*i?\s*$/.exec(inner) ?? (() => { throw new Error(`This is no attribute: [${inner}]`); })(); const want = plain(quoted ?? bare ?? '');
  const fit = { '=': (v) => v === want, '^=': (v) => !!want && v.startsWith(want), '$=': (v) => !!want && v.endsWith(want), '*=': (v) => !!want && v.includes(want), '~=': (v) => v.split(/\s+/).includes(want), '|=': (v) => v === want || v.startsWith(`${want}-`) }[how];
  return (el) => { const v = el.getAttribute(name); return v !== null && (!how || fit(v)); };
}
const beside = (el) => el.parentNode?.children ?? [el];
/** 3, odd, 2n+1, n + 5: is this the one in that place, counted from 1? */
function counted(text, i) { const t = text.replace(/\s+/g, '').replace(/^odd$/, '2n+1').replace(/^even$/, '2n'); const [, a = null, b = null] = /^(?:([+-]?\d*)n)?([+-]?\d+)?$/.exec(t) ?? []; if (a === null) return i === Number(b); const step = a === '' || a === '+' ? 1 : a === '-' ? -1 : Number(a); const rest = i - Number(b ?? 0); return step === 0 ? rest === 0 : rest % step === 0 && rest / step >= 0; }
const STATES = {
  disabled: (el) => !!el.disabled, enabled: (el) => 'disabled' in el && !el.disabled, checked: (el) => !!(el.checked || el.selected), indeterminate: (el) => !!el.indeterminate,
  focus: (el) => el === document.activeElement, 'focus-visible': (el) => el === document.activeElement && document.byKeys, 'focus-within': (el) => el.contains(document.activeElement), hover: () => false, active: () => false,
  'popover-open': (el) => !!el.popped, root: (el) => el === document.documentElement, empty: (el) => !el.childNodes.length,
  'first-child': (el) => beside(el)[0] === el, 'last-child': (el) => beside(el).at(-1) === el, 'only-child': (el) => beside(el).length === 1,
  'first-of-type': (el) => beside(el).find((x) => x.localName === el.localName) === el, 'last-of-type': (el) => beside(el).findLast((x) => x.localName === el.localName) === el,
  'placeholder-shown': (el) => 'value' in el && !el.value, before: () => false, after: () => false,
};
function state(name, inner) {
  if (name === 'is' || name === 'where') return (el, scope) => read(inner).some((s) => fits(el, s, scope));
  if (name === 'not') return (el, scope) => !read(inner).some((s) => fits(el, s, scope));
  if (name === 'scope') return (el, scope) => el === scope;
  if (name === 'has') return (el) => commas(inner).some((one) => { const near = /^[+~]/.test(one); const [steps] = read(/^[>+~]/.test(one) ? `:scope ${one}` : `:scope ${one}`); return (near ? beside(el).flatMap((x) => [x, ...x.every]) : el.every).some((x) => fits(x, steps, el)); });
  if (name === 'nth-child') return (el) => counted(inner, beside(el).indexOf(el) + 1);
  if (name === 'nth-last-child') return (el) => counted(inner, beside(el).length - beside(el).indexOf(el));
  if (!STATES[name]) throw new Error(`dom.cjs does not know :${name} yet. Put it into STATES.`);
  return STATES[name];
}
const known = new Map();
/** A selector as steps: [{ how, tests }], once for each part between commas. how is what stands in front of a step: ' ', '>', '+' or '~'. */
function read(selector) {
  if (known.has(selector)) return known.get(selector);
  const all = commas(String(selector)).map((one) => {
    const steps = []; let rest = one; let how = null;
    while (rest) {
      const between = /^\s*([>+~]?)\s*/.exec(rest); if (between[0]) { how = between[1] || (steps.length ? ' ' : null); rest = rest.slice(between[0].length); } const tests = [];
      for (;;) {
        let long = 0; const [c] = rest;
        if (c === '*') { tests.push(() => true); long = 1; } else if (c === '#' || c === '.') { const [word] = WORD.exec(rest.slice(1)) ?? []; if (!word) throw new Error(`I cannot read "${selector}"`); const w = plain(word); tests.push(c === '#' ? (el) => el.getAttribute('id') === w : (el) => el.classList.contains(w)); long = word.length + 1; } else if (c === '[') { const end = closing(rest, 0); tests.push(attribute(rest.slice(1, end))); long = end + 1; } else if (c === ':') {
          const [head, name] = /^::?([\w-]+)/.exec(rest); long = head.length; let inner = null; if (rest[long] === '(') { const end = closing(rest, long); inner = rest.slice(long + 1, end); long = end + 1; } tests.push(state(name, inner));
        } else if (!tests.length && c && WORD.test(rest)) { const [word] = WORD.exec(rest); const w = word.toLowerCase(); tests.push((el) => el.localName.toLowerCase() === w); long = word.length; }
        if (!long) break; rest = rest.slice(long);
      }
      if (!tests.length) throw new Error(`I cannot read "${selector}" from "${rest}" on`); steps.push({ how, tests }); how = null;
    }
    return steps;
  });
  known.set(selector, all); return all;
}
function fits(el, steps, scope, i = steps.length - 1) {
  if (!(el instanceof Element) || !steps[i].tests.every((t) => t(el, scope))) return false; if (!i) return true;
  const { how } = steps[i]; const up = (x) => fits(x, steps, scope, i - 1);
  if (how === '>') return !!el.parentElement && up(el.parentElement);
  if (how === '+' || how === '~') { const all = beside(el); const before = all.slice(0, all.indexOf(el)); return how === '+' ? before.length > 0 && up(before.at(-1)) : before.some(up); }
  for (let x = el.parentElement; x; x = x.parentElement) if (up(x)) return true;
  return false;
}

// --- Events ---
const ALONE = new Set(['focus', 'blur', 'toggle', 'beforetoggle', 'load', 'error', 'scroll', 'mouseenter', 'mouseleave', 'pointerenter', 'pointerleave']); // these do not climb
class Ears {
  heard = [];
  addEventListener(type, fn, how = {}) { if (!this.heard.some((x) => x.type === type && x.fn === fn)) this.heard.push({ type, fn, once: !!how?.once, first: how === true || !!how?.capture }); }
  removeEventListener(type, fn) { this.heard = this.heard.filter((x) => x.type !== type || x.fn !== fn); }
  /** Something happens here: it goes down to this element and climbs up again, as in a browser. Gives the event, with `defaultPrevented`. */
  dispatch(type, more = {}) {
    const e = { type, target: this, bubbles: !ALONE.has(type), defaultPrevented: false, timeStamp: 0, key: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, button: 0, ...more, preventDefault() { e.defaultPrevented = true; }, stopPropagation() { e.stopped = true; }, stopImmediatePropagation() { e.stopped = true; e.over = true; } };
    const way = []; for (let x = this; x; x = x.parentNode) way.push(x); if (way.at(-1) === document) way.push(view);
    const run = (x, first) => { for (const ear of [...x.heard]) { if (e.over) return; if (ear.type !== type || (first !== null && ear.first !== first)) continue; if (ear.once) x.removeEventListener(type, ear.fn); e.currentTarget = x; if (typeof ear.fn === 'function') ear.fn.call(x, e); else ear.fn.handleEvent(e); } };
    for (const x of way.slice(1).reverse()) { if (e.stopped) return e; run(x, true); } if (!e.stopped) run(this, null);
    if (e.bubbles) for (const x of way.slice(1)) { if (e.stopped) break; run(x, false); }
    e.currentTarget = null; return e;
  }
  dispatchEvent(e) { const { type, bubbles, detail, key } = e; return !this.dispatch(type, { bubbles, detail, key }).defaultPrevented; }
}

// --- Elements ---
class Node extends Ears {
  parentNode = null; static ELEMENT_NODE = 1; static TEXT_NODE = 3;
  get parentElement() { return this.parentNode instanceof Element ? this.parentNode : null; }
  get ownerDocument() { return document; }
  getRootNode() { let x = this; while (x.parentNode) x = x.parentNode; return x; }
  get isConnected() { return this.getRootNode() === document; }
  get nextSibling() { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) + 1] ?? null; }
  get previousSibling() { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) - 1] ?? null; }
  remove() {
    if (!this.parentNode) return; const all = this.parentNode.childNodes; const here = this.isConnected; all.splice(all.indexOf(this), 1); this.parentNode = null;
    if (here && this.contains?.(document.activeElement)) { document.activeElement = document.body; document.byKeys = false; } // what is gone cannot have the keyboard
    if (here) look();
  }
  before(...nodes) { const up = this.parentNode; for (const n of nodes) up.insertBefore(node(n), this); }
  after(...nodes) { const up = this.parentNode; const next = this.nextSibling; for (const n of nodes) up.insertBefore(node(n), next); }
  replaceWith(...nodes) { if (!this.parentNode) return; this.before(...nodes); this.remove(); }
}
class Text extends Node { constructor(data) { super(); this.data = String(data); } get nodeType() { return 3; } get childNodes() { return []; } get textContent() { return this.data; } set textContent(t) { this.data = String(t); } get nodeName() { return '#text'; } cloneNode() { return new Text(this.data); } }
const node = (x) => (x instanceof Node ? x : new Text(x));
const REFLECTS = ['id', 'title', 'type', 'name', 'placeholder', 'href', 'src', 'alt', 'role', 'lang', 'min', 'max', 'step'];
const FLAGS = ['hidden', 'disabled', 'open', 'inert', 'required', 'readOnly', 'multiple', 'draggable'];
const FIELDS = new Set(['input', 'textarea', 'select']);
const dashed = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
class Declarations { #all = new Map(); setProperty(name, value) { if (value == null || value === '') this.#all.delete(name); else this.#all.set(name, String(value)); } getPropertyValue(name) { return this.#all.get(name) ?? ''; } removeProperty(name) { this.#all.delete(name); } get cssText() { return [...this.#all].map(([k, v]) => `${k}: ${v};`).join(' '); } }
/** style.width, style.gridColumn and all others read and write what setProperty() and getPropertyValue() do, as in a browser: '' when nothing is set, never undefined. */
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const byName = { get(all, name) { if (typeof name !== 'string' || !(name in all)) return typeof name === 'string' ? all.getPropertyValue(kebab(name)) : undefined; const x = all[name]; return typeof x === 'function' ? x.bind(all) : x; }, set(all, name, value) { all.setProperty(kebab(name), value); return true; } };

class Element extends Node {
  localName; childNodes = []; attributes = new Map(); style = new Proxy(new Declarations(), byName); scrollTop = 0; scrollLeft = 0; popped = false;
  constructor(name) { super(); this.localName = name; }
  get nodeType() { return 1; }
  get tagName() { return this.localName.toUpperCase(); }
  get nodeName() { return this.tagName; }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  toggleAttribute(name, on = !this.hasAttribute(name)) { if (on) this.setAttribute(name, ''); else this.removeAttribute(name); return on; }
  getAttributeNames() { return [...this.attributes.keys()]; }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get classList() {
    const all = () => (this.getAttribute('class') ?? '').split(/\s+/).filter(Boolean); const put = (list) => this.setAttribute('class', list.join(' '));
    return { contains: (n) => all().includes(n), add: (...n) => put([...new Set([...all(), ...n])]), remove: (...n) => put(all().filter((x) => !n.includes(x))), toggle: (n, on = !all().includes(n)) => { put([...all().filter((x) => x !== n), ...(on ? [n] : [])]); return on; }, replace: (a, b) => put(all().map((x) => (x === a ? b : x))), get length() { return all().length; }, [Symbol.iterator]: () => all()[Symbol.iterator]() };
  }
  get dataset() { return new Proxy({}, { get: (_, name) => (typeof name === 'string' ? this.getAttribute(`data-${dashed(name)}`) ?? undefined : undefined), set: (_, name, value) => { this.setAttribute(`data-${dashed(name)}`, value); return true; }, has: (_, name) => this.hasAttribute(`data-${dashed(name)}`), deleteProperty: (_, name) => { this.removeAttribute(`data-${dashed(name)}`); return true; } }); }
  get tabIndex() { return this.hasAttribute('tabindex') ? Number(this.getAttribute('tabindex')) : this.canFocus ? 0 : -1; }
  set tabIndex(n) { this.setAttribute('tabindex', n); }
  get canFocus() { return !this.disabled && (this.hasAttribute('tabindex') || ['button', 'summary', ...FIELDS].includes(this.localName) || (this.localName === 'a' && this.hasAttribute('href'))); }

  get children() { return this.childNodes.filter((n) => n instanceof Element); }
  get childElementCount() { return this.children.length; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get nextElementSibling() { const all = beside(this); return all[all.indexOf(this) + 1] ?? null; }
  get previousElementSibling() { const all = beside(this); return all[all.indexOf(this) - 1] ?? null; }
  /** This is not in a browser: every element below this one, in order. */
  get every() { return this.children.flatMap((x) => [x, ...x.every]); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(text) { this.replaceChildren(...(text === '' || text == null ? [] : [text])); }
  insertBefore(what, next) { const n = node(what); if (n === next) return n; if (n.contains?.(this)) throw new Error('An element cannot stand in itself'); n.remove(); n.parentNode = this; this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, n); look(); return n; }
  append(...nodes) { for (const n of nodes) this.insertBefore(n, null); }
  prepend(...nodes) { const [first] = this.childNodes; for (const n of nodes) this.insertBefore(n, first ?? null); }
  appendChild(n) { return this.insertBefore(n, null); }
  removeChild(n) { n.remove(); return n; }
  replaceChildren(...nodes) { for (const n of [...this.childNodes]) n.remove(); this.append(...nodes); }
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
  /** What stands behind this wall is drawn by css of its own and never belongs to the words of the page: `shadowRoot` has it. */
  attachShadow({ mode = 'open' } = {}) { if (this.wall) throw new Error('There is a wall already'); this.wall = new Element('shadow-root'); this.wall.host = this; this.shadowRoot = mode === 'open' ? this.wall : null; return this.wall; }
  cloneNode(deep) { const c = new this.constructor(this.localName); for (const [k, v] of this.attributes) c.setAttribute(k, v); if (deep) c.append(...this.childNodes.map((n) => n.cloneNode(true))); return c; }
  matches(selector) { return read(selector).some((s) => fits(this, s, this)); }
  closest(selector) { for (let x = this; x instanceof Element; x = x.parentNode) if (x.matches(selector)) return x; return null; }
  querySelectorAll(selector) { const all = read(selector); return this.every.filter((x) => all.some((s) => fits(x, s, this))); }
  querySelector(selector) { const all = read(selector); return this.every.find((x) => all.some((s) => fits(x, s, this))) ?? null; }

  focus({ focusVisible = true } = {}) {
    if (!this.canFocus || !this.isConnected) return; const was = document.activeElement; if (was === this) return; if (was && was !== document.body) was.blur();
    document.activeElement = this; document.byKeys = focusVisible; this.dispatch('focus'); this.dispatch('focusin');
  }
  blur() { if (document.activeElement !== this) return; document.activeElement = document.body; this.dispatch('blur'); this.dispatch('focusout'); }
  /** As a press with the mouse: a label presses its field, a tick box turns, a summary opens. */
  click() {
    if (this.disabled) return; const box = this.localName === 'input' && ['checkbox', 'radio'].includes(this.type); if (box) this.checked = this.type === 'radio' || !this.checked;
    const e = this.dispatch('click'); if (box) { this.dispatch('input'); this.dispatch('change'); }
    if (e.defaultPrevented) return; if (this.localName === 'summary' && this.parentElement?.localName === 'details') this.parentElement.open = !this.parentElement.open;
    if (this.localName === 'label') this.querySelector('input, select, textarea')?.click();
  }
  showPopover() { if (this.popped) return; if (this.getAttribute('popover') !== 'manual') for (const x of document.body.every.filter((p) => p.popped && p.getAttribute('popover') !== 'manual' && !p.contains(this))) x.hidePopover(); this.popped = true; this.before_ = document.activeElement; queueMicrotask(() => this.dispatch('toggle', { newState: 'open', oldState: 'closed' })); }
  hidePopover() { if (!this.popped) return; this.popped = false; const mine = this.contains(document.activeElement); if (mine && this.before_?.isConnected) this.before_.focus(); queueMicrotask(() => this.dispatch('toggle', { newState: 'closed', oldState: 'open' })); }
  togglePopover() { if (this.popped) this.hidePopover(); else this.showPopover(); }
  select() {} scrollIntoView() {} scrollTo({ top = 0 } = {}) { this.scrollTop = top; } scrollBy({ top = 0 } = {}) { this.scrollTop += top; }
  animate() { return { finished: Promise.resolve(), cancel() {}, finish() {} }; }
  getAnimations() { return []; }
  /** Hidden is what is hidden itself, stands in something hidden, in a closed fold, in a small window that is shut, or is not meant for this form of the window. */
  checkVisibility() { for (let x = this; x instanceof Element; x = x.parentNode) if (unseen(x)) return false; return this.isConnected; }
  get clientWidth() { if (!this.isConnected) return 0; const [w, , left, right] = FORMS[form]; return this.closest('.r-one, .r-left, .r-third') ? left : this.closest('.r-two, .r-right') ? right : w - (form === 'narrow' ? 64 : 128); }
  get clientHeight() { return this.isConnected ? (this.matches('.under, body, html') ? FORMS[form][1] : 240) : 0; }
  get offsetWidth() { return Math.min(this.clientWidth, 120); } get offsetHeight() { return this.isConnected ? 24 : 0; } get offsetTop() { return 0; } get offsetLeft() { return 0; } get offsetParent() { return this.isConnected ? document.body : null; }
  get scrollWidth() { return this.clientWidth; } get scrollHeight() { return this.clientHeight; }
  getBoundingClientRect() { const width = this.clientWidth; return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: 24, width, height: width ? 24 : 0 }; }
  getClientRects() { return [this.getBoundingClientRect()]; }
}
for (const name of REFLECTS) Object.defineProperty(Element.prototype, name, { configurable: true, get() { return this.getAttribute(name === 'readOnly' ? 'readonly' : name) ?? ''; }, set(v) { this.setAttribute(name, v); } });
for (const name of FLAGS) Object.defineProperty(Element.prototype, name, { configurable: true, get() { return this.hasAttribute(name.toLowerCase()); }, set(v) { this.toggleAttribute(name.toLowerCase(), !!v); } });
const shut = (x) => { const up = form === 'narrow' && x.parentElement; return !!up && ((x.matches('.r-two') && up.matches('.columns.lists.closed')) || (x.matches('.r-one') && up.matches('.columns.lists.opened'))); }; // as in page.css: in one column only the list is there, or only what is open in it
const unseen = (x) => x.hidden || shut(x) || (x.hasAttribute('popover') && !x.popped) || (x.parentElement?.localName === 'details' && !x.parentElement.open && x.localName !== 'summary') || (x.dataset.only && !x.dataset.only.split(' ').includes(form)) || (x.dataset.not && x.dataset.not.split(' ').includes(form));

class HTMLElement extends Element { }
class Field extends HTMLElement {
  checked = false; indeterminate = false; selected = false; #own = null; selectionStart = 0; selectionEnd = 0;
  get options() { return this.querySelectorAll('option'); }
  get value() { return this.localName === 'select' ? (this.options.findLast((o) => o.selected) ?? this.options[0])?.value ?? '' : this.#own ?? (this.localName === 'option' ? this.getAttribute('value') ?? this.textContent : this.localName === 'textarea' ? this.textContent : this.getAttribute('value') ?? ''); }
  set value(v) { if (this.localName === 'select') for (const o of this.options) o.selected = o.value === String(v); else this.#own = v == null ? '' : String(v); this.selectionStart = this.selectionEnd = String(v ?? '').length; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  setCustomValidity() {} checkValidity() { return true; }
}
class Canvas extends HTMLElement { width = 300; height = 150; getContext() { const pen = { font: '16px sans-serif', measureText: (text) => ({ width: String(text).length * parseFloat(/([\d.]+)px/.exec(pen.font)?.[1] ?? 16) * 0.52 }) }; return new Proxy(pen, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } }); } }
class Picture extends HTMLElement { complete = true; naturalWidth = 1; naturalHeight = 1; decode() { return Promise.resolve(); } }
class SVGElement extends Element { get className() { return { baseVal: this.getAttribute('class') ?? '' }; } getBBox() { return { x: 0, y: 0, width: 100, height: 20 }; } getTotalLength() { return 100; } getComputedTextLength() { return this.textContent.length * 8; } getScreenCTM() { return { a: 1 }; } }

// --- The document and its window ---
class Document extends Ears {
  parentNode = null; childNodes = []; title = ''; hidden = false; visibilityState = 'visible'; activeElement = null; byKeys = false; fonts = { ready: Promise.resolve() };
  get nodeType() { return 9; }
  hasFocus() { return true; }
  createElement(name) { return FIELDS.has(name) || name === 'option' ? new Field(name) : name === 'canvas' ? new Canvas(name) : name === 'img' ? new Picture(name) : new HTMLElement(name); }
  createElementNS(space, name) { return /svg/.test(space) ? new SVGElement(name) : this.createElement(name); }
  createTextNode(text) { return new Text(text); }
  createDocumentFragment() { return new HTMLElement('fragment'); }
  createTreeWalker(root, what) { const all = []; const go = (n) => { for (const x of n.childNodes ?? []) { if (what === 4 ? x instanceof Text : what === 1 ? x instanceof Element : true) all.push(x); go(x); } }; go(root); let i = -1; return { currentNode: root, nextNode() { i++; this.currentNode = all[i] ?? this.currentNode; return all[i] ?? null; } }; }
  get images() { return this.body.querySelectorAll('img'); }
  querySelector(s) { return this.documentElement.matches(s) ? this.documentElement : this.documentElement.querySelector(s); }
  querySelectorAll(s) { return [...(this.documentElement.matches(s) ? [this.documentElement] : []), ...this.documentElement.querySelectorAll(s)]; }
  getElementById(id) { return this.documentElement.every.find((x) => x.getAttribute('id') === id) ?? null; }
  contains(n) { return n?.getRootNode?.() === this; }
  elementFromPoint() { return this.body; }
}
const document = new Document(); const view = new Ears();
document.documentElement = new HTMLElement('html'); document.documentElement.parentNode = document; document.childNodes.push(document.documentElement);
document.head = new HTMLElement('head'); document.body = new HTMLElement('body'); document.activeElement = document.body;

// Who watches its size hears of it once it stands in the document, and again when the form of the window changes.
const eyes = new Set(); let soon = false;
function look() { if (soon || !eyes.size) return; soon = true; setImmediate(() => { soon = false; for (const eye of [...eyes]) { const now = [...eye.on].filter(([el, was]) => el.clientWidth !== was); /* what has left the page is told so once, with a size of 0, as in a real window */ if (!now.length) continue; for (const [el] of now) eye.on.set(el, el.clientWidth); eye.hear(now.map(([target]) => ({ target, contentRect: target.getBoundingClientRect() })), eye); } }); }
class ResizeObserver { on = new Map(); constructor(hear) { this.hear = hear; } observe(el) { this.on.set(el, 0); eyes.add(this); look(); } unobserve(el) { this.on.delete(el); if (!this.on.size) eyes.delete(this); } disconnect() { this.on.clear(); eyes.delete(this); } }
class Blind { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }

document.documentElement.append(document.head, document.body);

/** Puts all this where the parts look for it. form: 'tall', 'wide' or 'narrow'. Call it again to change the form, as if the window had been drawn to another size. */
function install({ form: want = 'tall' } = {}) {
  if (!FORMS[want]) throw new Error(`There is no form "${want}"`); const other = want !== form; form = want;
  Object.assign(globalThis, {
    document, Node, Text, Element, HTMLElement, SVGElement, ResizeObserver, IntersectionObserver: Blind, MutationObserver: Blind, NodeFilter: { SHOW_ALL: -1, SHOW_ELEMENT: 1, SHOW_TEXT: 4 }, innerWidth: FORMS[form][0], innerHeight: FORMS[form][1],
    getComputedStyle: (el) => ({ getPropertyValue: (name) => (name === '--form' ? form : el.style?.getPropertyValue(name) ?? ''), lineHeight: '24px', fontSize: '17px', paddingBottom: '0px', paddingTop: '0px', paddingLeft: '0px', paddingRight: '0px', display: 'block', clipPath: 'none', overflowX: 'visible', overflowY: 'visible' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (fn) => setImmediate(() => fn(0)), cancelAnimationFrame: (n) => clearImmediate(n), CSS: { escape: (t) => String(t).replace(/[^\w-]/g, '\\$&'), supports: () => true },
    addEventListener: (...a) => view.addEventListener(...a), removeEventListener: (...a) => view.removeEventListener(...a), getSelection: () => ({ toString: () => '' }), Image: function Image() { return document.createElement('img'); }, devicePixelRatio: 1.5,
  });
  if (other) { view.dispatch('resize'); look(); }
}
/** Something that happens to the whole window: happens('keydown', { key: 'Escape' }). */
const happens = (type, more) => view.dispatch(type, more);
/** Empties the document, for the next test. */
function clean() { document.body.replaceChildren(); document.activeElement = document.body; document.byKeys = false; document.heard = []; view.heard = []; eyes.clear(); document.title = ''; }
module.exports = { document, Node, Text, Element, HTMLElement, SVGElement, install, happens, clean, unseen, FORMS };
