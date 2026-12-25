const t = require('node:test'), a = require('node:assert/strict');
const C = require('../app/core.js'), S = require('../app/samples.js');
const prod = o => ({ name: 'x', dept: 'Inne', byWeight: false, packSize: 1, unit: 'kg', price: 1, pieceWeight: null, ...o });
const P = new Map([
  ['maka', prod({ name: 'Mąka', price: 3.5 })], ['mleko', prod({ name: 'Mleko', unit: 'l', price: 4 })],
  ['jaja', prod({ name: 'Jajka', packSize: 10, unit: 'szt', price: 11 })], ['bez', prod({ name: 'Bez ceny', price: null })],
  ['jab', prod({ name: 'Jabłka', byWeight: true, price: 4.5 })], ['jabw', prod({ name: 'Jabłka2', byWeight: true, price: 4, pieceWeight: 200 })]
]);
const rec = (ingredients, servings = 4) => ({ name: 'R', servings, ingredients, cats: ['obiad'] });
const i = (pid, qty, unit) => ({ pid, qty, unit, name: pid });
// Prosty magazyn: plan = { data: [[rid, porcje]] }, odhaczanie jak w aplikacji.
const D0 = '2026-12-21', D3 = '2026-12-24', SUN = '2026-12-27';
const world = (rs, plan, prods = P) => {
  const w = { recipes: new Map(Object.entries(rs)), products: prods, days: new Map(), lists: new Map() };
  w.plan = pl => Object.entries(pl).forEach(([d, ms]) => w.days.set(d, { meals: ms.map(([rid, servings]) => ({ rid, servings })) })); w.plan(plan);
  w.see = (x, y = x) => C.shopList(x, y, w);
  w.day = d => { const k = C.dayKey(d); if (!w.lists.has(k)) w.lists.set(k, { items: {}, manual: [] }); return w.lists.get(k).items; };
  w.buy = (pid, x, y = x) => { for (const [d, part] of C.buyParts(w.see(x, y).items.find(i => i.id === pid), 'b' + w.lists.size + x, x, y)) { const s = w.day(d); (s[pid] ??= { home: false, parts: [] }).parts.push(part); } };
  w.home = (pid, d) => { w.day(d)[pid] = { home: true, parts: [] }; };
  return w;
};
const run = (rs, meals, prods) => world(rs, { [D0]: meals.map(m => [m.rid, m.servings]) }, prods).see(D0, SUN);
t('300 g mąki: posiłek 1,05, zakupy 3,50', () => {
  const r = rec([i('maka', 300, 'g')]);
  a.equal(C.recipeCost(r, 4, P).sum, 1.05);
  const l = run({ r }, [{ rid: 'r', servings: 4 }]);
  a.equal(l.totals.total, 3.5); a.equal(l.items[0].leftBase, 1000);
});
t('sumowanie z dwóch przepisów, g i kg', () => {
  const l = run({ r: rec([i('maka', 300, 'g')]), q: rec([i('maka', 0.8, 'kg')]) }, [{ rid: 'r', servings: 4 }, { rid: 'q', servings: 4 }]);
  a.equal(l.items.length, 1); a.equal(Math.round(l.items[0].need), 1100); a.equal(l.items[0].leftBase, 2000); a.equal(l.totals.total, 7);
});
t('porcje skalują', () => { const r = rec([i('mleko', 500, 'ml')]); a.equal(C.recipeCost(r, 8, P).sum, 4); a.equal(C.recipeCost(r, 1, P).sum, 0.5); });
t('brak ceny i sztuki bez wagi nie są zerem', () => {
  a.equal(C.recipeCost(rec([i('bez', 1, 'kg')]), 4, P).missing[0].reason, 'price');
  a.equal(C.recipeCost(rec([i('jab', 2, 'szt')]), 4, P).missing[0].reason, 'unit');
  a.equal(C.recipeCost(rec([i('jabw', 2, 'szt')]), 4, P).sum, 1.6);
  const l = run({ r: rec([i('jab', 2, 'szt')]) }, [{ rid: 'r', servings: 4 }]); a.equal(l.totals.missing.length, 1); a.equal(l.items[0].odd.s, 2);
});
t('na wagę bez zaokrąglania', () => a.equal(run({ r: rec([i('jab', 700, 'g')]) }, [{ rid: 'r', servings: 4 }]).totals.total, 3.15));
t('dokładnie pełne opakowanie nie daje dodatkowego', () => a.equal(run({ r: rec([i('maka', 0.1, 'kg')], 1) }, [{ rid: 'r', servings: 3 }, { rid: 'r', servings: 7 }]).items[0].leftBase, 1000));
t('lista na dzień pokazuje tylko ten dzień, na tydzień wszystko razem', () => {
  const w = world({ r: rec([i('maka', 300, 'g')]), q: rec([i('mleko', 1, 'l')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4], ['q', 4]] });
  a.equal(w.see(D0).items.length, 1); a.equal(w.see(D3).items.length, 2); a.equal(w.see('2026-12-22').items.length, 0);
  const l = w.see(D0, SUN); a.equal(l.items.find(x => x.id === 'maka').need, 600); a.equal(l.totals.total, 7.5);
});
t('kupione na dzień widać w tygodniu, resztka starcza na kolejny dzień', () => {
  const w = world({ r: rec([i('maka', 300, 'g')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }); w.buy('maka', D0);
  const wk = w.see(D0, SUN); a.equal(wk.items[0].bought, true); a.equal(wk.totals.bought, 3.5); a.equal(wk.totals.left, 0);
  const th = w.see(D3).items[0]; a.equal(th.bought, true); a.equal(th.elsewhere, true); a.equal(th.cost, 0);
});
t('resztka za mała: dokup tylko brak; nie przechodzi na następny tydzień', () => {
  const w = world({ r: rec([i('maka', 600, 'g')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]], '2026-12-28': [['r', 4]] }); w.buy('maka', D0);
  const th = w.see(D3).items[0]; a.equal(th.partial, true); a.equal(th.short, 200); a.equal(th.leftBase, 1000);
  const nx = w.see('2026-12-28').items[0]; a.equal(nx.bought, false); a.equal(nx.partial, false);
  const m = w.see('2026-12-01', '2026-12-31').items[0]; a.equal(m.short, 800); a.equal(m.boughtCost, 3.5); a.equal(m.leftCost, 3.5);
});
t('kupione na tydzień lub miesiąc widać w każdym dniu', () => {
  const w = world({ r: rec([i('maka', 600, 'g')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]], '2026-12-28': [['r', 4]] }); w.buy('maka', '2026-12-01', '2026-12-31');
  for (const d of [D0, D3, '2026-12-28']) a.equal(w.see(d).items[0].bought, true, d);
  a.equal(w.see('2026-12-01', '2026-12-31').totals.bought, 7); a.equal(w.see(D0, SUN).totals.left, 0);
});
t('zmiana planu po zakupie: usunięty posiłek zostawia zakup, nowy pokazuje brak', () => {
  const w = world({ r: rec([i('maka', 1, 'kg')]) }, { [D0]: [['r', 4]] }); w.buy('maka', D0); w.plan({ [D0]: [] });
  const g = w.see(D0, SUN).items[0]; a.equal(g.inPlan, false); a.equal(g.bought, true); a.equal(g.boughtCost, 3.5);
  w.plan({ [D0]: [['r', 6]] }); const m = w.see(D0, SUN).items[0]; a.equal(m.partial, true); a.equal(m.short, 500); a.equal(m.boughtCost, 3.5); a.equal(m.leftCost, 3.5);
});
t('na wagę i sztuki bez przelicznika', () => {
  const w = world({ r: rec([i('jab', 700, 'g')]), q: rec([i('jab', 2, 'szt')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4], ['q', 4]] }); w.buy('jab', D0);
  a.equal(w.see(D0).items[0].bought, true); const th = w.see(D3).items[0]; a.equal(th.bought, false); a.equal(th.short, 700);
  w.buy('jab', D3); a.equal(w.see(D0, SUN).items[0].bought, true); a.equal(w.see(D0, SUN).totals.bought, 6.3);
});
t('mam w domu dotyczy dnia i nie liczy się', () => {
  const w = world({ r: rec([i('maka', 1, 'kg')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }); w.home('maka', D0);
  a.equal(w.see(D0).totals.total, 0); const l = w.see(D0, SUN).items[0]; a.equal(l.home, false); a.equal(l.someHome, true); a.equal(l.need, 1000);
  w.home('maka', D3); a.equal(w.see(D0, SUN).items[0].home, true); a.equal(w.see(D0, SUN).totals.total, 0);
});
t('rzeczy spoza planu: z dnia widać w tygodniu, z tygodnia widać w dniu z dopiskiem', () => {
  const w = world({}, {}), m = id => ({ id, name: id, dept: 'Inne', qty: 2, price: 3, bought: false });
  w.lists.set(C.dayKey(D3), { items: {}, manual: [m('mydlo')] }); w.lists.set(D0 + '_' + SUN, { items: {}, manual: [m('gabka')] });
  a.equal(w.see(D3).items.length, 2); a.equal(w.see(D0, SUN).items.length, 2); const g = w.see(D0).items; a.equal(g.length, 1); a.deepEqual(g[0].wide, [D0, SUN]); a.equal(w.see('2026-12-01', '2026-12-31').totals.left, 12); a.equal(w.see('2026-12-28').items.length, 0);
});
t('składnik dopisany samą nazwą: jest na liście, kwota oznaczona jako niepełna', () => {
  const bare = C.clean.products({ name: 'Koperek', unit: 'g', packSize: null, price: 5 }); a.equal(bare.price, null);
  const w = world({ r: rec([i('k', 20, 'g')]) }, { [D0]: [['r', 4]] }, new Map([['k', bare]]));
  const l = w.see(D0); a.equal(l.items[0].need, 20); a.equal(l.items[0].cost, null); a.equal(l.totals.missing[0].reason, 'price'); w.buy('k', D0); a.equal(w.see(D0).items[0].bought, true);
  a.equal(C.recipeCost(rec([i('k', 1, 'szt')]), 4, new Map([['k', bare]])).missing[0].reason, 'price');
});
t('liczby i format', () => { a.equal(C.parseNum('12,50 zł'), 12.5); a.equal(C.parseNum(''), null); a.ok(Number.isNaN(C.parseNum('-3'))); a.ok(Number.isNaN(C.parseNum('1,2,3'))); a.equal(C.money(12.5), '12,50\u00a0zł'); a.equal(C.portions(22), '22\u00a0porcje'); a.equal(C.portions(12), '12\u00a0porcji'); a.equal(C.portions(1.5), '1,5\u00a0porcji'); });
t('daty', () => { a.equal(C.monday('2026-12-27'), '2026-12-21'); a.equal(C.monday('2026-12-21'), '2026-12-21'); a.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); a.equal(C.addDays('2026-10-25', 1), '2026-10-26'); a.deepEqual(C.monthRange('2028-02-10'), ['2028-02-01', '2028-02-29']); });
t('kopia: odrzuca obce, zachowuje dane', () => {
  a.throws(() => C.readBackup('x')); a.throws(() => C.readBackup('{"app":"inna"}'));
  const s = S('2026-12-23'); const j = { app: 'planer-posilkow', version: 1, data: { products: Object.fromEntries(s.products), recipes: Object.fromEntries(s.recipes), days: { '2026-12-23': { meals: [{ id: 'a', rid: 'r-hummus', cat: 'obiad', servings: 2 }] } }, lists: {} } };
  const b = C.readBackup(JSON.stringify(j)); a.equal(b.data.products.size, s.products.length); a.equal(b.data.days.size, 1); a.equal(b.skipped, 0);
});
t('przykłady: każdy przepis ma pełny koszt', () => { const s = S('2026-12-23'), p = new Map(s.products); for (const [, r] of s.recipes) { const c = C.recipeCost(r, r.servings, p); a.equal(c.missing.length, 0, r.name); a.ok(c.sum > 0); } });
t('pełna wartość do edycji', () => { for (const x of [0.125, 0.004, 1 / 3, 1500, 0.0000004]) a.ok(Math.abs(C.parseNum(C.raw(x)) - x) < 1e-9); a.equal(C.raw(0.125), '0,125'); a.equal(C.num(0.125), '0,125'); });
t('sztuki bez wagi: kwota nie jest zerem', () => a.equal(run({ r: rec([i('jab', 2, 'szt')]) }, [{ rid: 'r', servings: 4 }]).items[0].cost, null));
t('zakup na miesiąc: reszta z opakowania służy cały miesiąc', () => {
  const M = ['2026-12-01', '2026-12-31'], w = world({ r: rec([i('maka', 100, 'g')], 1) }, { '2026-12-02': [['r', 3]], '2026-12-16': [['r', 1]] }); w.buy('maka', ...M);
  w.plan({ '2026-12-16': [['r', 2]], '2026-12-30': [['r', 4]], '2026-12-09': [['r', 1]] });
  const m = w.see(...M); a.equal(m.items[0].bought, true); a.equal(m.totals.total, 3.5);
  for (const d of ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-30']) a.equal(w.see(d).items[0].bought, true, d);
  w.plan({ '2026-12-30': [['r', 5]] }); a.equal(w.see(...M).items[0].short, 100); a.equal(w.see('2026-12-28', '2027-01-03').items[0].short, 100);
});
t('odhaczenia z poprzedniej wersji zostają', () => {
  const w = world({ r: rec([i('maka', 300, 'g')]), q: rec([i('mleko', 1, 'l')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4], ['q', 4]] }), k = D0 + '_' + SUN;
  w.lists.set(k, C.clean.lists({ items: { maka: { bought: true, home: false, have: 1000, dim: 'm', name: 'Mąka' }, mleko: { bought: false, home: true } }, manual: [] }, k));
  const l = w.see(D0, SUN); a.equal(l.items.find(x => x.id === 'maka').bought, true); a.equal(l.totals.bought, 3.5); a.equal(l.items.find(x => x.id === 'mleko').home, true); a.equal(w.see(D3).items.find(x => x.id === 'maka').bought, true);
  a.deepEqual(C.clean.lists(JSON.parse(JSON.stringify(w.lists.get(k))), k), w.lists.get(k));
});
t('usunięty produkt i zmiana jednostki nie cofają zakupu', () => {
  const prods = new Map(P), w = world({ r: rec([i('maka', 300, 'g')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }, prods); w.buy('maka', D0, SUN);
  prods.set('maka', prod({ name: 'Mąka', unit: 'szt', price: 3 })); a.equal(w.see(D0, SUN).items[0].bought, true); a.equal(w.see(D3).items[0].bought, true);
  prods.delete('maka'); a.equal(w.see(D0, SUN).items[0].bought, true); a.equal(w.see(D3).items[0].bought, true);
});
t('losowe zakupy dzień po dniu dają tę samą kwotę co cały tydzień', () => {
  let z = 7; const rnd = n => (z = (z * 16807) % 2147483647) % n;
  for (let k = 0; k < 300; k++) {
    const pl = {}; C.range(D0, SUN).forEach(d => { if (rnd(3)) pl[d] = [['r', 1 + rnd(9)]]; });
    const w = world({ r: rec([i('maka', 100, 'g')], 1) }, pl), full = w.see(D0, SUN).totals.total;
    for (const d of Object.keys(pl).sort(() => rnd(3) - 1)) { const it = w.see(d).items[0]; if (!it.bought) w.buy('maka', d); a.equal(w.see(d).items[0].bought, true); }
    const e = w.see(D0, SUN); a.equal(e.totals.left, 0); a.equal(e.totals.total, full);
  }
});
t('o reszcie z poprzedniego tygodnia lista przypomina, ale jej nie dolicza', () => {
  const w = world({ r: rec([i('maka', 300, 'g')]) }, { [D0]: [['r', 4]], '2026-12-29': [['r', 4]], '2027-01-05': [['r', 12]] }); w.buy('maka', D0, SUN);
  for (const v of [['2026-12-29'], ['2026-12-28', '2027-01-03'], ['2026-12-01', '2026-12-31']]) { const it = w.see(...v).items[0]; a.equal(it.bought, false); a.equal(it.rest, 700); }
  a.equal(w.see('2027-01-05').items[0].rest, 0); a.equal(w.see(D0, SUN).items[0].rest, 0);
});

// ---- lodówka, zamrażarka i doradca ----
const T0 = 1798000000000, bid = ms => ms.toString(36) + '-x';
const st = o => ({ place: 'lodowka', exp: null, day: D0, at: T0, cut: 0, end: null, ...o });
const withStock = (w, o) => { w.stock = new Map(Object.entries(o).map(([k, v]) => [k, st(v)])); return w; };
const one = (w, pid, x, y = x) => w.see(x, y).items.find(i => i.id === pid);
t('zapas zmniejsza zakupy, najpierw we wcześniejszym dniu', () => {
  const w = withStock(world({ r: rec([i('mleko', 600, 'ml')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l' } });
  a.equal(one(w, 'mleko', D0).inStock, true); a.equal(w.see(D0).totals.total, 0); a.equal(w.see(D0).totals.count, 0);
  const x = one(w, 'mleko', D0, SUN); a.ok(Math.abs(x.short - 200) < 1e-6); a.ok(Math.abs(x.stock - 1000) < 1e-6); a.equal(x.partial, false); a.equal(x.leftBase, 1000); a.deepEqual(x.places, ['w lodówce']);
  w.buy('mleko', D0, SUN); const y = one(w, 'mleko', D0, SUN); a.equal(y.bought, true); a.equal(y.boughtCost, 4);
});
t('zapas po terminie nie pokrywa posiłku', () => {
  const w = withStock(world({ r: rec([i('mleko', 500, 'ml')]) }, { [D3]: [['r', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l', exp: '2026-12-23' } });
  a.equal(one(w, 'mleko', D3).short, 500); w.stock.get('s').exp = D3; a.equal(one(w, 'mleko', D3).inStock, true);
});
t('najpierw zużywa się to, co ma krótszy termin', () => {
  const w = withStock(world({ r: rec([i('mleko', 500, 'ml')]) }, { [D0]: [['r', 4]] }), { a: { pid: 'mleko', qty: 1, unit: 'l' }, b: { pid: 'mleko', qty: 1, unit: 'l', exp: D3, place: 'zamrazarka' } });
  const s = C.stockState(D0, w); a.equal(s.find(x => x.id === 'b').free, 500); a.equal(s.find(x => x.id === 'a').free, 1000);
});
t('miniony dzień zużył zapas, zamknięty wpis dalej tłumaczy tamten dzień', () => {
  const w = withStock(world({ r: rec([i('mleko', 600, 'ml')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l' } });
  const s = C.stockState('2026-12-23', w)[0]; a.equal(s.past, 600); a.equal(s.now, 400); a.equal(s.free, 0);
  w.stock.set('s', st({ pid: 'mleko', qty: 0.6, unit: 'l', end: '2026-12-23' }));
  a.equal(one(w, 'mleko', D0).inStock, true); a.equal(one(w, 'mleko', D3).short, 600); a.equal(C.stockState('2026-12-23', w).length, 0);
});
t('kupione i wpisane do lodówki nie liczy się dwa razy', () => {
  const w = world({ r: rec([i('mleko', 600, 'ml')]) }, { [D0]: [['r', 4]] }), k = w.day(D0);
  const put = () => { for (const [d, part] of C.buyParts(one(w, 'mleko', D0), bid(T0), D0, D0)) (w.day(d).mleko ??= { home: false, parts: [] }).parts.push(part); }; put();
  a.equal(C.openPurchase('mleko', D0, w), 1000);
  withStock(w, { s: { pid: 'mleko', qty: 1, unit: 'l', at: T0 + 9, cut: T0 + 9 } });
  let s = C.stockState(D0, w)[0]; a.equal(s.free, 400); const x = one(w, 'mleko', D0); a.equal(x.bought, true); a.equal(x.boughtCost, 4); a.equal(C.openPurchase('mleko', D0, w), 0);
  w.stock.get('s').cut = 0; a.equal(C.stockState(D0, w)[0].free, 1000); // „mam to oprócz zakupów”
  w.stock.set('s', st({ pid: 'mleko', qty: 0, unit: 'l', cut: T0 + 9, end: D0 })); a.equal(one(w, 'mleko', D0).short, 600); a.ok(k);
});
t('mam w domu też zużywa zapas, ale niczego nie dolicza', () => {
  const w = withStock(world({ r: rec([i('mleko', 600, 'ml')]) }, { [D0]: [['r', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l' } }); w.home('mleko', D0);
  a.equal(C.stockState(D0, w)[0].free, 400); a.equal(one(w, 'mleko', D0).home, true);
});
t('doradca: pierwsze to, co się psuje, i to, co bez zakupów', () => {
  const w = withStock(world({ psuje: rec([i('mleko', 500, 'ml')]), cale: rec([i('maka', 200, 'g')]), brak: rec([i('maka', 200, 'g'), i('jaja', 2, 'szt'), i('bez', 1, 'kg')]), nic: rec([i('jaja', 2, 'szt')]) }, {}),
    { m: { pid: 'mleko', qty: 1, unit: 'l', exp: '2026-12-22' }, f: { pid: 'maka', qty: 500, unit: 'g', place: 'zamrazarka' } });
  const adv = C.advisor(D0, D0, w), x = Object.fromEntries([...w.recipes].map(([id, r]) => [id, adv(r, 4)]));
  a.ok(x.psuje.score > x.cale.score && x.cale.score > x.brak.score); a.equal(x.cale.all, true); a.equal(x.nic.used.length, 0);
  a.equal(x.brak.cost, 11); a.equal(x.brak.partial, true); a.deepEqual(x.brak.missing, ['Jajka', 'Bez ceny']);
});
t('doradca nie rozdaje tego, co zabrał inny posiłek, i liczy resztę opakowania', () => {
  const w = withStock(world({ r: rec([i('mleko', 800, 'ml')]), q: rec([i('mleko', 500, 'ml'), i('maka', 300, 'g')]), z: rec([i('maka', 300, 'g')]) }, { [D3]: [['r', 4], ['z', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l' } });
  const x = C.advisor(D0, D0, w)(w.recipes.get('q'), 4); a.ok(Math.abs(x.used[0].q - 200) < 1e-6); a.deepEqual(x.missing.map(m => m.replace(/\u00a0/g, ' ')), ['Mleko (brakuje 300 ml)']); a.equal(x.cost, 4); a.deepEqual(x.listed, ["Mąka"]); a.equal(x.all, false); // mąka z opakowania, które i tak jest na liście
});
t('koszt z doradcy zgadza się z listą zakupów po dodaniu posiłku', () => {
  const rs = {}, pids = [['maka', 'g', 700], ['mleko', 'ml', 700], ['jaja', 'szt', 6], ['jab', 'g', 700]]; let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 300; k++) {
    for (let n = 0; n < 4; n++) rs['r' + n] = rec(pids.filter(() => rnd(3)).map(([p, u, m]) => i(p, 1 + rnd(m), u)));
    const days = C.range(D0, SUN), w = world(rs, Object.fromEntries(days.filter(() => rnd(2)).map(d => [d, [['r' + rnd(3), 4]]])));
    withStock(w, Object.fromEntries(pids.filter(() => rnd(2)).map(([p, u, m]) => [p, { pid: p, qty: 1 + rnd(m * 3), unit: u }])));
    if (rnd(2)) for (const [p] of pids) if (rnd(2) && one(w, p, D0, SUN)?.short) w.buy(p, D0, SUN);
    const before = w.see(D0, SUN).totals.left, d = days[rnd(7)], r = w.recipes.get('r3'), x = C.advisor(d, D0, w)(r, 4);
    w.days.set(d, { meals: [...(w.days.get(d)?.meals || []), { rid: 'r3', servings: 4 }] });
    a.ok(Math.abs(w.see(D0, SUN).totals.left - before - x.cost) < 0.02, `${k}: lista ${w.see(D0, SUN).totals.left - before}, doradca ${x.cost}`);
    for (const s of C.stockState(D0, w)) a.ok(s.free >= 0 && s.free <= s.base);
  }
});
t('kopia: zapasy wracają, stara kopia bez zapasów też się wczytuje', () => {
  const data = { products: {}, recipes: {}, days: {}, lists: {} }, mk = d => JSON.stringify({ app: 'planer-posilkow', version: 1, data: d });
  a.equal(C.readBackup(mk(data)).data.stock, undefined);
  const b = C.readBackup(mk({ ...data, stock: { s: st({ pid: 'x', qty: 1, unit: 'l' }), zly: st({ pid: 'x', qty: -1, unit: 'l' }), z2: { pid: 'x', place: 'szafa', qty: 1, unit: 'l', day: D0 } } }));
  a.equal(b.data.stock.size, 1); a.equal(b.skipped, 2);
});
t('na dni sprzed wpisania zapasu nie trzeba już dokupować', () => {
  const w = withStock(world({ r: rec([i('jaja', 2, 'szt')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }), { s: { pid: 'jaja', qty: 6, unit: 'szt', day: D3 } });
  const x = one(w, 'jaja', D0, SUN); a.equal(x.inStock, true); a.equal(x.leftCost, 0); a.equal(C.stockState(D3, w)[0].free, 4); a.equal(one(w, 'jaja', D0).before, true);
});
t('koszt z doradcy zgadza się z listą także przy planie na dwa tygodnie i datach „zużyj do”', () => {
  const rs = {}, pids = [['maka', 'g', 700], ['mleko', 'ml', 700], ['jaja', 'szt', 6], ['jab', 'g', 700]]; let seed = 11, bad = 0, later = 0; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 1500; k++) {
    for (let n = 0; n < 4; n++) rs['r' + n] = rec(pids.filter(() => rnd(3)).map(([p, u, m]) => i(p, 1 + rnd(m), u)));
    const two = C.range(D0, C.addDays(D0, 13)), w = world(rs, Object.fromEntries(two.filter(() => rnd(2)).map(d => [d, [['r' + rnd(3), 4]]])));
    withStock(w, Object.fromEntries(pids.filter(() => rnd(2)).map(([p, u, m]) => [p, { pid: p, qty: 1 + rnd(m * 5), unit: u, exp: rnd(3) ? null : two[rnd(14)] }])));
    const d = two[rnd(7)], x = C.advisor(d, D0, w)(w.recipes.get('r3'), 4), before = w.see(D0, SUN).totals.left; if (x.later.length) later++;
    w.days.set(d, { meals: [...(w.days.get(d)?.meals || []), { rid: 'r3', servings: 4 }] });
    if (Math.abs(w.see(D0, SUN).totals.left - before - x.cost) > 0.02) bad++;
  }
  a.equal(bad, 0); a.ok(later > 50);
});
t('lista podaje tylko to, co naprawdę jest w lodówce', () => {
  const w = withStock(world({ r: rec([i('jaja', 5, 'szt')]), q: rec([i('jaja', 8, 'szt')]) }, { [D0]: [['r', 4]], '2026-12-25': [['q', 4]] }), { s: { pid: 'jaja', qty: 6, unit: 'szt', day: D3 } });
  const x = one(w, 'jaja', D0, SUN); a.equal(x.need, 8); a.equal(x.stock, 6); a.equal(x.short, 2); a.equal(x.partial, false);
});
t('zapas w innej jednostce: doradca i lista o nim mówią', () => {
  const w = withStock(world({ r: rec([i('jab', 3, 'szt')]) }, { [D0]: [['r', 4]] }), { s: { pid: 'jab', qty: 1, unit: 'kg' } });
  a.equal(one(w, 'jab', D0).oddStock, 1000); const x = C.advisor(D0, D0, w)(w.recipes.get('r'), 4); a.equal(x.unsure[0].q, 1000); a.deepEqual(x.missing, []); a.equal(x.all, false);
});
t('kupione na jeden dzień, wpisane mniej: zostaje ślad zakupu', () => {
  const w = world({ r: rec([i('jaja', 5, 'szt')]) }, { [D0]: [['r', 4]] }); for (const [d, part] of C.buyParts(one(w, 'jaja', D0), bid(T0), D0, D0)) w.day(d).jaja = { home: false, parts: [part] };
  withStock(w, { s: { pid: 'jaja', qty: 3, unit: 'szt', cut: T0 + 5 } }); const x = one(w, 'jaja', D0); a.equal(x.short, 2); a.equal(x.partial, true); a.equal(x.have, 10);
});
t('zjedzony posiłek jest pamiętany i nie odejmuje się drugi raz', () => {
  const w = world({ r: rec([i('mleko', 500, 'ml')]), q: rec([i('mleko', 400, 'ml')]) }, { [D0]: [['r', 4], ['q', 4]] }); w.days.get(D0).meals.forEach((m, n) => { m.id = 'm' + n; });
  withStock(w, { s: { pid: 'mleko', qty: 1, unit: 'l' } }); a.deepEqual(C.mealsLeft('mleko', D0, w).map(m => m.q), [500, 400]);
  a.deepEqual(C.splitEaten(500, C.mealsLeft('mleko', D0, w)), { m0: 500 });
  w.stock.set('z', C.clean.stock(st({ pid: 'mleko', qty: 300, unit: 'ml', end: '2026-12-22', ate: { m0: 300, 'zły klucz!': 1 } }))); a.deepEqual(w.stock.get('z').ate, { m0: 300 });
  a.deepEqual(C.mealsLeft('mleko', D0, w).map(m => m.q), [200, 400]); // drugi karton pokryje resztę
  w.stock.set('z', C.clean.stock(st({ pid: 'mleko', qty: 500, unit: 'ml', end: '2026-12-22', ate: { m0: 500 } })));
  a.deepEqual(C.mealsLeft('mleko', D0, w).map(m => m.id), ['m1']); const x = C.stockState(D0, w)[0]; a.equal(x.now, 1000); a.equal(x.free, 600); a.equal(C.raw(0), '0');
});
const D1 = '2026-12-22', D2 = '2026-12-23';
const cook = (w, d, more, n = 0) => { const m = w.days.get(d).meals[n]; m.id = 'g' + d + n; if (more) m.more = more; return m; };
t('gotowanie na kilka dni: składniki raz w dniu gotowania, koszt po równo w dniach jedzenia', () => {
  const w = world({ r: rec([i('mleko', 500, 'ml')]) }, { [D0]: [['r', 4]] }); cook(w, D0, [1, 3]);
  a.equal(w.see(D0).items[0].need, 1500); a.equal(w.see(D1).items.length, 0); a.equal(w.see(D0, SUN).items[0].need, 1500);
  a.deepEqual([D0, D1, D2, D3].map(d => C.eatenOn(d, w.days).map(m => m.cook)), [[D0], [D0], [], [D0]]);
  a.equal(C.mealsCost(C.eatenOn(D1, w.days), w.recipes, P).sum, 2);
});
t('gotowanie na kilka dni zużywa zapas w dniu gotowania i daje to samo co jeden duży posiłek', () => {
  const mk = big => { const w = world({ r: rec([i('mleko', 500, 'ml')]) }, { [D0]: [['r', big ? 12 : 4]] }); if (!big) cook(w, D0, [1, 2]); return withStock(w, { s: { pid: 'mleko', qty: 1, unit: 'l' } }); };
  const x = mk(false), y = mk(true); a.equal(C.stockState(D0, x)[0].free, 0); a.deepEqual(x.see(D0, SUN).totals, y.see(D0, SUN).totals); a.equal(x.see(D0).items[0].short, 500);
});
t('onlyDates: ucina i przesuwa gotowanie', () => {
  const m = { id: 'm', rid: 'r', cat: 'obiad', servings: 2, more: [1, 2, 5] };
  a.deepEqual(C.onlyDates(m, D0, e => e !== D1), { d: D0, m: { ...m, more: [2, 5] } });
  a.deepEqual(C.onlyDates(m, D0, e => e > D1), { d: D2, m: { ...m, more: [3] } });
  a.deepEqual(C.onlyDates(m, D0, e => e === D1).m, { id: 'm', rid: 'r', cat: 'obiad', servings: 2 }); a.equal(C.onlyDates(m, D0, e => e > SUN), null);
});
t('zapis kilku dni przechodzi przez kopię, złe wartości odpadają', () => {
  const c = x => C.clean.days({ meals: [{ id: 'a', rid: 'r', cat: 'deser', servings: 2, more: x }] }, D0).meals[0].more;
  a.deepEqual(c([3, 1, 1, 0, 7, 1.5, 'x']), [1, 3]); a.equal(c([]), undefined); a.equal(c('zle'), undefined); a.equal(c(undefined), undefined);
});
t('to samo gotowanie podzielone na więcej dni nie zmienia zakupów ani zapasów', () => {
  for (const [s, n] of [[2, 5], [4, 1], [1.5, 3], [1, 6]]) for (let k = n + 1; k <= 7; k++) {
    const w = world({ r: rec([i('mleko', 500, 'ml'), i('jaja', 3, 'szt')], 3) }, { [D0]: [['r', s]] }), more = x => Array.from({ length: x - 1 }, (_, j) => j + 1);
    const m = cook(w, D0, more(n)); withStock(w, { s: { pid: 'mleko', qty: 400, unit: 'ml' } }); w.buy('mleko', D0); w.buy('jaja', D0); const x = w.see(D0, SUN).totals, y = C.stockState(D0, w)[0].free;
    m.more = more(k); m.servings = (s * n) / k; w.days.set(D0, C.clean.days(JSON.parse(JSON.stringify(w.days.get(D0))), D0));
    a.deepEqual(w.see(D0, SUN).totals, x); a.ok(Math.abs(C.stockState(D0, w)[0].free - y) < 1e-6); a.equal(w.see(D0, SUN).items.filter(q => !q.bought).length, 0);
  }
});
t('data zakupu zapisuje się w zapasach i w kopii, a stare wpisy działają bez niej', () => {
  const s = st({ pid: 'x', qty: 1, unit: 'kg' }); a.equal(C.clean.stock({ ...s, buy: D0 }).buy, D0);
  for (const buy of [undefined, null, '', 'wczoraj', '2026-13-40']) a.equal('buy' in C.clean.stock({ ...s, buy }), false);
});
// ---- „mam w domu” na część i gotowe dania ----
const part = (w, pid, q, x, y = x) => { for (const [d, h] of C.splitHome(one(w, pid, x, y), q, D0)) Object.assign(w.day(d)[pid] ??= { home: false, parts: [] }, { hq: h, hd: one(w, pid, x, y).dim, ht: T0 + 1 }); };
t('mam w domu część: kupuje się tylko resztę, w pełnych opakowaniach', () => {
  const w = world({ r: rec([i('maka', 1.5, 'kg')]) }, { [D0]: [['r', 4]] }); a.equal(one(w, 'maka', D0).leftCost, 7); part(w, 'maka', 600, D0);
  const l = one(w, 'maka', D0); a.equal(l.homeQ, 600); a.equal(l.short, 900); a.equal(l.leftCost, 3.5); a.equal(l.bought, false); a.equal(l.partial, false); a.equal(l.home, false); a.equal(w.see(D0).totals.total, 3.5);
  w.buy('maka', D0); const b = one(w, 'maka', D0); a.equal(b.bought, true); a.equal(b.have, 1000); a.equal(w.see(D0).totals.left, 0); a.equal(w.see(D0, SUN).totals.total, 3.5);
});
t('mam w domu część w tygodniu dzieli się na dni i zgadza w każdym widoku', () => {
  const w = world({ r: rec([i('maka', 1, 'kg')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }); part(w, 'maka', 1200, D0, SUN);
  a.equal(one(w, 'maka', D0, SUN).short, 800); a.equal(one(w, 'maka', D0).home, true); a.equal(one(w, 'maka', D3).short, 800); a.equal(w.see(D0, SUN).totals.total, 3.5);
});
t('mam w domu schodzi ze stanu od razu: część, całość i to, co po terminie', () => {
  const mk = () => withStock(world({ r: rec([i('mleko', 600, 'ml')]) }, { [D3]: [['r', 4]] }), { s: { pid: 'mleko', qty: 1, unit: 'l' } }), see = w => { const s = C.stockState(D0, w)[0]; return [s.now, s.shown, s.aside, s.free]; };
  let w = mk(); a.deepEqual(see(w), [1000, 1000, 0, 400]); part(w, 'mleko', 200, D3); a.deepEqual(see(w), [1000, 800, 200, 800]); a.equal(one(w, 'mleko', D3).short, 400); // reszta zapasu zostaje
  w = mk(); w.home('mleko', D3); a.deepEqual(see(w), [1000, 400, 600, 400]); a.equal(C.stockState(SUN, w)[0].now, 400);
  w = mk(); w.stock.get('s').exp = D0; a.equal(one(w, 'mleko', D3).short, 600); w.home('mleko', D3); a.deepEqual(see(w), [1000, 400, 600, 400]);
  w = mk(); part(w, 'mleko', 0, D3); a.equal(one(w, 'mleko', D3).short, 600); a.deepEqual(see(w), [1000, 1000, 0, 1000]);
});
t('mam w domu część: mniejszy posiłek nie zostawia reszty, większy dokupuje różnicę', () => {
  const w = world({ r: rec([i('maka', 1, 'kg')]) }, { [D0]: [['r', 4]] }); part(w, 'maka', 700, D0);
  w.plan({ [D0]: [['r', 2]] }); let l = one(w, 'maka', D0); a.equal(l.home, true); a.equal(l.short, 0); a.equal(w.see(D0).totals.total, 0);
  w.plan({ [D0]: [['r', 8]] }); l = one(w, 'maka', D0); a.equal(l.homeQ, 700); a.equal(l.short, 1300);
});
t('mam w domu część przechodzi przez zapis, złe wartości odpadają', () => {
  const k = C.dayKey(D0), c = o => C.clean.lists({ items: { maka: { home: false, parts: [], name: 'M', dept: 'Inne', ...o } }, manual: [] }, k).items.maka;
  a.equal(c({ hq: 300, hd: 'm' }).hq, 300); a.equal(c({ hq: 0, hd: 'm' }).hq, 0); for (const o of [{}, { hq: -1, hd: 'm' }, { hq: 'x', hd: 'm' }, { hq: 5, hd: 'q' }]) a.equal(c(o), undefined); a.equal('hq' in c({ home: true, hq: 5, hd: 'm' }), false);
});
t('gotowe danie: porcje schodzą z zamrażarki po dniu posiłku, brak trafia na listę', () => {
  const p = new Map([['gol', C.clean.products({ name: 'Gołąbki', dept: 'Mrożonki', packSize: 1, unit: 'porcja', price: 0 })]]), r = C.clean.recipes({ name: 'Gołąbki', cats: ['obiad'], servings: 1, ingredients: [{ pid: 'gol', qty: 1, unit: 'porcja', name: 'Gołąbki' }], ready: true });
  a.equal(r.ready, true); const w = withStock(world({ r }, { [D1]: [['r', 2]] }, p), { s: { pid: 'gol', place: 'zamrazarka', qty: 5, unit: 'porcja' } });
  a.equal(C.stockState(D0, w)[0].free, 3); a.equal(C.stockState(D1, w)[0].now, 5); a.equal(C.stockState(D2, w)[0].now, 3); a.equal(one(w, 'gol', D1).inStock, true); a.equal(w.see(D1).totals.missing.length, 0);
  w.plan({ [D1]: [['r', 6]] }); a.equal(one(w, 'gol', D1).short, 1); a.equal(C.qty(2, 'p'), '2\u00a0porcje'); a.equal(C.recipeCost(r, 2, p).sum, 0); a.equal(C.recipeCost(r, 2, p).missing.length, 0);
});
t('los: suma „w domu” i „do kupienia” zawsze daje potrzebę, a zapas nie schodzi poniżej zera', () => {
  let s = 7; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  for (let k = 0; k < 300; k++) {
    const w = withStock(world({ r: rec([i('mleko', 100 * (1 + rnd(9)), 'ml')]) }, Object.fromEntries([D0, D1, D2, D3].filter(() => rnd(3)).map(d => [d, [['r', 1 + rnd(6)]]]))), { s: { pid: 'mleko', qty: 100 * (1 + rnd(20)), unit: 'ml', ...(rnd(2) && { exp: D1 }) } });
    const l = one(w, 'mleko', D0, SUN); if (!l) continue; if (rnd(3) === 0 && one(w, 'mleko', D0)) w.buy('mleko', D0); const o = one(w, 'mleko', D0, SUN), q = Math.min(o.open, 50 * rnd(40)); part(w, 'mleko', q, D0, SUN);
    const n = one(w, 'mleko', D0, SUN); a.ok(Math.abs(n.homeQ - q) < 1e-6 && Math.abs(n.short - (o.open - q)) < 1e-6, JSON.stringify([k, q, n.homeQ, n.short, o.open])); const z = C.stockState(D0, w)[0]; a.ok(z.shown >= 0 && z.free >= 0 && z.free <= z.shown + 1e-6);
  }
});
t('mam w domu część nie rusza minionych dni i tego, co już zjedzone', () => {
  const mk = () => { const w = withStock(world({ r: rec([i('maka', 300, 'g')]) }, { [D0]: [['r', 4]], [D3]: [['r', 4]] }), { s: { pid: 'maka', qty: 500, unit: 'g' } }); w.today = D2; return w; };
  const put = (w, q) => { for (const [d, h] of C.splitHome(one(w, 'maka', D0, SUN), q, D2)) w.day(d).maka = { home: false, parts: [], hq: h, hd: 'm', ht: T0 + 1 }; };
  for (const q of [0, 100, 200]) { const w = mk(), o = one(w, 'maka', D0, SUN); a.equal(o.open, 300); a.equal(o.got, 200); put(w, q); const s = C.stockState(D2, w)[0]; a.equal(s.now, 200); a.equal(s.shown, 200 - q); a.equal(one(w, 'maka', D0, SUN).short, 300 - q); }
  const w = mk(); w.home('maka', D3); a.equal(one(w, 'maka', D0, SUN).home, true); a.equal(C.stockState(D2, w)[0].now, 200);
});
t('część w domu, zakup i wpisanie zakupu do lodówki: nic nie trzeba kupować drugi raz', () => {
  for (const own of [0, 200]) { // z zapasem w spisie i bez
    const w = withStock(world({ r: rec([i('maka', 300, 'g')]) }, { [D3]: [['r', 4]] }), own ? { s: { pid: 'maka', qty: own, unit: 'g' } } : {}), t1 = T0 + 1000, t2 = T0 + 2000, t3 = T0 + 3000;
    w.day(D3).maka = { home: false, parts: [], hq: 200, hd: 'm', ht: t1 }; for (const [, p] of C.buyParts(one(w, 'maka', D3), t2.toString(36) + '-x', D3, D3)) w.day(D3).maka.parts.push(p); a.equal(one(w, 'maka', D3).bought, true);
    w.stock.set('n', st({ pid: 'maka', qty: 1000, unit: 'g', at: t3, cut: t3 })); const l = one(w, 'maka', D3); a.equal(l.short, 0); a.equal(l.bought, true); a.equal(C.stockState(D0, w).find(s => s.id === 'n').free, own ? 900 : 700);
    if (own) a.equal(C.stockState(D0, w).find(s => s.id === 's').free, 0);
  }
  const w = withStock(world({ r: rec([i('maka', 300, 'g')]) }, { [D3]: [['r', 4]] }), {}); w.day(D3).maka = { home: false, parts: [], hq: 200, hd: 'm', ht: T0 + 1 };
  w.stock.set('n', st({ pid: 'maka', qty: 200, unit: 'g', at: T0 + 2 })); a.equal(one(w, 'maka', D3).short, 100); // samo wpisanie tego, co było w domu, nie ukrywa braku
});
t('los: zaznaczenie części w tygodniu nigdy nie zmienia tego, ile jest teraz na półce', () => {
  let s = 11; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  for (let k = 0; k < 500; k++) {
    const w = withStock(world({ r: rec([i('mleko', 100 * (1 + rnd(9)), 'ml')]) }, Object.fromEntries([D0, D1, D2, D3, SUN].filter(() => rnd(3)).map(d => [d, [['r', 1 + rnd(6)]]]))), { s: { pid: 'mleko', qty: 100 * (1 + rnd(20)), unit: 'ml' } }); w.today = D2;
    const o = one(w, 'mleko', D0, SUN); if (!o) continue; const now = C.stockState(D2, w)[0].now, q = Math.min(o.open, 50 * rnd(40));
    for (const [d, h] of C.splitHome(o, q, D2)) w.day(d).mleko = { home: false, parts: [], hq: h, hd: 'v', ht: T0 + 1 };
    a.ok(Math.abs(C.stockState(D2, w)[0].now - now) < 1e-6, 'stan ' + k); a.ok(Math.abs(one(w, 'mleko', D0, SUN).short - (o.open - q)) < 1e-6, 'brak ' + k);
  }
});
t('zaznaczone „mam w domu” trzyma się starego zapasu, gdy zakup trafi do lodówki', () => {
  for (const exp of [null, D3]) for (const all of [false, true]) {
    const w = withStock(world({ r: rec([i('maka', 600, 'g')]) }, { [D1]: [['r', 4]] }), { z: { pid: 'maka', place: 'zamrazarka', qty: all ? 600 : 400, unit: 'g' } }), k = C.dayKey(D1);
    w.day(D1).maka = all ? { home: true, parts: [], ht: T0 + 1000 } : { home: false, parts: [], hq: 400, hd: 'm', ht: T0 + 1000 };
    if (!all) for (const [, p] of C.buyParts(one(w, 'maka', D1), (T0 + 2000).toString(36) + '-x', D1, D1)) w.day(D1).maka.parts.push(p);
    w.stock.set('n', st({ pid: 'maka', qty: 500, unit: 'g', exp, at: T0 + 3000, cut: all ? 0 : T0 + 3000 })); w.lists.set(k, C.clean.lists(JSON.parse(JSON.stringify(w.lists.get(k))), k));
    const s = (d, id) => C.stockState(d, w).find(x => x.id === id); a.equal(s(D0, 'z').shown, 0); a.equal(s(D0, 'n').free, all ? 500 : 300); a.equal(s(D2, 'z').now, 0); a.equal(s(D2, 'n').now, all ? 500 : 300); a.equal(one(w, 'maka', D1).short, 0);
  }
});
t('poprawienie ilości starego zapasu po zaznaczeniu nie zamienia go z zakupem', () => {
  for (const all of [false, true]) for (const q of [350, 450, 700]) for (const e of [null, D1]) {
    const w = withStock(world({ r: rec([i('maka', 600, 'g')]) }, { [D1]: [['r', 4]] }), {}); w.day(D1).maka = all ? { home: true, parts: [], ht: T0 + 1000 } : { home: false, parts: [], hq: 400, hd: 'm', ht: T0 + 1000 };
    w.stock.set('z', C.clean.stock(st({ pid: 'maka', place: 'zamrazarka', qty: all ? 600 : 400, unit: 'g', exp: e })));
    if (!all) for (const [, p] of C.buyParts(one(w, 'maka', D1), (T0 + 2000).toString(36) + '-x', D1, D1)) w.day(D1).maka.parts.push(p);
    w.stock.set('n', st({ pid: 'maka', qty: 500, unit: 'g', at: T0 + 3000, cut: all ? 0 : T0 + 3000 }));
    w.stock.set('z', C.clean.stock({ ...w.stock.get('z'), qty: q, at: T0 + 4000, born: T0 })); const want = all ? 600 : 400, s = (d, id) => C.stockState(d, w).find(x => x.id === id);
    a.equal(s(D0, 'z').aside, Math.min(q, want)); a.equal(s(D2, 'z').now, Math.max(0, q - want)); a.equal(s(D2, 'n').now, 500 - (all ? 0 : 200) - Math.max(0, want - q)); a.equal(one(w, 'maka', D1).short, 0);
  }
});
t('zapas się skończył albo jest go mniej: „mam w domu” maleje o tyle samo', () => {
  const mk = (mark, more = {}) => { const w = withStock(world({ r: rec([i('maka', 600, 'g')]) }, { [D0]: [['r', 4]] }), { z: { pid: 'maka', place: 'zamrazarka', qty: 600, unit: 'g' }, ...more }); w.day(D0).maka = { parts: [], ht: T0 + 1, ...mark }; return w; };
  const go = (w, fn) => { const was = C.homeUse('maka', D0, w); fn(w); return C.homeLoss(was, C.homeUse('maka', D0, w)); }, all = { home: true }, part = { home: false, hq: 400, hd: 'm' };
  a.deepEqual(go(mk(all), w => w.stock.delete('z')), [[D0, 0, 'm']]); a.deepEqual(go(mk(part), w => w.stock.delete('z')), [[D0, 0, 'm']]);
  a.deepEqual(go(mk(all), w => { w.stock.get('z').qty = 200; }), [[D0, 200, 'm']]); a.deepEqual(go(mk(part), w => { w.stock.get('z').qty = 500; }), []); a.deepEqual(go(mk(all), w => { w.stock.get('z').qty = 900; }), []);
  a.deepEqual(go(mk(all, { n: { pid: 'maka', qty: 1, unit: 'kg' } }), w => w.stock.delete('z')), []); // drugi zapas to pokrywa
  const w = mk(all); w.stock.get('z').qty = 200; a.deepEqual(go(w, x => x.stock.delete('z')), [[D0, 400, 'm']]); // 400 g nigdy nie było w spisie, więc zostaje
  a.deepEqual(go(mk(all), w => { Object.assign(w.stock.get('z'), { end: D1 }); }), []); // zużyty na dzisiejszy posiłek
});
