// Zapis na claude.ai sprawdzany na udawanej bazie: wczytanie, zapis, brak internetu, ponowne wejście.
const t = require('node:test'), a = require('node:assert/strict'), vm = require('vm'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '../app', f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
function fakeDb() {
  const docs = new Map(), subs = []; const f = { docs, offline: false, max: 0, now: 0, log: [] };
  const fire = c => subs.filter(s => s.c === c).forEach(s => s.next({ metadata: { fromCache: false }, docs: [...docs].filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.split('/')[1], data: () => v })) }));
  const op = async (p, fn) => { f.now++; f.max = Math.max(f.max, f.now); await wait(5); f.now--; if (f.offline) throw { code: 'unavailable' }; if (f.refuse?.(p)) throw { code: 'quota_exceeded' }; f.log.push(p); fn(); fire(p.split('/')[0]); };
  f.db = { collection: c => ({ onSnapshot(next) { subs.push({ c, next }); setTimeout(() => fire(c), 5); } }), doc: p => ({ get: async () => { if (f.offline) throw { code: 'unavailable' }; return { exists: docs.has(p), data: () => docs.get(p) }; }, set: v => op(p, () => docs.set(p, Object.freeze(v))), delete: () => op(p, () => docs.delete(p)) }) };
  return f;
}
function page(real, storage) {
  // każde urządzenie ma własny internet
  const fake = { db: null }, net = { off: false };
  fake.db = { collection: c => ({ onSnapshot: n => real.db.collection(c).onSnapshot(s => { if (!net.off) n(s); }) }), doc: p => { const d = real.db.doc(p), g = k => async v => { if (net.off) throw { code: 'unavailable' }; return d[k](v); }; return { get: g('get'), set: g('set'), delete: g('delete') }; } };
  const win = { claude: { use: async () => fake.db }, addEventListener() {} };
  const ctx = vm.createContext({ window: win, location: { protocol: 'https:', hostname: 'x.example' }, addEventListener() {}, console: { warn() {} }, setTimeout, clearTimeout, queueMicrotask, structuredClone, Intl,
    localStorage: { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; }, key: i => Object.keys(storage)[i], get length() { return Object.keys(storage).length; } } });
  vm.runInContext(read('core.js'), ctx); ctx.Core = win.Core; vm.runInContext(read('store.js'), ctx); win.Store.net = net; return win.Store;
}
const P = { name: 'Mąka', dept: 'Inne', byWeight: false, packSize: 1, unit: 'kg', price: 3.5, pieceWeight: null, priceDate: null, sample: false };
t('zapis dociera do bazy i wraca na drugim urządzeniu', async () => {
  const f = fakeDb(), A = page(f, {}), B = page(f, {}); await A.start(() => {}); await B.start(() => {}); await wait(30); a.ok(A.ready);
  for (let i = 0; i < 30; i++) A.put('products', 'p' + i, P); A.put('products', 'p1', { ...P, price: 4 }); A.put('products', 'p1', { ...P, price: 5 }); A.del('products', 'p2');
  await wait(400); a.equal(f.docs.size, 29); a.equal(B.data.products.get('p1').price, 5); a.ok(f.max <= 3); a.equal(B.data.products.has('p2'), false);
});
t('bez internetu nic nie ginie, także po zamknięciu strony', async () => {
  const f = fakeDb(), mem = {}, A = page(f, mem); await A.start(() => {}); await wait(30);
  f.offline = true; let st; A.onstatus = s => { st = s; }; A.put('products', 'x', P); await wait(30); a.equal(f.docs.size, 0); a.equal(A.data.products.size, 1); a.notEqual(st, 'ok');
  f.offline = false; const f2 = page(f, mem); await f2.start(() => {}); await wait(80); a.equal(f.docs.get('products/x').price, 3.5);
});
t('stara niezapisana zmiana nie nadpisuje nowszej', async () => {
  const f = fakeDb(), mem = { 'planer-posilkow-czeka': JSON.stringify([{ c: 'products', id: 'x', v: { ...P, price: 1 }, ts: 100 }]) };
  f.docs.set('products/x', { ...P, price: 9, u: 200 }); const A = page(f, mem); await A.start(() => {}); await wait(60); a.equal(A.data.products.get('x').price, 9); a.equal(f.docs.get('products/x').price, 9);
});

