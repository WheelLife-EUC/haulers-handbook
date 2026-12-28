// Prices you saw: what the helper read at cargo kiosks and in shops for gear, by shop, with a tick for each that goes to UEX, and the one button that sends them. With the switch for it on, those of a shop go by themselves a moment after it was named.
import { age, answer, block, button, buttons, card, chooser, h, howOld, kept, link, main, note, num, numberField, picture, pick, plural, rows, short, sure } from '../parts/index.mjs';

export const title = 'Prices you saw';
export const every = 60; // after half a day a price is no news any more

const shown = new Map(); // the pictures as the page shows them: visit -> { at, url }
const letGo = (id) => { if (shown.has(id)) URL.revokeObjectURL(shown.get(id).url); shown.delete(id); };
export async function load(view) {
  const d = await view.call('seen'); const pictured = d.visits.filter((v) => v.picture); for (const id of [...shown.keys()]) if (!pictured.some((v) => v.id === id)) letGo(id);
  await Promise.all(pictured.map(async ({ id, pictureAt }) => { if (shown.get(id)?.at === pictureAt) return; const got = await view.call('seenPicture', id); letGo(id); if (got) shown.set(id, { at: got.at, url: URL.createObjectURL(new Blob([Uint8Array.from(atob(got.jpg), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })) }); }));
  return { ...d, urls: Object.fromEntries([...shown].map(([id, { url }]) => [id, url])) };
}
export const find = (text, view, { visits = [] }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return words.length ? visits.flatMap((v) => v.rows).filter((r) => words.every((w) => r.name.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: r.scu === null ? 'shop' : 'crate', line: `${num(r.price)} aUEC, seen ${howOld(r.updatedAt, 'ago')}`, address: ['sell', { tab: 'worth', id: r.id }] })) : null; };

const LEVELS = ['Out of stock', 'Very low', 'Low', 'Medium', 'High', 'Very high', 'Full'];
/** Why a price can't go, and what helps. */
const LACKS = { late: 'too old to send', price: 'The kiosk rounded it. Put in the whole price to send it.', amount: 'Put in how much is on the shelf to send it.', raw: 'UEX takes no prices for raw ore', level: 'Say how full it is to send it.', number: "UEX doesn't list it, so it can't go" };

