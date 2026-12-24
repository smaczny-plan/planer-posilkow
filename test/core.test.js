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
