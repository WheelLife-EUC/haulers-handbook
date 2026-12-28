'use strict';
const { PROBLEMS } = require('./hover');
const KEEP = 8;
const SOON = 500; // some names fade in late, and one look can misread
const RESTING = [220, SOON]; // the reader looks so soon after the mouse has stopped that the game may still be fading the name in
const WALKING = [SOON, 1200, 2500]; // the mouse can be still while the player walks up to a thing, so that takes a few looks more
const STILL_THERE = 1000; // how often to check on the name while the panel is up
const THINGS = ['item', 'commodity'];
const EARLY = 350; // the inventory can still show the box of the item before, so the first check on that comes sooner
const FOLLOW = 100; // while the mouse moves about on a thing it looks this soon whether it is still on it
const MANY = 7; // rows of a list over the game
const CALLED = 12000; // what the key brought up stays this long, wherever the mouse goes
const REPEATS = 200; // a key that is held down comes about 30 times a second
const HELD = 1000; // a press this soon after that is the same one, held too long, or an impatient one. Windows waits a second at most before it repeats a key

/** The smallest part of the screen that holds the name of a thing and every place where the mouse was on it. */
function around({ id, box: name }, { x, y }, before = null) {
  const { x: left, y: top, w, h } = before?.id === id ? before : name;
  const [from, to] = [Math.min(left, x), Math.min(top, y)];
  return { id, name, x: from, y: to, w: Math.max(left + w, x) - from, h: Math.max(top + h, y) - to };
}

/**
 * What happens between a read and the panel: find the name, show the price at once, then fill in the slower facts.
 * The name stands at the mouse, or in the box that the inventory opens for an item, far from it: a look with no name at one place goes on at the other.
 * While the panel is up it looks again now and then, and takes the panel away when the name is gone. When the mouse moves it looks where that is by then, and the panel stays as long as it is still on the thing.
 * What the key brings up stays, until it is pressed again or something else comes up. The key always gets an answer.
 * `service` finds and describes things, `panel` draws them, `again` asks the reader for another look after some milliseconds (with `true` at that box), `follow` for one where the mouse is by then,
 * and `whole` for one at the whole window of the game. They say false if the game isn't in front. `lacking` says why names may be missing, if they are.
 */
