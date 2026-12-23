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
const run = (rs, meals, list, prods = P) => C.computeList(C.buildNeeds(meals, new Map(Object.entries(rs)), prods), list, prods);
t('300 g mąki: posiłek 1,05, zakupy 3,50', () => {
  const r = rec([i('maka', 300, 'g')]);
  a.equal(C.recipeCost(r, 4, P).sum, 1.05);
  const l = run({ r }, [{ rid: 'r', servings: 4 }]);
  a.equal(l.totals.total, 3.5); a.equal(l.items[0].packs, 1);
});
t('sumowanie z dwóch przepisów, g i kg', () => {
  const l = run({ r: rec([i('maka', 300, 'g')]), q: rec([i('maka', 0.8, 'kg')]) }, [{ rid: 'r', servings: 4 }, { rid: 'q', servings: 4 }]);
  a.equal(l.items.length, 1); a.equal(Math.round(l.items[0].need), 1100); a.equal(l.items[0].packs, 2); a.equal(l.totals.total, 7);
});
t('porcje skalują', () => { const r = rec([i('mleko', 500, 'ml')]); a.equal(C.recipeCost(r, 8, P).sum, 4); a.equal(C.recipeCost(r, 1, P).sum, 0.5); });
t('brak ceny i sztuki bez wagi nie są zerem', () => {
  a.equal(C.recipeCost(rec([i('bez', 1, 'kg')]), 4, P).missing[0].reason, 'price');
  a.equal(C.recipeCost(rec([i('jab', 2, 'szt')]), 4, P).missing[0].reason, 'unit');
  a.equal(C.recipeCost(rec([i('jabw', 2, 'szt')]), 4, P).sum, 1.6);
  const l = run({ r: rec([i('jab', 2, 'szt')]) }, [{ rid: 'r', servings: 4 }]); a.equal(l.totals.missing.length, 1); a.equal(l.items[0].odd.s, 2);
});
t('na wagę bez zaokrąglania', () => a.equal(run({ r: rec([i('jab', 700, 'g')]) }, [{ rid: 'r', servings: 4 }]).totals.total, 3.15));
t('dokładnie pełne opakowanie nie daje dodatkowego', () => a.equal(run({ r: rec([i('maka', 0.1, 'kg')], 1) }, [{ rid: 'r', servings: 3 }, { rid: 'r', servings: 7 }]).items[0].packs, 1));
t('odhaczone zostaje po zmianie planu, wzrost potrzeb = dokup', () => {
  const list = { items: { maka: { bought: true, have: 1000, dim: 'm', name: 'Mąka' } }, manual: [{ id: 'm', name: 'Mydło', dept: 'Inne', qty: 2, price: 3, bought: false }] };
  const none = run({}, [], list); a.equal(none.items.length, 2); a.equal(none.totals.bought, 3.5); a.equal(none.totals.left, 6);
  const more = run({ r: rec([i('maka', 1.5, 'kg')]) }, [{ rid: 'r', servings: 4 }], list).items.find(x => x.id === 'maka');
  a.equal(more.partial, true); a.equal(more.boughtCost, 3.5); a.equal(more.leftCost, 3.5);
});
t('mam w domu nie liczy się', () => a.equal(run({ r: rec([i('maka', 1, 'kg')]) }, [{ rid: 'r', servings: 4 }], { items: { maka: { home: true } } }).totals.total, 0));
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
