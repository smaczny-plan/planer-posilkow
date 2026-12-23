// Obliczenia: jednostki, koszty, lista zakupów. Bez wyglądu i bez zapisu, żeby dało się je łatwo sprawdzić.
(function (root) {
  const CATS = [
    { id: 'sniadanie', name: 'Śniadanie' },
    { id: 'obiad', name: 'Obiad' },
    { id: 'kolacja', name: 'Kolacja' },
    { id: 'przekaski', name: 'Przekąski' },
    { id: 'wynos', name: 'Do szkoły / do pracy' }
  ];
  const DEPTS = ['Warzywa i owoce', 'Nabiał', 'Pieczywo', 'Mięso i ryby', 'Produkty suche', 'Mrożonki', 'Inne'];
  const UNITS = { g: ['m', 1], kg: ['m', 1000], ml: ['v', 1], l: ['v', 1000], szt: ['s', 1] };
  const EPS = 1e-6;

  const round2 = x => Math.round(x * 100 + 1e-7) / 100;
  // Zwraca liczbę, null dla pustego pola albo NaN dla błędnego wpisu.
  function parseNum(s) {
    const t = String(s ?? '').replace(/[\s\u00a0\u202f]|zł/g, '').replace(',', '.');
    if (t === '') return null;
    return /^\d*\.?\d+$|^\d+\.$/.test(t) ? parseFloat(t) : NaN;
  }
  const nf = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qf = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3, useGrouping: false }), q2 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2, useGrouping: false });
  // Pełna wartość do pól edycji, bez zaokrąglania.
  const raw = x => (Math.abs(x) < 1e-6 ? x.toFixed(12).replace(/0+$/, '') : String(+x.toPrecision(12))).replace('.', ',');
  const money = x => nf.format(x) + '\u00a0zł';
  const num = x => (x > 0 && x < 0.001 ? raw(x) : qf.format(x));
  const unitLabel = u => (u === 'szt' ? 'szt.' : u);
  const small = x => (x > 0 && x < 0.01 ? 'mniej niż 0,01' : q2.format(x));
  function qty(base, dim) {
    if (dim === 's') return small(base) + '\u00a0szt.';
    const big = dim === 'm' ? 'kg' : 'l', sm = dim === 'm' ? 'g' : 'ml';
    return base >= 1000 - EPS ? new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3 }).format(base / 1000) + '\u00a0' + big : small(base) + '\u00a0' + sm;
  }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    if (!Number.isInteger(n)) return few === 'porcje' ? 'porcji' : many;
    const d = n % 10, h = n % 100;
    return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many;
  }
  const portions = n => num(n) + '\u00a0' + plural(n, 'porcja', 'porcje', 'porcji');

  // ---- jednostki ----
  const dimOf = p => (p.byWeight ? 'm' : UNITS[p.unit][0]);
  const packBase = p => (p.byWeight ? 1000 : p.packSize * UNITS[p.unit][1]);
  function toBase(p, q, unit) {
    const [d, f] = UNITS[unit], to = dimOf(p);
    if (d === to) return q * f;
    if (d === 's' && to === 'm' && p.pieceWeight) return q * p.pieceWeight;
    if (d === 'm' && to === 's' && p.pieceWeight) return (q * f) / p.pieceWeight;
    return null;
  }
  const packLabel = p => (p.byWeight ? '1\u00a0kg' : num(p.packSize) + '\u00a0' + unitLabel(p.unit));

  // ---- koszt posiłków (zużyte składniki) ----
  // Powody braku: 'price' brak ceny, 'unit' nie da się przeliczyć, 'gone' produkt usunięty.
  function ingCost(ing, scale, prods) {
    const p = prods.get(ing.pid);
    if (!p) return { cost: null, reason: 'gone', name: ing.name || 'Usunięty produkt' };
    const b = toBase(p, ing.qty * scale, ing.unit);
    if (b === null) return { cost: null, reason: 'unit', name: p.name };
    if (p.price === null) return { cost: null, reason: 'price', name: p.name };
    return { cost: (b / packBase(p)) * p.price, name: p.name };
  }
  function recipeCost(r, servings, prods) {
    let sum = 0; const missing = [];
    for (const i of r.ingredients) {
      const c = ingCost(i, servings / r.servings, prods);
      if (c.cost === null) missing.push({ name: c.name, reason: c.reason }); else sum += c.cost;
    }
    return { sum: round2(sum), missing };
  }
  const uniq = list => [...new Map(list.map(m => [m.name + m.reason, m])).values()];
  function mealsCost(meals, recipes, prods) {
    let sum = 0, missing = [];
    for (const m of meals) {
      const r = recipes.get(m.rid);
      if (!r) continue;
      const c = recipeCost(r, m.servings, prods);
      sum += c.sum; missing.push(...c.missing);
    }
    return { sum: round2(sum), missing: uniq(missing) };
  }

  // ---- lista zakupów ----
  function buildNeeds(meals, recipes, prods) {
    const needs = new Map();
    for (const m of meals) {
      const r = recipes.get(m.rid);
      if (!r) continue;
      for (const i of r.ingredients) {
        const p = prods.get(i.pid), q = (i.qty * m.servings) / r.servings;
        let n = needs.get(i.pid);
        if (!n) needs.set(i.pid, n = { need: 0, odd: {}, from: new Set(), name: p ? p.name : i.name || 'Usunięty produkt' });
        n.from.add(r.name);
        const b = p ? toBase(p, q, i.unit) : null;
        if (b === null) { const [d, f] = UNITS[i.unit]; n.odd[d] = (n.odd[d] || 0) + q * f; } else n.need += b;
      }
    }
    return needs;
  }
  const packsFor = (p, base) => (base <= EPS ? 0 : Math.ceil(base / packBase(p) - EPS));
  const buyCost = (p, base) => round2(p.byWeight ? (p.price * base) / 1000 : p.price * packsFor(p, base));

  // list = { items: {pid: {bought, home, have, dim, name, dept}}, manual: [...] }
  function computeList(needs, list, prods) {
    const items = [], st = list?.items || {};
    const ids = new Set(needs.keys());
    for (const [id, s] of Object.entries(st)) if (s.bought) ids.add(id);
    for (const pid of ids) {
      const n = needs.get(pid), s = st[pid] || {}, p = prods.get(pid);
      const it = {
        kind: 'plan', id: pid, p, name: p?.name || n?.name || s.name || 'Usunięty produkt', dept: p?.dept || s.dept || 'Inne',
        need: n?.need || 0, odd: n?.odd || {}, from: n ? [...n.from] : [], inPlan: !!n, home: !!s.home && !!n,
        bought: false, partial: false, packs: 0, target: 0, have: 0, cost: null, boughtCost: 0, leftCost: 0, reason: null
      };
      if (p) {
        it.dim = dimOf(p);
        it.target = p.byWeight ? it.need : packsFor(p, it.need) * packBase(p);
        if (s.bought) {
          it.have = s.dim === it.dim && s.have != null ? s.have : it.target;
          it.bought = it.have + EPS * Math.max(1, it.target) >= it.target;
          it.partial = !it.bought;
        }
        const total = it.bought ? it.have : it.target;
        it.packs = packsFor(p, total);
        it.buyBase = total;
        it.leftBase = it.partial ? it.target - it.have : it.bought ? 0 : it.target;
        if (p.price !== null) {
          if (s.bought) it.boughtCost = buyCost(p, it.have);
          it.leftCost = buyCost(p, it.leftBase);
          it.cost = it.need <= EPS && Object.keys(it.odd).length && !it.boughtCost ? null : round2(it.boughtCost + it.leftCost);
        } else it.reason = 'price';
        if (Object.keys(it.odd).length) it.reason = it.reason || 'unit';
      } else { it.reason = 'gone'; it.bought = !!s.bought; }
      items.push(it);
    }
    for (const m of list?.manual || []) {
      const cost = m.price === null ? null : round2(m.price * m.qty);
      items.push({ kind: 'manual', id: m.id, m, name: m.name, dept: m.dept, home: !!m.home, bought: !!m.bought, cost,
        boughtCost: m.bought && cost ? cost : 0, leftCost: !m.bought && cost ? cost : 0, reason: cost === null ? 'price' : null });
    }
    const t = { bought: 0, left: 0, missing: [], count: 0, done: 0 };
    for (const i of items) {
      if (i.home) continue;
      t.count++; if (i.bought) t.done++;
      t.bought += i.boughtCost; t.left += i.leftCost;
      if (i.reason) t.missing.push({ name: i.name, reason: i.reason });
    }
    t.bought = round2(t.bought); t.left = round2(t.left); t.total = round2(t.bought + t.left);
    items.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    return { items, totals: t };
  }

  // ---- daty (zawsze lokalne, tydzień od poniedziałku) ----
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
  const monday = s => addDays(s, -((dt(s).getDay() + 6) % 7));
  const addMonths = (s, n) => {
    const d = dt(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d);
  };
  const monthRange = s => { const d = dt(s); return [iso(new Date(d.getFullYear(), d.getMonth(), 1, 12)), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))]; };
  const range = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
  const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(dt(s)) === s;

  // ---- sprawdzanie danych z bazy i z pliku ----
  const ID = /^[a-z0-9-]{1,80}$/i;
  const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');
  const pos = v => typeof v === 'number' && isFinite(v) && v > 0;
  const price = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? round2(v) : null);
  const dept = v => (DEPTS.includes(v) ? v : 'Inne');
  const isCat = c => CATS.some(x => x.id === c);
  const clean = {
    products(x) {
      if (!x || !str(x.name).trim()) return null;
      const byWeight = x.byWeight === true;
      if (!byWeight && (!pos(x.packSize) || !UNITS[x.unit])) return null;
      return { name: str(x.name).trim(), dept: dept(x.dept), byWeight, packSize: byWeight ? 1 : x.packSize, unit: byWeight ? 'kg' : x.unit,
        price: price(x.price), pieceWeight: pos(x.pieceWeight) ? x.pieceWeight : null, priceDate: isDate(x.priceDate) ? x.priceDate : null,
        sample: x.sample === true, samplePrice: price(x.price) !== null && (x.samplePrice ?? x.sample) === true, u: +x.u || 0 };
    },
    recipes(x) {
      if (!x || !str(x.name).trim() || !pos(x.servings)) return null;
      return { name: str(x.name).trim(), cats: CATS.map(c => c.id).filter(c => Array.isArray(x.cats) && x.cats.includes(c)), servings: x.servings,
        ingredients: (Array.isArray(x.ingredients) ? x.ingredients : []).filter(i => i && ID.test(i.pid) && pos(i.qty) && UNITS[i.unit])
          .map(i => ({ pid: i.pid, qty: i.qty, unit: i.unit, name: str(i.name) })),
        steps: str(x.steps, 20000), notes: str(x.notes, 20000), sample: x.sample === true, u: +x.u || 0 };
    },
    days(x, id) {
      if (!x || !isDate(id) || !Array.isArray(x.meals)) return null;
      return { meals: x.meals.filter(m => m && ID.test(m.id) && ID.test(m.rid) && isCat(m.cat) && pos(m.servings))
        .map(m => ({ id: m.id, rid: m.rid, cat: m.cat, servings: m.servings })), u: +x.u || 0 };
    },
    lists(x, id) {
      const [a, b] = String(id).split('_');
      if (!x || !isDate(a) || !isDate(b)) return null;
      const items = {};
      for (const [k, s] of Object.entries(x.items || {})) if (ID.test(k) && s && (s.bought || s.home)) {
        items[k] = { bought: s.bought === true, home: s.home === true, have: typeof s.have === 'number' && s.have >= 0 ? s.have : null,
          dim: ['m', 'v', 's'].includes(s.dim) ? s.dim : null, name: str(s.name), dept: dept(s.dept) };
      }
      return { items, manual: (Array.isArray(x.manual) ? x.manual : []).filter(m => m && ID.test(m.id) && str(m.name).trim())
        .map(m => ({ id: m.id, name: str(m.name).trim(), dept: dept(m.dept), qty: pos(m.qty) ? m.qty : 1, price: price(m.price), bought: m.bought === true, home: m.home === true })), u: +x.u || 0 };
    }
  };
  const COLS = ['products', 'recipes', 'days', 'lists'];
  // Kopia zapasowa. Zwraca { data, skipped } albo rzuca błąd z komunikatem dla użytkowniczki.
  function readBackup(text) {
    let j; try { j = JSON.parse(text); } catch { throw new Error('To nie jest plik kopii zapasowej albo plik jest uszkodzony.'); }
    if (!j || j.app !== 'planer-posilkow' || !j.data) throw new Error('Ten plik nie pochodzi z tej aplikacji.');
    if (j.version !== 1) throw new Error('Ten plik pochodzi z innej wersji aplikacji.');
    const data = {}; let skipped = 0;
    for (const c of COLS) {
      if (!j.data[c] || typeof j.data[c] !== 'object') throw new Error('W pliku brakuje części danych, więc nic nie zostało zmienione.');
      data[c] = new Map();
      for (const [id, x] of Object.entries(j.data[c])) {
        const v = (c === 'lists' ? /^[\d_-]+$/ : ID).test(id) ? clean[c](x, id) : null;
        if (v) data[c].set(id, v); else skipped++;
      }
    }
    return { data, skipped, date: str(j.date) };
  }

  // ---- łączenie zmian z dwóch urządzeń ----
  // base: stan, od którego zaczęła się zmiana; local: moja zmiana; remote: to, co jest teraz w bazie. Zwraca wpis do zapisania albo null (usunąć).
  const byId = list => Object.fromEntries((list || []).map(x => [x.id, x]));
  function merge(c, base, local, remote, ts) {
    if (c === 'products' || c === 'recipes') return remote && (remote.u || 0) > ts ? remote : local;
    const mine = (remote?.u || 0) <= ts, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const parts = (b, l, r) => {
      const out = { ...r };
      for (const k of new Set([...Object.keys(b), ...Object.keys(l)])) {
        if (same(b[k], l[k])) continue;                       // ja tego nie zmieniałam
        if (!same(b[k], r[k]) && !mine && r[k]) continue;     // obie strony zmieniły, tamta jest nowsza
        if (l[k]) out[k] = l[k]; else delete out[k];
      }
      return out;
    };
    const u = Math.max(ts, (remote?.u || 0) + 1);
    if (c === 'days') { const meals = Object.values(parts(byId(base?.meals), byId(local?.meals), byId(remote?.meals))); return meals.length ? { meals, u } : null; }
    const items = parts(base?.items || {}, local?.items || {}, remote?.items || {}), manual = Object.values(parts(byId(base?.manual), byId(local?.manual), byId(remote?.manual)));
    return Object.keys(items).length || manual.length ? { items, manual, u } : null;
  }

  const api = { merge, raw, CATS, DEPTS, UNITS, COLS, round2, parseNum, money, num, unitLabel, qty, plural, portions, dimOf, packBase, toBase, packLabel, ingCost, recipeCost, mealsCost,
    buildNeeds, computeList, packsFor, iso, dt, addDays, monday, addMonths, monthRange, range, isDate, clean, readBackup };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