function createWatch({ service, panel, again = () => {}, follow = () => false, whole = () => false, lacking = () => null, now = Date.now, onSeen = () => {} }) {
  let turn = 0;
  let shown = null; // id of what the panel shows
  let drawnAt = null; // and the shop whose price it says is "right here"
  let misses = 0; // looks in a row without a name
  let look = null; // the one that is going on: why it began and where, and what the box says if nothing is known about that
  let second = false; // it is at its second place
  let fresh = false; // the mouse has just come to rest, and no name has been read there yet
  let looking = false; // another look has been asked for
  let following = false; // a look where the mouse has gone has been asked for
  let lost = 0; // looks like that in a row without the thing
  let on = null; // where its name stood, and all of the screen where the mouse has been on it so far
  let where = []; // the mouse and the name that the panel stands by
  let waiting = false; // the key was pressed, and the answer about the whole window is still to come
  let called = 0; // until then the panel shows what the key brought up
  let pinned = null; // and that is the id of it, or 'list'
  let left = false; // the mouse has been elsewhere since that came up
  let inBox = false; // and that was read in the box of an item
  let press = null; // the last press of the key: when, what of that was up by then, whether it still has no answer, and whether it was only the key being held down
  let last = null; // the latest read, for the check in Settings
  const seen = []; // things recognised lately, newest first
  const lookIn = (ms, box = false) => (looking = again(ms, box) !== false);
  const isCalled = () => now() < called;
  const clear = () => { shown = null; following = false; lost = 0; if (!isCalled()) { turn++; panel.hide(); } };
  /** The key was pressed once more. */
  const away = () => { turn++; called = 0; shown = null; looking = following = false; if (press) press.open = false; panel.hide(true); };
  const answered = () => { if (press) press.open = false; };
  const show = (card, ...where) => { answered(); return panel.show(card, ...where); };
  const note = (name, cursor) => { called = 0; return show({ kind: 'note', name }, cursor); }; // it takes the place of what was up
  const notKnown = (title) => `Nothing is known about "${title}"`;
  const shopHere = (card) => card.here?.terminalId ?? null;
  const itself = () => !!shown && !isCalled(); // the panel is up, and not because of the key
  const askToFollow = (ms) => (following = follow(ms, inBox) !== false);
  /** No name was made out for the mouse, but it is between places where it was on the thing, and the name of that still stands there. */
  function between(lines, spot) {
    if (!on || inBox || spot.x < on.x || spot.x > on.x + on.w || spot.y < on.y || spot.y > on.y + on.h) return null;
    const { name } = on;
    return service.identifyAll(lines, spot).find(({ id, box: b }) => id === on.id && b.x < name.x + name.w && b.x + b.w > name.x && b.y < name.y + name.h && b.y + b.h > name.y) ? { id: on.id, score: 1, box: name } : null;
  }
  /** The mouse is on the thing that the panel shows, at this spot. */
  function stay(hit, cursor, box, early = false) {
    lost = misses = 0;
    if (hit.box && !cursor.aims) on = around(hit, cursor, on);
    const place = box ? { ...hit.box, own: true } : hit.box;
    if (panel.keep?.(cursor, place)) where = [cursor, place];
    lookIn(early ? EARLY : STILL_THERE, box);
  }

  /** `aims`: the game hides the mouse, so this is the middle of the view, and `cursor` too. `box`: this is where the inventory opens the box of an item. */
  async function read({ why, ms, aims = false, black = false, box = false, cursor: spot, lines }) {
    const cursor = aims ? { ...spot, aims } : spot;
    if (why === 'whole') return waiting ? overview({ why, ms, aims, black, cursor, lines }) : undefined;
    if (why === 'again' && !looking) return; // asked for before the mouse moved on
    looking = false;
    if (why === 'follow') return following ? followed({ aims, box, cursor, spot, lines }) : undefined;
    following = false;
    if (why !== 'again') [second, fresh] = [false, why === 'rest' && !itself()];
    if (!second) look = { why, cursor, text: false, unknown: '', left };
    const hit = (box ? service.identifyBox(lines) : service.identify(lines, spot)) ?? (itself() && !box && !aims && look.why !== 'key' ? between(lines, spot) : null);
    let card = hit?.id ? service.card(hit.id) : null;
    if (hit?.id && !aims) service.lookedAt?.(hit, lines); // at a counter that may be what they buy next
    if (aims && !box && card && look.why !== 'key' && card.id !== shown && (!THINGS.includes(card.kind) || service.identifyAll(lines, spot).length > 2)) card = null; // names of ships and jobs fly through the view all the time, and on a page nobody knows which one is meant
    if (!second || card) last = { at: now(), why: look.why, ms, aims, lines: lines.map((l) => l.text), name: card?.name ?? null, score: card ? hit.score : null };
    if (!card) {
      look.text ||= lines.length > 0;
      if (box) look.unknown = hit?.title ?? '';
      second = !second && !aims && lookIn(0, !box); // nobody has the inventory open while the game hides the mouse
      return second ? undefined : nothing(look);
    }
    second = fresh = false;
    misses = 0;
    const early = box && look.why === 'rest';
    if (isCalled() && card.id === pinned) return look.why === 'key' ? (press?.up === pinned ? away() : answered()) : undefined; // it is up already
    if (isCalled() && look.why === 'rest') { lookIn(SOON, box); return; } // what the key brought up gives way only to a thing the mouse stays on
    if (look.why === 'key' || card.id !== shown || (look.why === 'rest' && isCalled())) remember(card);
    else if (shopHere(card) === drawnAt) return stay(hit, cursor, box, early); // otherwise they have come to another place meanwhile
    await present(card, cursor, hit.box, box, look.why === 'key', early);
  }

  /** The mouse went on, and this is what stands where it is now. Only the thing itself keeps the panel up: what the mouse passes comes up once it rests there. */
  function followed({ aims, box, cursor, spot, lines }) {
    following = false;
    const read = box ? service.identifyBox(lines) : service.identify(lines, spot);
    const hit = read ?? (box || aims ? null : between(lines, spot));
    const card = hit?.id ? service.card(hit.id) : null;
    if (card?.id === shown) return shopHere(card) === drawnAt ? stay(hit, cursor, box) : present(card, cursor, hit.box, box);
    if (card || lost++ || !askToFollow(1)) clear(); // one look can misread, so it takes another one, in the other size
  }

  async function nothing({ why, cursor, text, unknown, left: elsewhere }) {
    if (why === 'key') {
      if (isCalled() && !unknown && (press?.up || press?.held || !elsewhere)) return press?.up ? away() : answered(); // at another place it is a new question
      if (shown && !isCalled() && !look.other && (look.other = second = lookIn(1, inBox))) return; // that is up by itself, so this look only missed it: once more, in the other size
      turn++;
      shown = null;
      waiting = whole();
      if (waiting) return;
      onSeen(last);
      await note(lacking() ?? (unknown ? notKnown(unknown) : text ? 'No item, cargo or job name found here' : 'No text found here'), cursor);
      return;
    }
    const next = (cursor.aims ? WALKING : fresh ? RESTING : [SOON])[misses];
    misses++;
    if (next) lookIn(next);
    if (misses === 1 && (why === 'again' || itself())) return; // the panel stays for one more look
    clear();
    onSeen(last);
  }

  /**
   * The key was pressed where no name was read. This is the whole window of the game, in another size, so first it is a second try at the same places.
   * Then it is everything known in there, or a word on what to do. With the mouse in view a single thing elsewhere is a list too, since nobody points at it.
   */
  async function overview({ why, ms, aims, black, cursor, lines }) {
    waiting = false;
    const own = service.identifyBox(lines);
    const unknown = own ? !own.id && own.title : look?.unknown;
    const it = own ?? service.identify(lines, cursor);
    const all = unknown ? [] : it ? [it] : service.identifyAll(lines, cursor);
    const more = Math.max(0, all.length - MANY);
    const rows = all.slice(0, MANY).sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x).map(({ id, box }) => ({ card: service.card(id), box })).filter((r) => r.card);
    const [{ card: first, box } = {}, ...others] = rows;
    last = { at: now(), why, ms, aims, lines: lines.map((l) => l.text), name: first ? `${first.name}${others.length ? ` and ${others.length + more} more` : ''}` : null, score: null };
    turn++;
    if (!first) {
      onSeen(last);
      return note(black ? PROBLEMS.black : lacking() ?? (unknown ? notKnown(unknown) : `No item, cargo or job name found. ${aims ? 'Look straight at one, or rest the mouse on it' : 'Rest the mouse on one'}, and press the key again.`), cursor);
    }
    if (!others.length && isCalled() && press?.up === first.id) return away();
    if (!others.length && (it || aims)) { remember(first); return present(first, cursor, box, !!own, true); }
    onSeen(last);
    [called, pinned, left] = [now() + CALLED, 'list', false];
    await show({ kind: 'list', rows: rows.map((r) => r.card), more, stays: CALLED }, cursor);
  }

  function remember(card) {
    const old = seen.findIndex((s) => s.id === card.id);
    if (old >= 0) seen.splice(old, 1);
    seen.unshift({ id: card.id, kind: card.kind, name: card.name, at: last.at });
    seen.length = Math.min(seen.length, KEEP);
    onSeen(last);
  }

  /** `name` is the text that was recognised, which the panel leaves in view. `box`: it is the box of an item, and the panel stands beside it. `stays`: the key asked for it. */
  async function present(card, cursor, name, box, stays, early = false) {
    const place = box ? { ...name, own: true } : name;
    const mine = ++turn;
    [called, pinned] = stays ? [now() + CALLED, card.id] : [0, null];
    [left, inBox] = [false, box];
    waiting = following = false;
    lost = 0;
    on = box || cursor.aims || !name ? null : around({ id: card.id, box: name }, cursor);
    where = [cursor, place];
    [shown, drawnAt] = [card.id, shopHere(card)];
    const waits = await show({ ...card, ...(stays && { stays: CALLED }) }, cursor, place) === false;
    if (mine !== turn) return;
    if (waits) [shown, called] = [null, 0]; // the next look at the same thing draws it, or the next press of the key
    if (!stays) lookIn(early ? EARLY : STILL_THERE, box);
    if (waits || !card.more) return;
    const more = await service.entryMore(card.id).catch(() => null);
    if (mine !== turn || !more || (stays && !isCalled())) return; // the mouse has moved on
    const full = service.card(card.id);
    drawnAt = shopHere(full);
    await show({ ...full, ...(stays && { stays: called - now() }), stats: full.stats.length || full.glance?.length ? full.stats : more.stats.slice(0, 4) }, ...where);
  }

  /** The key was pressed. Its reading comes later. */
  function pressed() { press = { at: now(), up: isCalled() && called - now() < CALLED - HELD ? pinned : null, open: true, held: false }; }
  /** The key came again at once. So it is held down, and the press before was only Windows repeating it. */
  function holding() { if (press && now() - press.at < REPEATS) press.held = true; }
  /** The panel has gone by itself, because its time was up. If the mouse still rests on a thing, the next look brings that back. With `on` things come up by themselves, and it looks at once. */
  function gone(on = false) { shown = null; if (on) lookIn(0); }
  /** Something else took the panel, such as a timer that ran out. */
  function over() { called = 0; }
  /** The reader could not read. That matters only to whoever pressed the key. */
  async function failed(text, cursor) { if (press?.open) await note(text, cursor); }
  /** The last reading counts no more. `near`: only because the mouse went on, so that may still be on the thing. */
  function moved(near = false) {
    const open = second && look.why === 'key';
    left = true;
    misses = 0;
    looking = second = false;
    if (!near || open || !itself() || !askToFollow(FOLLOW)) clear();
    return open ? nothing(look) : undefined; // the key still wants an answer, although that spot is history
  }

  return { read, moved, press: pressed, holding, over, gone, failed, last: () => last, seen: () => [...seen] };
}

module.exports = { createWatch };
