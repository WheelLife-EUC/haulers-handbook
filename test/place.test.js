const test = require('node:test');
const assert = require('node:assert/strict');
const { placePanel, placeAside, placeCard, mayStay } = require('../src/hover/place');
const panel = { width: 360, height: 240 };
const inside = (p, a) => p.x >= a.x && p.y >= a.y && p.x + panel.width <= a.x + a.width && p.y + panel.height <= a.y + a.height;
const overlaps = (p, c) => c.x >= p.x && c.x <= p.x + panel.width && c.y >= p.y && c.y <= p.y + panel.height;

test('opens beside the mouse, never under it and never off the screen', () => {
  const main = { x: 0, y: 0, width: 2560, height: 1440 };
  const left = { x: -2560, y: 357, width: 2560, height: 1440 };
  for (const area of [main, left]) {
    for (const fx of [0, 0.1, 0.5, 0.9, 1]) for (const fy of [0, 0.1, 0.5, 0.9, 1]) {
      const cursor = { x: area.x + fx * (area.width - 1), y: area.y + fy * (area.height - 1) };
      const p = placePanel(cursor, panel, area);
      assert.ok(inside(p, area), `${JSON.stringify(cursor)} -> ${JSON.stringify(p)}`);
      assert.ok(!overlaps(p, cursor), `covers the mouse at ${JSON.stringify(cursor)}`);
    }
  }
});
test('goes to the left of the mouse when the right side has no room', () => {
  const p = placePanel({ x: 2400, y: 700 }, panel, { x: 0, y: 0, width: 2560, height: 1440 });
  assert.ok(p.x + panel.width < 2400);
});
test('a panel larger than the screen still starts at its corner', () => {
  assert.deepEqual(placePanel({ x: 50, y: 50 }, { width: 900, height: 900 }, { x: 0, y: 0, width: 400, height: 300 }), { x: 0, y: 0 });
});
test('while the player aims, what they look at and its name stay in view', () => {
  const area = { x: -2560, y: 357, width: 2560, height: 1440 };
  const middle = { x: area.x + 1280, y: area.y + 720 };
  const free = (p) => p.x > middle.x + 100 || p.x + panel.width < middle.x - 100;
  const p = placeAside(middle, panel, area);
  assert.ok(inside(p, area) && free(p) && p.x > middle.x, JSON.stringify(p));
  assert.equal(p.y + panel.height / 2, middle.y);
  for (const name of [{ x: middle.x + 20, y: middle.y - 10, w: 300, h: 30 }, { x: middle.x - 320, y: middle.y - 10, w: 300, h: 30 }, { x: middle.x - 300, y: middle.y + 40, w: 600, h: 30 }]) {
    const q = placeAside(middle, panel, area, name);
    assert.ok(inside(q, area) && free(q), JSON.stringify(q));
    assert.ok(q.x >= name.x + name.w || q.x + panel.width <= name.x, `covers the name at ${JSON.stringify(name)}`);
  }
  const small = { x: 0, y: 0, width: 640, height: 480 };
  assert.ok(inside(placeAside({ x: 320, y: 240 }, panel, small), small), 'also on a small screen');
});
test('keeps clear of the name it just read', () => {
  const area = { x: 0, y: 0, width: 2560, height: 1440 };
  const cursor = { x: 1000, y: 600 };
  const tooltip = { x: 1040, y: 610, w: 300, h: 30 };
  assert.ok(placePanel(cursor, panel, area, tooltip).x + panel.width < cursor.x, 'the game shows its own box on the right, so go left');
  const below = { x: 950, y: 625, w: 200, h: 30 };
  const p = placePanel(cursor, panel, area, below);
  assert.ok(p.x > below.x + below.w || p.x + panel.width < below.x || p.y > below.y + below.h || p.y + panel.height < below.y);
});
test('a name just above or below the mouse stays free too, also near the edges of the screen, where the side that is left would lie on it', () => {
  const free = (p, size, box) => p.x >= box.x + box.w || p.x + size.width <= box.x || p.y >= box.y + box.h || p.y + size.height <= box.y;
  const large = { width: 2560, height: 1440 }; const usual = { width: 1920, height: 1080 }; const tight = { width: 1280, height: 720 };
  const seen = placePanel({ x: 2142, y: 281 }, { width: 400, height: 386 }, { x: 0, y: 0, ...large }, { x: 1687, y: 320, w: 640, h: 35 });
  assert.ok(free(seen, { width: 400, height: 386 }, { x: 1687, y: 320, w: 640, h: 35 }), JSON.stringify(seen));
  let [rooms, none] = [0, 0];
  for (const area of [{ x: 0, y: 0, ...large }, { x: -1920, y: 200, ...usual }, { x: 0, y: 0, ...tight }]) for (const size of [{ width: 400, height: 130 }, { width: 400, height: 386 }]) for (const w of [120, 300, 640]) for (const off of [-60, -34, 14, 40]) for (const part of [0.05, 0.5, 0.95]) {
    for (let fx = 0.01; fx < 1; fx += 0.07) for (let fy = 0.06; fy < 0.95; fy += 0.08) {
      const at = { x: area.x + fx * area.width, y: area.y + fy * area.height }; const name = { x: Math.max(area.x, Math.min(at.x - w * part, area.x + area.width - w)), y: at.y + off, w, h: 26 }; const p = placePanel(at, size, area, name);
      const say = `${JSON.stringify(at)} ${JSON.stringify(name)} ${JSON.stringify(size)} -> ${JSON.stringify(p)}`;
      const mouse = { ...at, w: 1, h: 1 }; const on = (q) => q.x >= area.x && q.y >= area.y && q.x + size.width <= area.x + area.width && q.y + size.height <= area.y + area.height;
      const room = [area.x, name.x - size.width, name.x + w, area.x + area.width - size.width].some((x) => [area.y, name.y - size.height, name.y + name.h, area.y + area.height - size.height].some((y) => on({ x, y }) && free({ x, y }, size, name) && free({ x, y }, size, mouse)));
      assert.ok(on(p), `off the screen: ${say}`); assert.ok(free(p, size, mouse), `lies on the mouse: ${say}`); if (room) { assert.ok(free(p, size, name), `lies on the name: ${say}`); rooms++; } else none++;
    }
  }
  assert.ok(rooms > 40 * none, `${rooms} with room, ${none} without`);
});
test('in the inventory it stands beside the box of the game, on the side where nothing can be clicked', () => {
  // The box of the game starts right of the middle, the items to its right, the player's own things far on the left.
  for (const area of [{ x: 0, y: 0, width: 2560, height: 1440 }, { x: 0, y: 0, width: 1920, height: 1080 }, { x: -3440, y: 200, width: 3440, height: 1440 }]) {
    const middle = area.x + area.width / 2;
    const h = area.height;
    const box = { x: middle + 0.063 * h, y: area.y + 0.26 * h, w: 0.28 * h, h: 0.4 * h, own: true };
    const p = placeCard({ at: { x: middle + 0.6 * h, y: area.y + 0.6 * h }, size: panel, area, name: box });
    assert.ok(inside(p, area) && p.x + panel.width < box.x && p.x > middle - 0.41 * h, JSON.stringify(p));
    assert.equal(p.y, box.y);
    const mirrored = { ...box, x: middle - 0.063 * h - box.w };
    assert.ok(placeCard({ at: { x: middle - 0.6 * h, y: area.y + 0.6 * h }, size: panel, area, name: mirrored }).x > mirrored.x + mirrored.w);
    const at = { x: box.x - 100, y: box.y + 50 };
    assert.ok(!overlaps(placeCard({ at, size: panel, area, name: box }), at), 'never over the mouse');
  }
});
test('while the game hides the mouse a note stands at the top, where it is seen and nothing is aimed at', () => {
  const area = { x: -2560, y: 357, width: 2560, height: 1440 };
  const middle = { x: area.x + 1280, y: area.y + 720 };
  const small = { width: 300, height: 40 };
  const p = placeCard({ at: middle, size: small, area, aims: true, note: true });
  assert.equal(p.x + small.width / 2, middle.x);
  assert.ok(p.y > area.y + 100 && p.y < area.y + 300, String(p.y));
  assert.deepEqual(placeCard({ at: middle, size: panel, area, aims: true }), placeAside(middle, panel, area));
  assert.deepEqual(placeCard({ at: { x: -2000, y: 800 }, size: small, area, note: true }), placePanel({ x: -2000, y: 800 }, small, area));
});
test('while the mouse goes on over the thing the panel stays put, unless it would lie on the mouse or the name, or that is elsewhere now', () => {
  const up = { x: 500, y: 500, ...panel };
  const name = { x: 100, y: 480, w: 200, h: 20 };
  const say = (at, more = {}) => mayStay({ panel: up, at, name, before: name, ...more });
  assert.deepEqual([say({ x: 300, y: 490 }), say({ x: 490, y: 700 }), say({ x: 520, y: 520 })], [true, true, false]);
  assert.equal(say({ x: 300, y: 490 }, { name: { ...name, w: 500, h: 30 } }), false, 'it would lie on the name');
  assert.equal(say({ x: 300, y: 700 }, { name: { ...name, y: 690 } }), false, 'the same thing further down the list');
  assert.equal(say({ x: 300, y: 700 }, { name: { ...name, y: 690 }, aims: true }), true, 'the view turns all the time');
  assert.equal(say({ x: 300, y: 490 }, { name: null, before: null }), true);
});