const item = n => ({ home: false, parts: [{ b: 'b1', have: 1000, alloc: 300, spare: 700, dim: 'm', odd: false, from: '2026-12-21', to: '2026-12-21' }], name: n, dept: 'Inne' }), K = '2026-12-21_2026-12-21';
const two = async () => { const f = fakeDb(), A = page(f, {}), B = page(f, {}); await A.start(() => {}); await B.start(() => {}); await wait(30); return [f, A, B]; };
t('telefon offline ze starszą ceną nie nadpisuje nowszej z komputera', async () => {
  const [f, A, B] = await two(); A.put('products', 'x', P); await wait(60);
  A.net.off = true; A.put('products', 'x', { ...P, price: 2 }); await wait(20); B.put('products', 'x', { ...P, price: 9 }); await wait(40);
  A.net.off = false; A.retry(); await wait(80); a.equal(f.docs.get('products/x').price, 9); a.equal(A.data.products.get('x').price, 9);
});
t('odhaczenia z dwóch urządzeń się łączą, usunięte zostaje usunięte', async () => {
  const [f, A, B] = await two(); A.put('lists', K, { items: { z: item('z') }, manual: [] }); await wait(60);
  A.net.off = true; A.put('lists', K, { items: { a: item('a') }, manual: [] }); await wait(20);
  B.put('lists', K, { items: { z: item('z'), b: item('b') }, manual: [{ id: 'm', name: 'Mydło', dept: 'Inne', qty: 1, price: null, bought: false, home: false }] }); await wait(40);
  A.net.off = false; A.retry(); await wait(80); const d = f.docs.get('lists/' + K); a.deepEqual(Object.keys(d.items).sort(), ['a', 'b']); a.equal(d.manual.length, 1); a.equal(Object.keys(A.data.lists.get(K).items).length, 2);
});
t('dwie karty offline: obie kolejki się zapisują', async () => {
  const f = fakeDb(), mem = {}, A = page(f, mem), B = page(f, mem); await A.start(() => {}); await B.start(() => {}); await wait(30);
  A.net.off = B.net.off = true; A.put('products', 'a', P); B.put('products', 'b', P);
  A.put('days', '2026-12-23', { meals: [{ id: 'q', rid: 'r', cat: 'obiad', servings: 1 }] }); await wait(5); B.put('days', '2026-12-23', { meals: [{ id: 'w', rid: 'r', cat: 'obiad', servings: 1 }] }); await wait(20);
  const C2 = page(f, mem); await C2.start(() => {}); await wait(120); a.ok(f.docs.has('products/a') && f.docs.has('products/b')); a.equal(f.docs.get('days/2026-12-23').meals.length, 2); a.deepEqual(Object.keys(mem), []);
});
t('odrzucony zapis od razu ostrzega i nie blokuje innych', async () => {
  const [f, A] = await two(); let st; A.onstatus = s => { st = s; }; f.refuse = p => p === 'products/zly'; A.put('products', 'zly', P); A.put('products', 'ok', P); await wait(60);
  a.equal(st, 'fail'); a.ok(f.docs.has('products/ok')); f.refuse = null; A.retry(); await wait(60); a.equal(st, 'ok'); a.ok(f.docs.has('products/zly'));
});
t('szybkie kolejne zmiany tego samego wpisu nie gubią się', async () => {
  const [f, A] = await two(); const m = []; for (let i = 0; i < 6; i++) { m.push({ id: 'm' + i, rid: 'r', cat: 'obiad', servings: 1 }); A.put('days', '2026-12-23', { meals: [...m] }); await wait(3); }
  await wait(100); a.equal(f.docs.get('days/2026-12-23').meals.length, 6); a.equal(A.data.days.get('2026-12-23').meals.length, 6);
});
