// Obliczenia: jednostki, koszty, lista zakupów. Bez wyglądu i bez zapisu, żeby dało się je łatwo sprawdzić.
(function (root) {
  const CATS = [
    { id: 'sniadanie', name: 'Śniadanie' },
    { id: 'obiad', name: 'Obiad' },
    { id: 'kolacja', name: 'Kolacja' },
    { id: 'przekaski', name: 'Przekąski' },
    { id: 'deser', name: 'Deser' },
    { id: 'wynos', name: 'Do szkoły / do pracy' }
  ];
  const DEPTS = ['Warzywa i owoce', 'Nabiał', 'Pieczywo', 'Mięso i ryby', 'Produkty suche', 'Mrożonki', 'Inne'];
  const UNITS = { g: ['m', 1], kg: ['m', 1000], ml: ['v', 1], l: ['v', 1000], szt: ['s', 1], porcja: ['p', 1] }; // porcja: gotowe dania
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
  const raw = x => (!x ? '0' : Math.abs(x) < 1e-6 ? x.toFixed(12).replace(/0+$/, '') : String(+x.toPrecision(12))).replace('.', ',');
  const money = x => nf.format(x) + '\u00a0zł';
  const num = x => (x > 0 && x < 0.001 ? raw(x) : qf.format(x));
  const unitLabel = u => (u === 'szt' ? 'szt.' : u);
  const small = x => (x > 0 && x < 0.01 ? 'mniej niż 0,01' : q2.format(x));
  function qty(base, dim) {
    if (dim === 's') return small(base) + '\u00a0szt.';
    if (dim === 'p') return portions(+base.toFixed(2));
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
  // Produkt dopisany samą nazwą: nie znamy opakowania ani ceny.
  const bare = p => !p.byWeight && !p.packSize;
  const packLabel = p => (bare(p) ? '' : p.byWeight ? '1\u00a0kg' : num(p.packSize) + '\u00a0' + unitLabel(p.unit));

  // ---- koszt posiłków (zużyte składniki) ----
  // Powody braku: 'price' brak ceny, 'unit' nie da się przeliczyć, 'gone' produkt usunięty.
  function ingCost(ing, scale, prods) {
    const p = prods.get(ing.pid);
    if (!p) return { cost: null, reason: 'gone', name: ing.name || 'Usunięty produkt' };
    if (bare(p)) return { cost: null, reason: 'price', name: p.name };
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

  // ---- gotowanie na kilka dni ----
  // Posiłek zapisuje się raz, w dniu gotowania. servings: porcje na jeden dzień, more: za ile dni zje się to samo, np. [1, 3].
  // Składniki całego gotowania są potrzebne w dniu gotowania, koszt posiłków dzieli się na dni jedzenia.
  const MORE = 6, times = m => 1 + (m.more?.length || 0);
  const eatDates = (m, d) => [d, ...(m.more || []).map(n => addDays(d, n))];
  // Co jest jedzone w dniu d: ugotowane tego dnia i wcześniej. cook to dzień gotowania.
  function eatenOn(d, days) {
    const out = [];
    for (let n = 0; n <= MORE; n++) { const c = n ? addDays(d, -n) : d; for (const m of days.get(c)?.meals || []) if (!n || m.more?.includes(n)) out.push({ ...m, cook: c }); }
    return out;
  }
  // Posiłek m z dnia d ograniczony do podanych dni jedzenia: { d: nowy dzień gotowania, m } albo null.
  function onlyDates(m, d, ok) {
    const l = eatDates(m, d).filter(ok); if (!l.length) return null;
    const { more, ...x } = m; return { d: l[0], m: l.length > 1 ? { ...x, more: l.slice(1).map(e => span(l[0], e)) } : x };
  }

  // ---- lista zakupów ----
  function buildNeeds(meals, recipes, prods) {
    const needs = new Map();
    for (const m of meals) {
      const r = recipes.get(m.rid);
      if (!r) continue;
      for (const i of r.ingredients) {
        const p = prods.get(i.pid), q = (i.qty * m.servings * times(m)) / r.servings;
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

  // Zakupy zapisują się przy dniach: lists['2026-12-24_2026-12-24'] = { items: {pid: {home, parts, name, dept}}, manual: [...] }.
  // hq: ile (w jednostce podstawowej hd) masz w domu na ten dzień, resztę trzeba kupić (ht: chwila wpisania, późniejsze wpisy w lodówce pokrywają resztę); 0 znaczy „kupuję wszystko”. home: masz wszystko.
  // part = jedno odhaczenie: b numer zakupu, have ile kupiono, alloc ile z tego jest na ten dzień, spare ile zostało z opakowania,
  // from/to okres, na który robiono zakupy. Reszta z opakowania służy w tygodniach tego okresu.
  const dayKey = d => d + '_' + d;
  const span = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
  const sunday = d => addDays(monday(d), 6);
  // Zapasy: stock[id] = { pid, place, qty, unit, exp, buy?, day, at, cut, end }. buy: data zakupu warzyw i owoców. qty to stan z dnia `day`; posiłki z planu od tego dnia same go zmniejszają.
  // end: wpis zamknięty (skończył się albo poprawiono ilość), zostaje tylko po to, żeby minione dni na liście zakupów się nie zmieniły.
  // ate: we wpisie zamkniętym, ile z niego poszło na które dzisiejsze posiłki, już zjedzone: { numer posiłku: ilość }.
  // at: ostatnia zmiana ilości, born: chwila dodania wpisu, gdy ilość była potem poprawiana.
  // cut: zakupy odhaczone przed tą chwilą są już w tym wpisie, więc nie liczą się drugi raz.
  const PLACES = [{ id: 'lodowka', name: 'Lodówka', where: 'w lodówce' }, { id: 'zamrazarka', name: 'Zamrażarka', where: 'w zamrażarce' }];
  const batchTime = b => parseInt(b, 36) || 0; // numer zakupu zaczyna się od czasu
  const covers = (t, d) => monday(t.from) <= d && d <= sunday(t.to);
  const usable = (s, d) => s.left > EPS && d >= s.day && (!s.end || d < s.end) && (!s.exp || d <= s.exp);

  // Rozdziela zakupy i zapasy między dni od a do b. Zwraca Map: produkt -> { cells (dni), pools (reszty z opakowań), st (zapasy) }.
  function allocate(a, b, { days, recipes, products, lists, stock = new Map() }) {
    const rows = new Map(), out = new Map(), stockBy = new Map();
    const saved = []; // wszystkie zapisane pozycje: dzień, okres, produkt
    for (const [key, l] of lists) { const [x, y] = key.split('_'); for (const [pid, s] of Object.entries(l.items)) saved.push({ x, y, pid, s }); }
    let lo = monday(addDays(a, -28)), hi = sunday(b); // cztery tygodnie wstecz, żeby przypomnieć o resztkach
    for (const [id, s] of stock) { if (!stockBy.has(s.pid)) stockBy.set(s.pid, []); stockBy.get(s.pid).push([id, s]); if (s.day < lo) lo = monday(s.day); }
    for (let more = true; more;) { // dołącz tygodnie, których dotyczą te same zakupy
      more = false;
      for (const { x, s } of saved) for (const t of s.parts) {
        const f = monday(t.from < x ? t.from : x), e = sunday(t.to > x ? t.to : x);
        if (f <= hi && e >= lo && (f < lo || e > hi)) { if (f < lo) lo = f; if (e > hi) hi = e; more = true; }
      }
    }
    const all = range(lo, hi), cell = (pid, d) => { if (!rows.has(pid)) rows.set(pid, new Map()); const r = rows.get(pid); if (!r.has(d)) r.set(d, { d, parts: [], home: false }); return r.get(d); };
    for (const d of all) for (const [pid, n] of buildNeeds(days.get(d)?.meals || [], recipes, products)) cell(pid, d).n = n;
    for (const { x, y, pid, s } of saved) {
      if (y < lo || x > hi) continue;
      if (s.parts.length && x >= lo) { const c = cell(pid, x); c.parts.push(...s.parts); c.s = s; }
      if (s.hq !== undefined && x >= lo && rows.get(pid)?.has(x)) Object.assign(rows.get(pid).get(x), { hq: s.hq, hd: s.hd, ht: s.ht });
      if (s.home) for (const d of x === y ? [x] : range(x, y)) if (rows.get(pid)?.has(d)) Object.assign(rows.get(pid).get(d), { home: true, ht: s.ht });
    }
    for (const pid of stockBy.keys()) if (!rows.has(pid)) rows.set(pid, new Map());
    for (const [pid, byDay] of rows) {
      const cells = [...byDay.values()].sort((x, y) => (x.d < y.d ? -1 : 1));
      const p = products.get(pid), dim = p ? dimOf(p) : null, pools = [];
      const st = (stockBy.get(pid) || []).map(([id, s]) => { const base = p ? toBase(p, s.qty, s.unit) : null; return { ...s, id, base, left: base || 0, uses: [] }; })
        .sort((x, y) => !x.end - !y.end || (x.exp || '9999').localeCompare(y.exp || '9999') || x.place.localeCompare(y.place) || x.at - y.at); // najpierw to, co już zjedzone (wpisy zamknięte), potem to, co trzeba szybciej zużyć
      const cut = (x, d) => st.some(s => d >= s.day && batchTime(x.b) < s.cut);
      for (const c of cells) {
        c.stk = 0; c.gone = 0; c.hu = 0; // stk: z zapasów, hu: zaznaczone „mam w domu” na część
        if (c.home || c.hd !== dim) c.hq = undefined;
        c.need = c.home ? 0 : c.n?.need || 0; c.odd = c.home ? {} : c.n?.odd || {};
        c.parts = c.parts.map(x => (!p || x.dim === dim ? x : { ...x, dim, other: true, have: bare(p) || p.byWeight ? c.need : packsFor(p, c.need) * packBase(p), alloc: 0, spare: 0 })); // produkt zmienił jednostkę
        c.have = c.parts.reduce((n, x) => n + x.have, 0);
        let left = c.need;
        for (const x of c.parts) { if (cut(x, c.d)) { pools.push({ ...x, left: x.spare }); continue; } const use = Math.min(left, x.alloc); left -= use; pools.push({ ...x, left: x.spare + x.alloc - use }); }
        c.lack = left; c.own = Math.max(0, (c.n?.need || 0) - c.parts.reduce((n, x) => n + (cut(x, c.d) ? 0 : x.alloc), 0)); // own: ile zostaje poza zakupami z tego dnia
        if (c.hq !== undefined) { c.hu = Math.min(c.hq, c.lack); c.lack -= c.hu; }
      }
      pools.sort((x, y) => (x.to < y.to ? -1 : x.to > y.to ? 1 : 0));
      for (const c of cells) {
        // Usunięty produkt albo nowa jednostka: ilości nie da się porównać, ale zrobiony zakup zostaje zrobiony.
        const any = pools.some(x => (!p || x.other) && covers(x, c.d));
        if (any) c.lack = 0;
        for (const x of pools) if (c.lack > 0 && x.left > 0 && covers(x, c.d) && !cut(x, c.d)) { const use = Math.min(x.left, c.lack); x.left -= use; c.lack -= use; }
        // „Mam w domu” schodzi z zapasów od razu, także z tych po terminie. Resztę dnia bez takiego zaznaczenia pokrywają zapasy w terminie.
        const mark = c.home ? c.own : c.hu, take = (want, home, ok) => {
          for (const s of st) if (want > EPS && ok(s)) { const q = Math.min(s.left, want); s.left -= q; want -= q; s.uses.push({ d: c.d, q, names: [...c.n.from], ...(home && { home }) }); if (!home) { c.stk += q; c.lack -= q; } }
          return want;
        };
        // Po wpisaniu części resztę dnia pokrywa tylko to, co trafiło do spisu później: najpierw to, co kupione, potem reszta nowych wpisów.
        const born = s => s.born || s.at, later = s => s.at > (c.ht || 0) && usable(s, c.d), done = c.parts.reduce((n, x) => n + (cut(x, c.d) ? x.alloc : 0), 0);
        if (c.hq !== undefined && done > EPS) { const n = Math.min(c.lack, done); take(take(n, false, s => later(s) && born(s) > c.ht), false, later); }
        // Zaznaczone schodzi najpierw z tego, co było w spisie w chwili zaznaczenia, żeby późniejszy zakup nie zamienił się miejscami ze starym zapasem.
        const old = s => !c.ht || s.end || born(s) <= c.ht, any0 = s => usable({ ...s, exp: null }, c.d); let m = mark;
        for (const ok of [s => old(s) && usable(s, c.d), s => old(s) && any0(s), s => usable(s, c.d), any0]) if (m > EPS) m = take(m, true, ok);
        if (!c.home) take(c.lack, false, c.hq === undefined ? s => usable(s, c.d) : later);
        // Dzień sprzed wpisania zapasu już minął, więc nie ma po co na niego dokupować.
        if (c.lack > 0 && st.some(s => s.day > c.d)) { c.gone = c.lack; c.lack = 0; }
        if (c.lack <= EPS * Math.max(1, c.need)) c.lack = 0;
        c.open = c.home ? c.own : c.lack + c.stk + c.hu; c.athome = c.home || (c.hu > EPS && !c.lack && !c.stk && !c.parts.length); // open: ile można mieć w domu
        c.oddLeft = Object.keys(c.odd).length > 0 && !any && !c.parts.some(x => x.odd);
      }
      out.set(pid, { p, dim, cells, pools, st, cut });
    }
    return out;
  }
  function shopList(a, b, D) {
    const { lists } = D, inView = d => d >= a && d <= b, items = [], old4 = monday(addDays(a, -28));
    for (const [pid, { p, dim, cells, pools, st }] of allocate(a, b, D)) {
      if (!cells.some(c => inView(c.d) && (c.n || c.parts.some(x => x.have > 0)))) continue;
      const last = cells.findLast(c => c.n || c.s);
      const v = cells.filter(c => inView(c.d)), sum = k => v.reduce((n, c) => n + c[k], 0), odd = {};
      for (const c of v) for (const [k, q] of Object.entries(c.odd)) odd[k] = (odd[k] || 0) + q;
      // Minione dni, na które nic nie brakuje, są już zamknięte: „mam w domu” ich nie rusza. W minionych z brakiem można dopisać tylko brak.
      const planned = v.filter(c => c.n), past = c => !!D.today && c.d < D.today, act = planned.filter(c => !past(c) || c.lack > 0 || c.oddLeft), it = {
        kind: 'plan', id: pid, p, dim, name: p?.name || last?.n?.name || last?.s?.name || 'Usunięty produkt', dept: p?.dept || last?.s?.dept || 'Inne',
        need: Math.max(0, sum('need') - sum('gone')), odd, have: sum('have'), short: sum('lack'), stock: sum('stk'), places: PLACES.filter(x => st.some(s => s.place === x.id && s.uses.some(u => inView(u.d)))).map(x => x.where), before: v.some(c => c.gone > 0) && !v.some(c => c.stk > 0), inPlan: planned.length > 0, home: planned.length > 0 && (act.length ? act : planned).every(c => c.athome && !c.oddLeft) && !v.some(c => c.have > 0), someHome: planned.some(c => c.home),
        homeQ: planned.reduce((n, c) => n + (c.home ? c.own : c.hu), 0), homeAll: planned.reduce((n, c) => n + (c.home ? c.n.need : 0), 0), act: act.map(c => ({ d: c.d, base: past(c) ? c.stk + c.hu : 0, room: past(c) ? c.lack : c.open })), open: act.reduce((n, c) => n + (past(c) ? c.lack : c.open), 0),
        ask: act.reduce((n, c) => n + (past(c) ? c.lack : c.n.need), 0), got: act.reduce((n, c) => n + (past(c) ? 0 : c.stk + (c.home ? c.own : c.hu)), 0), eaten: planned.reduce((n, c) => n + (past(c) ? c.stk : 0), 0), marked: act.some(c => !past(c) && (c.home || c.hq !== undefined)), split: planned.some(c => c.hq !== undefined),
        cost: null, boughtCost: 0, leftCost: 0, reason: null, cells: v
      };
      const hasOdd = Object.keys(odd).length > 0;
      it.bought = !it.home && it.short === 0 && !v.some(c => c.oddLeft);
      it.partial = !it.bought && (it.have > EPS || it.need - it.short - it.stock - sum('hu') > EPS); it.other = Math.max(0, it.need - it.short - it.stock - sum('hu')); // other: z zakupu na inny dzień
      const odd1 = v.find(c => c.oddLeft); it.oddStock = odd1 ? st.filter(s => usable(s, odd1.d)).reduce((n, s) => n + s.left, 0) : 0; // masz to, ale w innej jednostce niż w posiłku
      it.inStock = it.bought && !it.have && (it.stock > EPS || it.before); // wszystko jest w lodówce albo zamrażarce, nic nie trzeba kupować
      if (it.inStock) it.bought = false;
      it.elsewhere = it.bought && !it.have && it.need > 0; // kupione razem z zakupami na inny dzień
      // Reszta z wcześniejszych tygodni nie liczy się sama (mogła się zepsuć albo skończyć), ale o niej przypominamy.
      const lacking = v.find(c => c.lack > 0), old = lacking ? pools.filter(x => !x.other && x.left > EPS && sunday(x.to) < lacking.d && sunday(x.to) >= old4 && !st.some(s => s.at > batchTime(x.b))) : [], rest = old.reduce((n, x) => n + x.left, 0);
      it.rest = p && rest + EPS >= it.short && it.short > 0 ? rest : 0;
      it.leftBase = !p || !it.short ? 0 : p.byWeight || bare(p) ? it.short : packsFor(p, it.short) * packBase(p);
      if (!p) it.reason = 'gone';
      else if (p.price === null) it.reason = it.elsewhere || it.inStock ? null : 'price';
      else {
        it.boughtCost = buyCost(p, it.have); it.leftCost = buyCost(p, it.leftBase);
        it.cost = it.need <= EPS && hasOdd && !it.boughtCost ? null : round2(it.boughtCost + it.leftCost);
        if (hasOdd) it.reason = 'unit';
      }
      items.push(it);
    }
    for (const [key, l] of lists) {
      const [x, y] = key.split('_'); if (!l.manual.length || x > b || y < a) continue;
      for (const m of l.manual) {
        const cost = m.price === null ? null : round2(m.price * m.qty);
        items.push({ kind: 'manual', id: m.id, key, m, wide: span(x, y) > span(a, b) ? [x, y] : null, name: m.name, dept: m.dept, home: !!m.home, bought: !!m.bought, cost,
          boughtCost: m.bought && cost ? cost : 0, leftCost: !m.bought && cost ? cost : 0, reason: cost === null ? 'price' : null });
      }
    }
    const t = { bought: 0, left: 0, missing: [], count: 0, done: 0 };
    for (const i of items) {
      if (i.home || i.inStock) continue;
      t.count++; if (i.bought) t.done++;
      t.bought += i.boughtCost; t.left += i.leftCost;
      if (i.reason) t.missing.push({ name: i.name, reason: i.reason });
    }
    t.bought = round2(t.bought); t.left = round2(t.left); t.total = round2(t.bought + t.left);
    items.sort((x, y) => x.name.localeCompare(y.name, 'pl'));
    return { items, totals: t };
  }
  // Odhaczenie pozycji: nowe wpisy przy dniach, na które jest potrzebna. Całe opakowanie zapisuje się przy pierwszym z nich.
  const buyParts = (it, batch, from, to) => it.cells.filter(c => c.n && !c.home && (c.lack > 0 || c.oddLeft))
    .map((c, n) => [c.d, { b: batch, have: n ? 0 : it.leftBase, alloc: c.lack, spare: n ? 0 : Math.max(0, it.leftBase - it.short), dim: it.dim, odd: Object.keys(c.odd).length > 0, from, to }]);

  // ---- zapasy i doradca ----
  const lastPlanned = days => { let m = ''; for (const [d, x] of days) if (d > m && x.meals.length) m = d; return m; };
  // Dzisiejsze posiłki z tym produktem, bez tego, co jest już oznaczone jako zjedzone. q: ile jeszcze pójdzie.
  function mealsLeft(pid, today, D) {
    const done = {};
    for (const [, s] of D.stock) if (s.pid === pid && s.ate) for (const [id, q] of Object.entries(s.ate)) done[id] = (done[id] || 0) + q;
    return (D.days.get(today)?.meals || []).filter(m => D.recipes.has(m.rid)).map(m => { const need = buildNeeds([m], D.recipes, D.products).get(pid)?.need || 0; return { id: m.id, name: D.recipes.get(m.rid).name, need, q: need - (done[m.id] || 0) }; })
      .filter(m => m.q > EPS * Math.max(1, m.need));
  }
  // Dzieli zjedzoną ilość między posiłki, po kolei.
  function splitEaten(q, meals) { const out = {}; for (const m of meals) { const x = Math.min(q, m.q); if (x > EPS) out[m.id] = x; q -= x; } return out; }
  // Dzieli „mam w domu” (q) na dni listy, najpierw od dziś. Zwraca [dzień, ile] dla każdego dnia, który czegoś potrzebuje.
  function splitHome(it, q, today) {
    const l = it.act.filter(c => c.room > EPS), out = [];
    for (const c of [...l.filter(c => c.d >= today), ...l.filter(c => c.d < today)]) { const x = Math.min(q, c.room); q -= x; if (c.d >= today || x > EPS) out.push([c.d, c.base + (x > EPS ? x : 0)]); }
    return out;
  }
  // Ile zaznaczono „mam w domu” na dni od dziś (mark) i ile z tego schodzi z zapasów (q). Do porównania przed zmianą i po zmianie zapasu.
  function homeUse(pid, today, D) {
    const last = lastPlanned(D.days), r = allocate(today, last > today ? last : today, D).get(pid), out = new Map();
    for (const c of r?.cells || []) if (c.d >= today && c.n && (c.home || c.hu > EPS)) out.set(c.d, { dim: r.dim, mark: c.home ? c.own : c.hu, q: r.st.reduce((n, s) => n + s.uses.filter(u => u.home && u.d === c.d).reduce((m, u) => m + u.q, 0), 0) });
    return out;
  }
  // Zapas się skończył albo jest go mniej: o tyle samo maleje „mam w domu”. Zwraca [dzień, ile zostaje] tylko dla dni, w których czegoś ubyło.
  function homeLoss(was, now) {
    return [...was].map(([d, x]) => [d, x, x.q - (now.get(d)?.q || 0)]).filter(([, x, lost]) => lost > EPS * Math.max(1, x.mark)).map(([d, x, lost]) => { const q = x.mark - lost; return [d, q > EPS * Math.max(1, x.mark) ? q : 0, x.dim]; });
  }
  // Stan zapasów na dziś. now: ile jest teraz, aside: ile z tego odłożono przez „mam w domu”, shown: ile zostaje po odłożeniu, free: ile zostanie po posiłkach z planu, next: posiłki, które z tego skorzystają.
  function stockState(today, D) {
    const last = lastPlanned(D.days), out = [];
    for (const [pid, r] of allocate(today, last > today ? last : today, D)) {
      if (!r.st.length) continue;
      for (const s of r.st) {
        if (s.end) continue;
        const past = s.uses.filter(u => u.d < today).reduce((n, u) => n + u.q, 0), next = s.uses.filter(u => u.d >= today).map(u => { const l = u.d === today ? mealsLeft(pid, today, D) : []; return l.length ? { ...u, names: [...new Set(l.map(m => m.name))] } : u; });
        const zero = x => (x <= EPS * Math.max(1, s.base) ? 0 : x);
        const aside = s.uses.filter(u => u.home && u.d >= today).reduce((n, u) => n + u.q, 0);
        out.push({ ...s, aside, shown: s.base === null ? null : zero(s.base - past - aside), pid, p: r.p, dim: r.dim, past, now: s.base === null ? null : zero(s.base - past), free: zero(s.left), next, late: !!s.exp && s.exp < today });
      }
    }
    return out.sort((x, y) => (x.exp || '9999').localeCompare(y.exp || '9999') || (x.p?.name || '').localeCompare(y.p?.name || '', 'pl'));
  }
  // Skąd dzisiejsze posiłki biorą produkt: need ile potrzeba, bought z odhaczonych zakupów, lack ile brakuje, uses(id) ile z danego wpisu.
  function todayUse(pid, today, D) {
    const r = allocate(today, today, D).get(pid), c = r?.cells.find(c => c.d === today);
    return { need: c?.n?.need || 0, lack: c?.lack || 0, bought: c && !c.home ? Math.max(0, c.need - c.lack - c.stk - c.hu - c.gone) : 0,
      uses: id => (r?.st.find(s => s.id === id)?.uses || []).filter(u => u.d === today).reduce((n, u) => n + u.q, 0) };
  }
  // Ile produktu z odhaczonych zakupów jest jeszcze niezużyte, licząc od dziś.
  function openPurchase(pid, today, D) {
    const last = lastPlanned(D.days), r = allocate(today, last > today ? last : today, D).get(pid);
    if (!r?.p) return 0;
    const x = r.cells.filter(c => c.d >= today && !c.home).reduce((n, c) => n + c.need - c.lack - c.stk - c.hu - c.gone, 0) + r.pools.filter(x => !x.other && x.left > EPS && sunday(x.to) >= today && !r.cut(x, today)).reduce((n, x) => n + x.left, 0);
    return x > EPS ? x : 0;
  }
  // Doradca na wybrany dzień. Liczy tylko to, czego nie zabierają posiłki już zaplanowane.
  // Koszt to różnica na liście zakupów na ten tydzień, więc obie kwoty zawsze się zgadzają.
  // Zwraca funkcję (propozycja, porcje) -> { used: co zużyje z zapasów, missing: co trzeba dokupić, listed: co i tak jest już na liście, later: czego zabraknie później, unsure: co masz w innej jednostce, cost, partial, all, score }.
  function advisor(date, today, D) {
    const last = lastPlanned(D.days), all = allocate(today, last > date ? last : date, D);
    const week = new Map(shopList(monday(date), sunday(date), D).items.filter(i => i.kind === 'plan').map(i => [i.id, i]));
    return (r, servings) => {
      const need = new Map(), used = [], missing = [], listed = [], later = [], unsure = [], end = sunday(date); let cost = 0, partial = false, score = 0, ok = 0;
      for (const i of r.ingredients) {
        const p = D.products.get(i.pid), b = p ? toBase(p, (i.qty * servings) / r.servings, i.unit) : null, n = need.get(i.pid) || { p, b: 0, name: p?.name || i.name };
        if (b === null) n.odd = true; else n.b += b;
        need.set(i.pid, n);
      }
      for (const [pid, { p, b, name, odd }] of need) {
        const a = all.get(pid); let left = b;
        if (odd) {
          const own = (a?.st || []).filter(s => usable(s, date)), q = own.reduce((n, s) => n + s.left, 0);
          if (q > EPS) { unsure.push({ pid, name, q, dim: a.dim, exp: own[0].exp }); score += own[0].exp && span(today, own[0].exp) <= 3 ? 2 : 0.5; } else missing.push(name);
          partial = true; continue;
        }
        for (const s of a?.st || []) if (left > EPS && usable(s, date)) {
          const q = Math.min(s.left, left), away = s.exp ? span(date, s.exp) : 99, soon = s.exp ? span(today, s.exp) : 99; left -= q;
          used.push({ id: s.id, pid, name, q, dim: a.dim, exp: s.exp, place: s.place });
          // Najwięcej punktów dostaje to, co zaraz się zepsuje, potem lodówka, na końcu zamrażarka.
          score += (soon <= 1 || away <= 1 ? 5 : soon <= 3 ? 4 : soon <= 7 ? 2 : s.place === 'lodowka' ? 1 : 0.6) * (q / b);
        }
        // Zapas zajęty dopiero w następnych tygodniach: ten posiłek go weźmie, a zabraknie go później.
        for (const s of a?.st || []) if (left > EPS && date >= s.day && !s.end && (!s.exp || date <= s.exp)) for (const u of [...s.uses].reverse()) if (left > EPS && u.d > end) {
          left -= Math.min(left, u.q); later.push({ name, d: u.d }); }
        if (left > EPS && a?.cells.find(c => c.d === date)?.home) left = 0; // zaznaczone „mam w domu”
        for (const x of a?.pools || []) if (left > EPS && !x.other && x.left > EPS && covers(x, date) && !a.cut(x, date)) left -= Math.min(left, x.left); // reszta z odhaczonych zakupów
        const it = week.get(pid), short = it?.short || 0, extra = left;
        const slack = Math.max(0, it ? it.leftBase - short : 0);
        if (left > EPS && slack > EPS) { if (left <= slack + EPS) listed.push(name); left -= Math.min(left, slack); } // reszta z opakowania, które i tak jest na liście
        if (left <= EPS * Math.max(1, b)) { ok++; continue; }
        missing.push(used.some(u => u.pid === pid) ? `${name} (brakuje ${qty(left, dimOf(p))})` : name);
        if (p.price === null || bare(p)) partial = true; else cost += buyCost(p, short + extra) - buyCost(p, short);
      }
      cost = round2(cost); score += need.size ? 4 * (ok / need.size) : 0; score -= Math.min(3, cost / 10);
      if (later.length) score -= 1;
      return { used, missing, listed, later, unsure, cost, partial, all: !missing.length && !listed.length && !unsure.length && !later.length, score };
    };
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
      if (!byWeight && !UNITS[x.unit]) return null;
        const size = byWeight ? 1 : pos(x.packSize) ? x.packSize : null, cost = size ? price(x.price) : null; // bez opakowania cena nic nie znaczy
      return { name: str(x.name).trim(), dept: dept(x.dept), byWeight, packSize: size, unit: byWeight ? 'kg' : x.unit,
        price: cost, pieceWeight: pos(x.pieceWeight) ? x.pieceWeight : null, priceDate: isDate(x.priceDate) ? x.priceDate : null,
        sample: x.sample === true, samplePrice: cost !== null && (x.samplePrice ?? x.sample) === true, u: +x.u || 0 };
    },
    recipes(x) {
      if (!x || !str(x.name).trim() || !pos(x.servings)) return null;
      return { name: str(x.name).trim(), cats: CATS.map(c => c.id).filter(c => Array.isArray(x.cats) && x.cats.includes(c)), servings: x.servings,
        ingredients: (Array.isArray(x.ingredients) ? x.ingredients : []).filter(i => i && ID.test(i.pid) && pos(i.qty) && UNITS[i.unit])
          .map(i => ({ pid: i.pid, qty: i.qty, unit: i.unit, name: str(i.name) })),
        ...(str(x.steps, 20000) && { steps: str(x.steps, 20000) }), ...(str(x.notes, 20000) && { notes: str(x.notes, 20000) }), // z dawnej wersji, tylko przechowywane
        ...(x.ready === true && { ready: true }), sample: x.sample === true, u: +x.u || 0 };
    },
    days(x, id) {
      if (!x || !isDate(id) || !Array.isArray(x.meals)) return null;
      return { meals: x.meals.filter(m => m && ID.test(m.id) && ID.test(m.rid) && isCat(m.cat) && pos(m.servings))
        .map(m => { const more = [...new Set(Array.isArray(m.more) ? m.more : [])].filter(n => Number.isInteger(n) && n >= 1 && n <= MORE).sort((a, b) => a - b); return { id: m.id, rid: m.rid, cat: m.cat, servings: m.servings, ...(more.length && { more }) }; }), u: +x.u || 0 };
    },
    stock(x) {
      if (!x || !ID.test(x.pid) || !PLACES.some(p => p.id === x.place) || !UNITS[x.unit] || !isDate(x.day)) return null;
      const end = isDate(x.end) ? x.end : null, t = v => (pos(v) ? v : 0);
      if (!pos(x.qty) && x.qty !== 0) return null;
      const ate = Object.fromEntries(Object.entries((end && x.ate) || {}).filter(([k, v]) => ID.test(k) && pos(v)));
      return { pid: x.pid, place: x.place, qty: x.qty, unit: x.unit, exp: isDate(x.exp) ? x.exp : null, ...(isDate(x.buy) && { buy: x.buy }), day: x.day, at: t(x.at), ...(t(x.born) && { born: x.born }), cut: t(x.cut), end, ...(Object.keys(ate).length && { ate }), u: +x.u || 0 };
    },
    lists(x, id) {
      const [a, b] = String(id).split('_');
      if (!x || !isDate(a) || !isDate(b)) return null;
      const items = {};
      const nn = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0);
      const dimOk = v => (['m', 'v', 's', 'p'].includes(v) ? v : null), day = (v, or) => (isDate(v) ? v : or);
      for (const [k, s] of Object.entries(x.items || {})) {
        const list = (Array.isArray(s?.parts) ? s.parts : []).filter(p => p && ID.test(p.b)).map(p => ({ b: p.b, have: nn(p.have), alloc: nn(p.alloc), spare: nn(p.spare), dim: dimOk(p.dim), odd: p.odd === true, from: day(p.from, a), to: day(p.to, b) }));
        // Zapis z poprzedniej wersji: jedno odhaczenie na cały okres.
        if (s?.bought === true && !list.length) list.push({ b: 'dawne-' + a + '-' + b, have: nn(s.have), alloc: 0, spare: nn(s.have), dim: dimOk(s.dim), odd: true, from: a, to: b });
        const part = a === b && s?.home !== true && typeof s?.hq === 'number' && isFinite(s.hq) && s.hq >= 0 && dimOk(s.hd);
        if (ID.test(k) && (s?.home || list.length || part)) items[k] = { home: s.home === true, ...(s.home === true && nn(s.ht) && { ht: s.ht }), ...(part && { hq: s.hq, hd: s.hd, ht: nn(s.ht) }), parts: list, name: str(s.name), dept: dept(s.dept) };
      }
      return { items, manual: (Array.isArray(x.manual) ? x.manual : []).filter(m => m && ID.test(m.id) && str(m.name).trim())
        .map(m => ({ id: m.id, name: str(m.name).trim(), dept: dept(m.dept), qty: pos(m.qty) ? m.qty : 1, price: price(m.price), bought: m.bought === true, home: m.home === true })), u: +x.u || 0 };
    }
  };
  const COLS = ['products', 'recipes', 'days', 'lists', 'stock'];
  // Kopia zapasowa. Zwraca { data, skipped } albo rzuca błąd z komunikatem dla użytkowniczki.
  function readBackup(text) {
    let j; try { j = JSON.parse(text); } catch { throw new Error('To nie jest plik kopii zapasowej albo plik jest uszkodzony.'); }
    if (!j || j.app !== 'planer-posilkow' || !j.data) throw new Error('Ten plik nie pochodzi z tej aplikacji.');
    if (j.version !== 1) throw new Error('Ten plik pochodzi z innej wersji aplikacji.');
    const data = {}; let skipped = 0;
    for (const c of COLS) {
      if (c === 'stock' && !j.data[c]) continue; // kopia sprzed zapasów: obecne zapasy zostają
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
    if (c === 'products' || c === 'recipes' || c === 'stock') return remote && (remote.u || 0) > ts ? remote : local;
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

  const api = { MORE, times, eatDates, eatenOn, onlyDates, PLACES, allocate, stockState, mealsLeft, splitEaten, splitHome, homeUse, homeLoss, todayUse, openPurchase, advisor, sunday, daysTo: span, merge, raw, CATS, DEPTS, UNITS, COLS, round2, parseNum, money, num, unitLabel, qty, plural, portions, dimOf, packBase, toBase, packLabel, ingCost, recipeCost, mealsCost,
    buildNeeds, shopList, buyCost, buyParts, dayKey, bare, packsFor, iso, dt, addDays, monday, addMonths, monthRange, range, isDate, clean, readBackup };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