export function draw(view, d) {
  const { visits, share, auto } = d; const able = share.set && share.app; const fix = kept('putting right', null); const said = kept('what came of it', null); const busy = kept('on its way', false); const asks = kept('other shop', null); const held = kept('held for a look', null); const all = visits.reduce((n, v) => n + v.rows.length, 0); const isGear = (v) => v.kind === 'gear'; const cargo = visits.some((v) => !isGear(v));
  const call = async (...what) => { await view.call(...what); view.again(); };
  const away = async (v, r = null) => { const was = await view.call('removeSeen', v.id, r?.key ?? null); fix.value = null; view.again(); view.toast(r ? `${r.name} is off the list.` : `${plural(v.rows.length, 'price')} ${v.rows.length > 1 ? 'are' : 'is'} off the list.`, { undo: () => call('restoreSeen', was) }); };

  /** While somebody looks at a price or picks another shop, nothing goes. */
  const hold = async (v) => { if (!v.goes) return; held.value = v.id; await view.call('waitSeen', v.id, false); };
  const goOn = async (v) => { if (held.value !== v.id) return; held.value = null; await view.call('waitSeen', v.id, true); };

  // --- Sending ---
  const send = async () => {
    if (busy.value) return; busy.value = true; said.value = null; view.redraw();
    try { const got = await view.call('sendSeen'); said.value = got.words ? got : null; if (got.sent) view.toast(`${plural(got.sent, 'price')} from ${got.shops.join(' and ')} sent to UEX.`); } catch { said.value = { words: 'Something went wrong here on this PC', line: 'Look at your reports on UEX before you send again.' }; } finally { busy.value = false; }
    view.again();
  };
  const goes = { key: { words: 'Open the settings', go: ['settings', { tab: 'share' }] }, page: { words: 'Open UEX', out: true, go: 'https://uexcorp.space/' } };
  const came = said.value ?? (auto.said?.words ? auto.said : null);
  const answered = () => (came ? note({ sign: 'warn', tone: 'care', key: 'what UEX said', words: came.words, line: came.line, buttons: came.to === 'key' ? [goes.key] : [] })
    : auto.said?.sent > 0 && note({ sign: 'check', key: 'what went by itself', words: `${plural(auto.said.sent, 'price')} from ${auto.said.shops.join(' and ')} sent to UEX.` }));
  const picks = visits.some((v) => !v.shop && v.rows.some((r) => r.on && !r.lack));
  const press = () => (!share.set ? button({ words: 'Share prices with UEX', sign: 'globe', key: 'set up', go: goes.key.go })
    : !able ? main({ words: 'Add the second code for UEX', sign: 'key', go: goes.key.go })
    : main({ words: 'Send to UEX', sign: 'globe', busy: busy.value ? {} : null, off: d.ready ? null : picks ? 'Say first which shop it was' : 'No ticked price is ready to go', go: send }));
  const waiting = visits.reduce((n, v) => n + (v.goes ?? 0), 0); const more = d.ready - waiting;
  const count = () => (share.set && !able ? h('p.quiet', 'UEX takes no prices without it. You get it there for free.')
    : able && (auto.on ? more > 0 && h('p.quiet', `${plural(more, 'ticked price')} ${more > 1 ? 'wait' : 'waits'} for your press.`) : d.ready > 0 && h('p.quiet', `${plural(d.ready, 'ticked price')} ${d.ready > 1 ? 'go' : 'goes'} out when you press it, never before.`)));

  // --- One price ---
  const state = (r) => (r.sent ? `sent ${howOld(r.sent, 'ago')}` : r.maybe ? 'It may have arrived already' : r.far && !r.lack ? 'far from other reports or the first one, so it waits for your press' : share.set && r.lack ? LACKS[r.lack] ?? null : null);
  const right = (v, r) => () => block({ key: `right ${r.key}`, parts: [
    numberField({ words: 'Price', key: 'right price', value: r.price, unit: 'aUEC', min: 1, step: 0, whole: true, onvalue: (price) => price && call('setSeen', v.id, r.key, { price }) }),
    r.scu !== null && numberField({ words: 'On the shelf', key: 'right amount', value: r.scu, unit: 'SCU', min: 0, step: 0, whole: true, onvalue: (scu) => scu != null && call('setSeen', v.id, r.key, { scu }) }),
    r.scu !== null && pick({ about: 'How full', key: 'right level', look: 'menu', value: r.status, rows: LEVELS.map((words, i) => ({ value: i + 1, words })), onpick: (status) => status && call('setSeen', v.id, r.key, { status }) }),
    buttons([r.doubt && { words: 'It is right', kind: 'small', sign: 'check', key: 'right sure', go: async () => { fix.value = null; await view.call('setSeen', v.id, r.key, { sure: true }); await goOn(v); view.again(); } }, { words: 'Done', kind: 'small', key: 'right done', go: async () => { fix.value = null; await goOn(v); view.again(); } }, { words: 'Remove it', kind: 'small', key: 'right away', go: async () => { await away(v, r); await goOn(v); view.again(); } }].filter(Boolean)),
  ].filter(Boolean) });
  const row = (v) => (r) => { const open = fix.value === `${v.id} ${r.key}`; return { id: r.key, name: r.name, number: `${r.about ? '~' : ''}${num(r.price)}`, unit: 'aUEC', sign: null,
    line: r.doubt ? `Others say ${num(r.usual)}. Is it right? It doesn't count until you say so.` : [r.side === 'sell' ? 'shop buys it' : 'shop sells it', r.scu !== null && `${num(r.scu)} SCU`, r.status ? LEVELS[r.status - 1].toLowerCase() : r.scu !== null && r.lack !== 'raw' && 'level not read', r.was && `was ${num(r.was.price)}`, state(r)].filter(Boolean).join(', '),
    tick: share.set && !r.sent && !r.lack ? { on: r.on, words: `Send ${r.name}`, onturn: (on) => call('setSeen', v.id, r.key, { on }) } : null, drawn: open && right(v, r)(),
    button: open ? null : { words: r.doubt ? 'Check' : 'Fix', ear: `${r.doubt ? 'Check' : 'Fix'} ${r.name}`, go: async () => { fix.value = `${v.id} ${r.key}`; await hold(v); view.again(); } } }; };

  // --- One kiosk ---
  const shops = (v) => async (text) => [{ name: text ? null : isGear(v) ? 'They have these things' : 'They trade these goods', rows: (await view.call('seenShops', v.id, text)).map((s) => ({ id: s.id, name: s.name, line: s.name.includes(s.short) ? s.system : `${s.short}, ${s.system}`, sign: 'shop' })) }];
  const choose = (v, id) => { asks.value = null; held.value = null; return call('setSeenShop', v.id, id); };
  const bare = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''); const whole = (s) => (bare(s.name).includes(bare(s.short)) ? s.name : `${s.name}, ${s.short}`);
  const which = (v) => { const near = [...v.reads.slice(0, 3), ...v.usual].slice(0, 4); return block({ key: `which ${v.id}`, title: near.length ? 'Which shop was it?' : null, parts: [
    buttons(near.map((s) => ({ words: whole(s), sign: v.reads.includes(s) ? 'check' : 'shop', key: `read ${v.id} ${s.id}`, go: () => choose(v, s.id) }))),
    chooser({ words: near.length ? 'Another shop' : 'Which shop was it?', key: `shop ${v.id}`, hint: 'Type the shop or the place', find: shops(v), empty: `No shop for ${isGear(v) ? 'gear' : 'cargo'} is called so.`, onpick: (s) => s.id && choose(v, s.id) }),
  ].filter(Boolean) }); };
  const kiosk = (v) => () => {
    const asking = !v.shop && (!v.own || share.set); const open = asking || asks.value === v.id;
    return card({ key: `kiosk ${v.id}`, title: v.shop?.name ?? v.own?.name ?? 'A shop you have to name', line: [age(v.updatedAt), v.filled && 'The helper read the shop off the screen.', v.own && (v.own.by === 'game' ? 'The game told the place. That stays on this PC.' : 'From the place you typed in.')].filter(Boolean),
      parts: [open && which(v), v.goes && note({ sign: 'globe', key: `goes ${v.id}`, words: `${plural(v.goes, 'price')} ${v.goes > 1 ? 'go' : 'goes'} to UEX in a moment.`, buttons: [{ words: 'Stop', kind: 'small', key: `stop ${v.id}`, go: () => call('waitSeen', v.id, false) }] }), auto.on && v.shop && v.ready > 0 && !v.picture && h('p.quiet', 'Without a picture nothing goes by itself.'), rows({ about: `Prices at ${v.shop?.name ?? v.own?.name ?? 'this kiosk'}`, key: `prices ${v.id}`, rows: v.rows.map(row(v)) }), v.picture && d.urls[v.id] && photo(v),
        buttons([!open && { words: 'It was another shop', kind: 'small', key: `other ${v.id}`, go: async () => { asks.value = v.id; await hold(v); view.again(); } }, { words: 'Remove all', kind: 'small', key: `all ${v.id}`, ear: `Remove all ${plural(v.rows.length, 'price')} of ${v.shop?.name ?? 'this kiosk'}`, go: () => away(v) }].filter(Boolean))].filter(Boolean) });
  };
  const photo = (v) => block({ key: `picture ${v.id}`, title: 'This picture goes along', parts: [picture({ url: d.urls[v.id], alt: 'The kiosk or shop as the helper saw it', high: 180, larger: true }), v.id === visits.find((x) => x.picture).id && h('p.quiet', 'UEX may decline your prices without one.'), button({ words: 'Leave it out', kind: 'small', key: `no picture ${v.id}`, ear: `Leave out the picture of ${v.shop?.name ?? v.own?.name ?? 'this shop'}`, go: () => call('removeSeenPicture', v.id) })].filter(Boolean) });

  const off = !d.on || !d.panel; const asked = visits.filter((v) => !v.shop && !v.own).length;
  const [large, rest] = !all ? ['You saw no prices yet', off ? 'The helper is not looking for them.' : 'Open a cargo kiosk in the game, or the screen of a shop for gear, and rest the mouse on a price.'] : [`${plural(all, 'price')} you saw`, asked ? `${asked > 1 ? `${num(asked)} ${visits.some(isGear) ? 'places' : 'kiosks'} have` : `One ${visits.some(isGear) ? 'place' : 'kiosk'} has`} no shop yet` : `They count for ${cargo ? 'your runs' : 'you'} until a newer report comes`];
  return {
    scene: 'city-night', low: view.form === 'tall', head: [() => answer({ words: large, rest })],
    left: [all > 0 && press, all > 0 && count, answered, !all && !off && (() => main({ words: 'Trade runs', sign: 'trade', go: ['sell', { tab: 'routes' }] })), off && (() => note({ sign: 'info', key: 'off', words: d.on ? 'The hover panel is off, so nothing is read.' : 'Noting prices is switched off.', buttons: [{ words: 'Open the switch', go: ['settings', { tab: 'panel' }] }] })),
      () => !all && link({ words: 'Share prices with UEX', sign: 'globe', go: goes.key.go })].filter(Boolean),
    cards: visits.map(kiosk),
  };
}
